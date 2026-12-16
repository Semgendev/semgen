import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { logger, task } from "@trigger.dev/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { runYtdlp, YoutubeError } from "@/features/clips/youtube";
import { describeEnergy, sampleTimes } from "@/features/forge/frames";
import {
  ANALYSIS_SYSTEM,
  analysisUserPrompt,
  SYNTHESIS_SYSTEM,
  synthesisUserPrompt,
  VISION_MODEL,
} from "@/features/forge/prompts";
import {
  combinedAnalysisSchema,
  referenceAnalysisSchema,
  type ReferenceAnalysis,
} from "@/features/forge/schemas";
import {
  claimJob,
  completeJson,
  creditBalance,
  failJob,
  finishJob,
  ForgeJobError,
  jobUpdater,
  reserve,
  failDeadJob,
} from "@/features/forge/server/job";
import {
  audioFacts,
  extractFrames,
  sceneChanges,
  transcribeFile,
} from "@/features/forge/server/media";
import { probeMedia } from "@/features/media/probe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ jobId: z.uuid() });

const referenceRowSchema = z.object({
  id: z.uuid(),
  position: z.number(),
  source: z.enum(["youtube", "tiktok", "upload", "link"]),
  url: z.string().nullable(),
  storage_key: z.string().nullable(),
  title: z.string().nullable(),
  status: z.string(),
  analysis: z.unknown().nullable(),
});
type ReferenceRow = z.infer<typeof referenceRowSchema>;

// a reference is for analysis only: 15 minutes at most
const MAX_REFERENCE_S = 15 * 60;
const CREDITS_PER_REFERENCE = 1;

async function acquire(
  supabase: SupabaseClient,
  reference: ReferenceRow,
  dir: string,
): Promise<string> {
  if (reference.source === "upload" && reference.storage_key) {
    const { data, error } = await supabase.storage.from("videos").download(reference.storage_key);
    if (error || !data) throw new ForgeJobError("storage_failed");
    const path = join(dir, `ref-${reference.position}.mp4`);
    await writeFile(path, Buffer.from(await data.arrayBuffer()));
    return path;
  }
  if (!reference.url) throw new ForgeJobError("unreachable");
  // a light copy for the analysis only (480p is plenty to understand the pictures)
  const prefix = `ref-${reference.position}.`;
  try {
    await runYtdlp([
      "-f",
      "bv*[height<=480]+ba/b[height<=480]/bv*[height<=720]+ba/b",
      "--match-filter",
      `duration<=${MAX_REFERENCE_S}`,
      "--merge-output-format",
      "mp4",
      "-o",
      join(dir, `${prefix}%(ext)s`),
      reference.url,
    ]);
  } catch (caught) {
    logger.warn("Reference download failed", { error: String(caught) });
    throw new ForgeJobError(caught instanceof YoutubeError ? caught.code : "unreachable");
  }
  const file = (await readdir(dir)).find(
    (name) => name.startsWith(prefix) && !name.endsWith(".part"),
  );
  if (!file) throw new ForgeJobError("too_long_or_unavailable");
  return join(dir, file);
}

async function analyzeOne(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  reference: ReferenceRow,
  dir: string,
): Promise<ReferenceAnalysis> {
  const file = await acquire(supabase, reference, dir);
  const media = await probeMedia(file).catch(() => null);
  if (!media || !media.width) throw new ForgeJobError("not_a_video");
  if (media.durationSeconds > MAX_REFERENCE_S) throw new ForgeJobError("too_long");
  await supabase
    .from("forge_references")
    .update({
      metadata: {
        durationS: Math.round(media.durationSeconds * 10) / 10,
        width: media.width,
        height: media.height,
        fps: media.fps,
      },
    })
    .eq("id", reference.id);

  // pictures: scene changes first, then evenly spread (cost and speed stay bounded)
  const maxFrames = Math.min(28, Math.max(10, Math.round(media.durationSeconds / 2.5)));
  const [scenes, facts, speech] = await Promise.all([
    sceneChanges(file),
    media.hasAudio ? audioFacts(file) : Promise.resolve({ silences: [], energy: [] }),
    media.hasAudio
      ? transcribeFile(supabase, file, dir, `${userId}/${projectId}/tmp-${reference.id}`)
      : Promise.resolve(null),
  ]);
  const times = sampleTimes(media.durationSeconds, scenes, maxFrames);
  const frames = await extractFrames(file, times, dir, `f${reference.position}`);
  if (frames.length === 0) throw new ForgeJobError("not_a_video");

  // the frames are kept for the report (thumbnails on the timeline)
  const stored: { at: number; key: string }[] = [];
  const images: { label: string; mediaType: "image/jpeg"; data: string }[] = [];
  for (const [index, frame] of frames.entries()) {
    const bytes = await readFile(frame.path);
    images.push({
      label: `t=${frame.at.toFixed(1)}s`,
      mediaType: "image/jpeg",
      data: bytes.toString("base64"),
    });
    const key = `${userId}/${projectId}/frames/${reference.id}-${index}.jpg`;
    const { error } = await supabase.storage
      .from("forge-media")
      .upload(key, bytes, { contentType: "image/jpeg", upsert: true });
    if (!error) stored.push({ at: frame.at, key });
  }

  const transcript = speech
    ? speech.words.map((word) => `[${(word.start / 1000).toFixed(1)}] ${word.text}`).join(" ")
    : "";
  const silences = facts.silences
    .slice(0, 30)
    .map((span) => `${span.start.toFixed(1)}-${span.end.toFixed(1)}s`)
    .join(", ");
  const analysis = await completeJson(
    {
      system: ANALYSIS_SYSTEM,
      user: analysisUserPrompt({
        title: reference.title,
        durationS: media.durationSeconds,
        transcript,
        silences,
        energy: describeEnergy(facts.energy),
      }),
      images,
      maxTokens: 8000,
      model: VISION_MODEL,
      effort: "high",
      timeoutMs: 300_000,
    },
    referenceAnalysisSchema,
  );
  analysis.hasSpeech = !!speech && speech.words.length > 3;
  if (speech) analysis.speechLanguage = speech.language;

  await supabase
    .from("forge_references")
    .update({
      status: "done",
      error_code: null,
      analysis,
      metadata: {
        durationS: Math.round(media.durationSeconds * 10) / 10,
        width: media.width,
        height: media.height,
        fps: media.fps,
        frames: stored,
      },
    })
    .eq("id", reference.id);
  return analysis;
}

