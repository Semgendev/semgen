import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import { runFfmpeg } from "@/features/media/ffmpeg";
import { buildPreviewArgs, isBrowserSafe, isLightForPhones } from "@/features/media/preview";
import { probeMedia } from "@/features/media/probe";
import { PREVIEW_STALE_MS } from "@/features/projects/preview-stale";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ projectId: z.uuid() });

const projectSchema = z.object({
  user_id: z.uuid(),
  source_video_key: z.string().nullable(),
  source_size_bytes: z.number().nullable().optional(),
});

const SIGNED_URL_SECONDS = 60 * 60;

// Makes sure every video can be played in any browser: keeps the source when it is already
// browser-safe, otherwise converts it to H.264/AAC (HDR tone-mapped). A browser-safe but heavy
// source is shown at once, then replaced by a light 720p copy for smooth playback on a phone.
// The original is never touched.
export const createVideoPreview = task({
  id: "create-video-preview",
  // FFmpeg on a 1080p+ video needs more than the default 0.5 GB (killed: TASK_PROCESS_OOM_KILLED)
  machine: "medium-1x",
  maxDuration: 60 * 15,
  retry: { maxAttempts: 1 },
  // Timeout or crash: the catch below never ran, so the page would spin forever.
  onFailure: async ({ payload }) => {
    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) return;
    await createSupabaseAdminClient()
      .from("projects")
      .update({ preview_status: "failed" })
      .eq("id", parsed.data.projectId)
      .eq("preview_status", "processing");
  },
  run: async (payload: unknown) => {
    const { projectId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();

    // Atomic claim: a second trigger (double click, page reload) finds nothing to claim and stops.
    // A "processing" left by a run that was cut off long ago can be claimed again.
    const staleBefore = new Date(Date.now() - PREVIEW_STALE_MS).toISOString();
    const { data: claimed, error: claimError } = await supabase
      .from("projects")
      .update({ preview_status: "processing" })
      .eq("id", projectId)
      .or(
        `preview_status.in.(pending,failed),and(preview_status.eq.processing,updated_at.lt.${staleBefore})`,
      )
      .not("source_video_key", "is", null)
      .select("user_id, source_video_key, source_size_bytes");
    if (claimError) throw claimError;
    if (claimed.length === 0) {
      logger.info("Nothing to do for this project", { projectId });
      return { skipped: true };
    }
    const project = projectSchema.parse(claimed[0]);
    const sourceKey = project.source_video_key;
    if (!sourceKey) throw new Error("no_source");

    const workDir = await mkdtemp(join(tmpdir(), "preview-"));
    try {
      const { data: signed, error: signError } = await supabase.storage
        .from("videos")
        .createSignedUrl(sourceKey, SIGNED_URL_SECONDS);
      if (signError || !signed) throw new Error("video_unavailable");

      const info = await probeMedia(signed.signedUrl);
      // Known as early as possible: the transcription cost is shown before the user starts it.
      await supabase
        .from("projects")
        .update({
          duration_s: info.durationSeconds,
          width: info.width,
          height: info.height,
          fps: info.fps,
        })
        .eq("id", projectId);

      const lightKey = `${project.user_id}/${projectId}/preview.mp4`;
      const makeLightCopy = async () => {
        const outputPath = join(workDir, "preview.mp4");
        await runFfmpeg(buildPreviewArgs(signed.signedUrl, outputPath, info));
        const { error: uploadError } = await supabase.storage
          .from("videos")
          .upload(lightKey, await readFile(outputPath), {
            contentType: "video/mp4",
            upsert: true,
          });
        if (uploadError) throw uploadError;
      };

      let previewKey = sourceKey;
      let converted = false;
      if (!isBrowserSafe(info, sourceKey)) {
        await makeLightCopy();
        previewKey = lightKey;
        converted = true;
      }

      const { error: updateError } = await supabase
        .from("projects")
        .update({ preview_status: "ready", preview_video_key: previewKey })
        .eq("id", projectId);
      if (updateError) throw updateError;

      // the source plays already; a heavy one is then swapped for the light copy (best effort)
      if (!converted && !isLightForPhones(info, project.source_size_bytes ?? null)) {
        try {
          await makeLightCopy();
          await supabase
            .from("projects")
            .update({ preview_video_key: lightKey })
            .eq("id", projectId)
            .eq("preview_video_key", sourceKey);
          previewKey = lightKey;
          converted = true;
        } catch (cause) {
          logger.warn("Light preview not made, the source stays", {
            projectId,
            cause: String(cause),
          });
        }
      }

      return { converted, previewKey };
    } catch (error) {
      logger.error("Preview creation failed", { projectId, error: String(error) });
      await supabase.from("projects").update({ preview_status: "failed" }).eq("id", projectId);
      return { failed: true };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  },
});
