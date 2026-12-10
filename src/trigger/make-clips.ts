import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { logger, task, tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { downloadVideo, DownloadError } from "@/features/clips/download";
import {
  CLIPS_MODEL,
  CLIPS_SYSTEM,
  clipsCost,
  clipsMinimumCost,
  clipsUserPrompt,
  directDownloadUrl,
  evenMoments,
  MAX_SOURCE_SECONDS,
  parseClipsAnswer,
  resolveClipping,
  sentencesOf,
  wordsOfMoment,
  type Clipping,
  type MadeClip,
} from "@/features/clips/plan";
import { runFfmpeg } from "@/features/media/ffmpeg";
import { probeMedia } from "@/features/media/probe";
import { buildSegments } from "@/features/transcription/logic";
import { createAssemblyAiProvider } from "@/features/transcription/providers/assemblyai";
import type { TranscriptionProvider, TranscriptWord } from "@/features/transcription/types";
import { AnthropicError, complete } from "@/lib/anthropic";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  downloadYoutubeAudio,
  downloadYoutubeSection,
  YoutubeError,
} from "@/features/clips/youtube";

const payloadSchema = z.object({ jobId: z.uuid() });

const jobSchema = z.object({
  id: z.uuid(),
  project_id: z.uuid(),
  user_id: z.uuid(),
  options: z.object({ language: z.string().nullable().optional() }).catch({}),
});

const POLL_MS = 6_000;
const MAX_POLLS = 600;
// a clip must fit the videos bucket (50 MB, Supabase free plan)
const MAX_CLIP_BYTES = 48 * 1024 * 1024;

class JobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

// AssemblyAI for every language here (like transcribe-project, Scribe is not wired yet)
function getProvider(): TranscriptionProvider {
  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  if (!apiKey) throw new JobError("provider_not_configured");
  return createAssemblyAiProvider(apiKey, process.env.ASSEMBLYAI_BASE_URL);
}

// a clip of the long video: never larger than 1080p, H.264 + AAC, ready for every step after
function cutArgs(input: string, output: string, startMs: number, endMs: number, crf: number) {
  return [
    "-y",
    "-ss",
    (startMs / 1000).toFixed(3),
    "-i",
    input,
    "-t",
    ((endMs - startMs) / 1000).toFixed(3),
    "-map",
    "0:v:0",
    "-map",
    "0:a:0",
    "-vf",
    "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    String(crf),
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "160k",
    "-movflags",
    "+faststart",
    output,
  ];
}