// ClipForge step 2: each reference is fetched (analysis copy only), its frames and sound examined,
// Claude describes what happens over time, then a synthesis of all references. Started by
// startAnalysis (src/features/forge/actions.ts). 1 credit per reference analysed, taken at the end
// for the references that succeeded.
export const forgeAnalyze = task({
  id: "forge-analyze",
  machine: "medium-1x",
  maxDuration: 60 * 40,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => failDeadJob(payload),
  run: async (payload: unknown) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();
    const job = await claimJob(supabase, jobId);
    if (!job) return { skipped: "not_queued" };
    const update = jobUpdater(supabase, jobId);
    const workDir = await mkdtemp(join(tmpdir(), "forge-analyze-"));
    let reserved = 0;
    try {
      const { data: rows } = await supabase
        .from("forge_references")
        .select("id, position, source, url, storage_key, title, status, analysis")
        .eq("project_id", job.project_id)
        .order("position");
      const references = z.array(referenceRowSchema).parse(rows ?? []);
      if (references.length === 0) throw new ForgeJobError("no_reference");
      const todo = references.filter(
        (reference) => reference.status !== "done" || !reference.analysis,
      );
      if (
        todo.length > 0 &&
        (await creditBalance(supabase, job.user_id)) < todo.length * CREDITS_PER_REFERENCE
      ) {
        throw new ForgeJobError("insufficient_credits");
      }
      await supabase
        .from("forge_references")
        .update({ status: "analyzing", error_code: null })
        .in(
          "id",
          todo.map((reference) => reference.id),
        );
      await update({ progress: 8 });

      let done = 0;
      let succeeded = 0;
      // two at a time: fast, without overloading the machine
      const queue = [...todo];
      const worker = async () => {
        for (let reference = queue.shift(); reference; reference = queue.shift()) {
          const dir = await mkdtemp(join(workDir, "r-"));
          try {
            await analyzeOne(supabase, job.user_id, job.project_id, reference, dir);
            succeeded++;
          } catch (caught) {
            const code = caught instanceof ForgeJobError ? caught.code : "analysis_failed";
            logger.warn("Reference analysis failed", {
              reference: reference.id,
              error: String(caught),
            });
            await supabase
              .from("forge_references")
              .update({ status: "failed", error_code: code })
              .eq("id", reference.id);
          } finally {
            await rm(dir, { recursive: true, force: true });
            done++;
            await update({ progress: Math.round(8 + (77 * done) / todo.length) });
          }
        }
      };
      await Promise.all([worker(), worker()]);

      const { data: analysed } = await supabase
        .from("forge_references")
        .select("position, title, analysis, status")
        .eq("project_id", job.project_id)
        .eq("status", "done")
        .order("position");
      const ready = (analysed ?? []).flatMap((row) => {
        const parsed = referenceAnalysisSchema.safeParse(row.analysis);
        return parsed.success
          ? [
              {
                index: Number(row.position),
                title: (row.title as string | null) ?? null,
                analysis: parsed.data,
              },
            ]
          : [];
      });
      if (ready.length === 0) throw new ForgeJobError("all_references_failed");
      reserved = await reserve(supabase, job.user_id, jobId, succeeded * CREDITS_PER_REFERENCE);
      await update({ progress: 88 });

      const combined = await completeJson(
        {
          system: SYNTHESIS_SYSTEM,
          user: synthesisUserPrompt(ready),
          maxTokens: 4000,
          model: VISION_MODEL,
          effort: "medium",
        },
        combinedAnalysisSchema,
      );
      combined.analyzedAt = new Date().toISOString();
      await supabase
        .from("forge_projects")
        .update({ analysis: combined })
        .eq("project_id", job.project_id);
      await finishJob(supabase, jobId);
      return { references: ready.length, credits: reserved };
    } catch (caught) {
      const code = caught instanceof ForgeJobError ? caught.code : "unknown";
      logger.error("forge-analyze failed", { error: String(caught) });
      await supabase
        .from("forge_references")
        .update({ status: "failed", error_code: code })
        .eq("project_id", job.project_id)
        .eq("status", "analyzing");
      await failJob(supabase, jobId, code, reserved);
      return { failed: code };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  },
});
