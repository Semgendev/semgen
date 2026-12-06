import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import {
  BROLL_MODEL,
  BROLL_SYSTEM,
  brollUserPrompt,
  parseBrollAnswer,
  resolveBroll,
  sanitizePlacements,
  sentencesOf,
  varyLayouts,
  type Broll,
} from "@/features/broll/plan";
import { signBrollUrls } from "@/features/broll/urls";
import { transcriptWordSchema } from "@/features/transcription/types";
import { AnthropicError, complete } from "@/lib/anthropic";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ projectId: z.uuid() });

const projectSchema = z.object({
  user_id: z.uuid(),
  broll: z.unknown(),
  duration_s: z.number().nullable(),
});

const ATTEMPTS = 2;

// Places the user's b-roll with Claude Haiku: it looks at each photo / clip (their small previews)
// and at what is said, and picks the sentence each one illustrates and its layout. Started by the
// "Place with AI" button (src/features/broll/actions.ts). Free for the user, limited per day.
export const placeBroll = task({
  id: "place-broll",
  maxDuration: 60 * 5,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => {
    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) return;
    const supabase = createSupabaseAdminClient();
    const { data } = await supabase
      .from("projects")
      .select("broll")
      .eq("id", parsed.data.projectId)
      .maybeSingle();
    const broll = resolveBroll(data?.broll);
    if (broll.status === "placing") {
      await supabase
        .from("projects")
        .update({ broll: { ...broll, status: "failed" } })
        .eq("id", parsed.data.projectId);
    }
  },
  run: async (payload: unknown) => {
    const { projectId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("projects")
      .select("user_id, broll, duration_s")
      .eq("id", projectId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { skipped: "not_found" };
    const project = projectSchema.parse(data);
    const broll = resolveBroll(project.broll);

    const finish = async (next: Broll) => {
      // the media list may have changed meanwhile: keep the latest one, place only what still exists
      const { data: latest } = await supabase
        .from("projects")
        .select("broll")
        .eq("id", projectId)
        .maybeSingle();
      const current = resolveBroll(latest?.broll);
      const placements = next.placements.filter((one) =>
        current.media.some((item) => item.id === one.media),
      );
      await supabase
        .from("projects")
        .update({ broll: { ...current, placements, status: next.status } })
        .eq("id", projectId);
    };

    const { data: transcript } = await supabase
      .from("transcripts")
      .select("words")
      .eq("project_id", projectId)
      .eq("is_original", true)
      .maybeSingle();
    const words = z.array(transcriptWordSchema).safeParse(transcript?.words);
    if (!words.success || words.data.length === 0 || broll.media.length === 0) {
      await finish({ ...broll, status: "failed" });
      return { skipped: "nothing_to_place" };
    }

    const sentences = sentencesOf(words.data);
    const urls = await signBrollUrls(supabase, project.user_id, projectId, broll.media, 15 * 60);
    // what Claude looks at: the small preview made at upload (a photo can also be sent itself)
    const media = broll.media.filter(
      (one) => urls[one.id]?.thumb ?? (one.kind === "image" && urls[one.id]),
    );
    const imageUrls = media.map((one) => urls[one.id]?.thumb ?? urls[one.id]?.src ?? "");

    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        const { text, truncated } = await complete({
          system: BROLL_SYSTEM,
          user: brollUserPrompt(sentences, media),
          imageUrls,
          maxTokens: 2_000,
          model: BROLL_MODEL,
        });
        const placed = truncated ? null : parseBrollAnswer(text, sentences, media, words.data);
        if (placed) {
          const durationMs = Math.round((project.duration_s ?? 0) * 1000);
          const placements = varyLayouts(
            sanitizePlacements(placed, broll.media, durationMs),
            broll.media,
          );
          await finish({ ...broll, placements, status: "ready" });
          logger.info("B-roll placed", { media: media.length, placements: placements.length });
          return { placements: placements.length };
        }
        logger.warn("Unusable b-roll answer", { attempt, truncated });
      } catch (caught) {
        if (caught instanceof AnthropicError && !caught.retryable) {
          logger.error("B-roll request refused", { status: caught.status });
          break;
        }
        logger.warn("B-roll request failed", { attempt, error: String(caught) });
      }
      await new Promise((resolve) => setTimeout(resolve, 1_500 * attempt));
    }
    await finish({ ...broll, status: "failed" });
    return { failed: true };
  },
});