// Clipping: the long video of a link → the best moments as ordinary projects, captions ready.
// Started by requestClips (src/features/clips/actions.ts).
export const makeClips = task({
  id: "make-clips",
  machine: "large-1x",
  maxDuration: 60 * 90,
  retry: { maxAttempts: 1 },
  run: async (payload: unknown) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();

    // claim the job: a second run of the same job does nothing
    const { data: claimed } = await supabase
      .from("jobs")
      .update({ status: "running", started_at: new Date().toISOString(), progress: 2 })
      .eq("id", jobId)
      .eq("status", "queued")
      .select("id, project_id, user_id, options")
      .maybeSingle();
    if (!claimed) return { skipped: "not_queued" };
    const job = jobSchema.parse(claimed);
    const { data: projectRow } = await supabase
      .from("projects")
      .select("clipping")
      .eq("id", job.project_id)
      .maybeSingle();
    let clipping: Clipping | null = resolveClipping(projectRow?.clipping);

    const updateJob = async (fields: Record<string, unknown>) => {
      await supabase.from("jobs").update(fields).eq("id", jobId);
    };
    const save = async (next: Partial<Clipping>) => {
      if (!clipping) return;
      clipping = { ...clipping, ...next };
      await supabase.from("projects").update({ clipping }).eq("id", job.project_id);
    };

    let creditsReserved = 0;
    const workDir = await mkdtemp(join(tmpdir(), "clips-"));
    const audioKey = `${job.user_id}/${job.project_id}/audio.m4a`;
    try {
      if (!clipping) throw new JobError("invalid_request");
      const link = directDownloadUrl(clipping.url);
      if (!link) throw new JobError("unsupported_link");

      // 1. the long video (YouTube: its sound only for now, the moments are fetched at step 5)
      await save({ step: "downloading" });
      const isYoutube = link.source === "youtube";
      let sourcePath = join(workDir, "source");
      try {
        if (isYoutube) sourcePath = await downloadYoutubeAudio(link.url, workDir);
        else await downloadVideo(link.url, sourcePath);
      } catch (caught) {
        if (caught instanceof YoutubeError)
          logger.warn("YouTube download failed", { error: caught.message });
        if (caught instanceof DownloadError || caught instanceof YoutubeError) {
          throw new JobError(caught.code);
        }
        throw new JobError("unreachable");
      }
      const media = await probeMedia(sourcePath).catch(() => null);
      if (!media || (!isYoutube && !media.width)) throw new JobError("not_a_video");
      if (media.durationSeconds > MAX_SOURCE_SECONDS) throw new JobError("too_long");
      if (!media.hasAudio) throw new JobError("no_audio");
      await save({ durationS: media.durationSeconds });
      await updateJob({ progress: 15 });

      // 2. credits: only the chosen clips are paid (taken at step 4); here, just make sure the
      // balance can pay for them before the transcription costs anything
      const { data: ledger, error: ledgerError } = await supabase
        .from("credit_ledger")
        .select("delta")
        .eq("user_id", job.user_id);
      if (ledgerError) throw new JobError("unknown");
      const balance = (ledger ?? []).reduce((sum, row) => sum + Number(row.delta), 0);
      if (balance < clipsMinimumCost(clipping.count)) throw new JobError("insufficient_credits");

      // 3. the sound alone (small: 2 h ≈ 29 MB), sent to the transcription
      await save({ step: "transcribing" });
      const audioPath = join(workDir, "audio.m4a");
      await runFfmpeg([
        "-y",
        "-i",
        sourcePath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "aac",
        "-b:a",
        "32k",
        audioPath,
      ]);
      const { error: audioError } = await supabase.storage
        .from("videos")
        .upload(audioKey, await readFile(audioPath), { contentType: "video/mp4", upsert: true });
      if (audioError) throw new JobError("storage_failed");
      const { data: signed } = await supabase.storage
        .from("videos")
        .createSignedUrl(audioKey, 60 * 60);
      if (!signed) throw new JobError("storage_failed");

      const language = job.options.language ?? null;
      const provider = getProvider();
      const externalId = await provider.submit({ mediaUrl: signed.signedUrl, language });
      let status = await provider.check(externalId);
      // plain waits (not checkpoints): the downloaded video must stay on this machine's disk
      for (let poll = 1; status.state === "processing" && poll <= MAX_POLLS; poll++) {
        await updateJob({ progress: Math.min(60, 20 + poll) });
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        status = await provider.check(externalId);
      }
      await supabase.storage.from("videos").remove([audioKey]);
      if (status.state === "processing") throw new JobError("provider_timeout");
      if (status.state === "failed") throw new JobError("provider_failed");
      const result = status.result;
      if (result.words.length === 0) throw new JobError("no_speech");
      await updateJob({ progress: 62 });

      // 4. the moments, chosen by Claude (even slices if it cannot answer)
      await save({ step: "choosing" });
      const sentences = sentencesOf(result.words);
      const durationMs = Math.round(media.durationSeconds * 1000);
      let moments = null;
      for (let attempt = 1; attempt <= 2 && !moments; attempt++) {
        try {
          const answer = await complete({
            system: CLIPS_SYSTEM,
            user: clipsUserPrompt(sentences, clipping.count, clipping.lengthS),
            maxTokens: 2_000,
            model: CLIPS_MODEL,
          });
          moments = answer.truncated
            ? null
            : parseClipsAnswer(
                answer.text,
                sentences,
                clipping.count,
                clipping.lengthS,
                durationMs,
              );
          if (moments && moments.length === 0) moments = null;
        } catch (caught) {
          logger.warn("Clip choice failed", { attempt, error: String(caught) });
          if (caught instanceof AnthropicError && !caught.retryable) break;
        }
      }
      moments ??= evenMoments(sentences, clipping.count, clipping.lengthS);
      if (moments.length === 0) throw new JobError("no_moment");

      // the price, now known: 1 credit per started minute of each chosen clip
      const cost = clipsCost(moments);
      const { error: reserveError } = await supabase.rpc("reserve_credits", {
        p_user_id: job.user_id,
        p_job_id: jobId,
        p_amount: cost,
      });
      if (reserveError) {
        throw new JobError(
          reserveError.message.includes("insufficient_credits")
            ? "insufficient_credits"
            : "unknown",
        );
      }
      creditsReserved = cost;
      await updateJob({ progress: 68 });

      // 5. one project per moment: its video, its captions, then the usual background steps
      await save({ step: "cutting" });
      const made: MadeClip[] = [];
      for (const [index, moment] of moments.entries()) {
        const title = (moment.title || `Clip ${index + 1}`).slice(0, 120);
        const { data: inserted, error: insertError } = await supabase
          .from("projects")
          .insert({
            user_id: job.user_id,
            title,
            status: "processing",
            clip_of: job.project_id,
          })
          .select("id")
          .single();
        if (insertError || !inserted) throw new JobError("unknown");
        const clipId = z.uuid().parse(inserted.id);
        const clipPath = join(workDir, `clip-${index}.mp4`);
        // YouTube: only this moment is downloaded, then cut like the others (from 0)
        let input = sourcePath;
        let [from, to] = [moment.start, moment.end];
        if (isYoutube) {
          try {
            input = await downloadYoutubeSection(link.url, workDir, `yt-${index}`, from, to);
          } catch (caught) {
            logger.warn("YouTube section failed", { error: String(caught) });
            await supabase.from("projects").update({ status: "failed" }).eq("id", clipId);
            throw new JobError(caught instanceof YoutubeError ? caught.code : "unreachable");
          }
          [from, to] = [0, moment.end - moment.start];
        }
        await runFfmpeg(cutArgs(input, clipPath, from, to, 20));
        if ((await stat(clipPath)).size > MAX_CLIP_BYTES) {
          await runFfmpeg(cutArgs(input, clipPath, from, to, 27));
        }
        if (input !== sourcePath) await rm(input, { force: true });
        const size = (await stat(clipPath)).size;
        const info = await probeMedia(clipPath);
        const key = `${job.user_id}/${clipId}/source.mp4`;
        const { error: uploadError } = await supabase.storage
          .from("videos")
          .upload(key, await readFile(clipPath), { contentType: "video/mp4", upsert: true });
        await rm(clipPath, { force: true });
        if (uploadError) {
          await supabase.from("projects").update({ status: "failed" }).eq("id", clipId);
          throw new JobError("storage_failed");
        }
        const words: TranscriptWord[] = wordsOfMoment(result.words, moment);
        const { data: transcript } = await supabase
          .from("transcripts")
          .insert({
            project_id: clipId,
            user_id: job.user_id,
            job_id: jobId,
            language: result.language,
            language_confidence: result.languageConfidence,
            is_original: true,
            provider: result.provider,
            text: words.map((word) => word.text).join(" "),
            words,
            segments: buildSegments(words),
          })
          .select("id")
          .single();
        await supabase
          .from("projects")
          .update({
            source_video_key: key,
            source_size_bytes: size,
            duration_s: info.durationSeconds,
            width: info.width,
            height: info.height,
            fps: info.fps,
            detected_language: result.language,
            status: "ready",
          })
          .eq("id", clipId);
        // best effort, like after an ordinary transcription
        await Promise.all([
          tasks.trigger("create-video-preview", { projectId: clipId }),
          tasks.trigger("create-working-copy", { projectId: clipId }),
          tasks.trigger("track-faces", { projectId: clipId }),
          transcript ? tasks.trigger("pick-key-words", { transcriptId: transcript.id }) : null,
        ]).catch((cause: unknown) =>
          logger.warn("Clip follow-up not started", { cause: String(cause) }),
        );

        made.push({
          projectId: clipId,
          start: moment.start,
          end: moment.end,
          title,
          score: moment.score,
        });
        await save({ clips: made });
        await updateJob({ progress: Math.round(68 + (30 * (index + 1)) / moments.length) });
      }

      await save({ step: "ready" });
      await supabase
        .from("projects")
        .update({
          status: "ready",
          detected_language: result.language,
          duration_s: media.durationSeconds,
        })
        .eq("id", job.project_id);
      await updateJob({
        status: "succeeded",
        progress: 100,
        finished_at: new Date().toISOString(),
      });
      return { clips: made.length, credits: cost };
    } catch (caught) {
      const code = caught instanceof JobError ? caught.code : "unknown";
      logger.error("Clipping failed", { jobId, code, error: String(caught) });
      if (creditsReserved > 0) {
        const { error: refundError } = await supabase.rpc("refund_credits", { p_job_id: jobId });
        if (refundError) logger.error("Refund failed", { jobId, refundError });
      }
      await supabase.storage.from("videos").remove([audioKey]);
      await save({ step: "failed" });
      await supabase.from("projects").update({ status: "failed" }).eq("id", job.project_id);
      await updateJob({
        status: "failed",
        error_code: code,
        finished_at: new Date().toISOString(),
      });
      return { failed: true, code };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  },
});
