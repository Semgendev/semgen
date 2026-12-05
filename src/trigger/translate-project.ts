import { logger, task, tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { transcriptSegmentSchema } from "@/features/transcription/types";
import {
  buildTranslatedTranscript,
  parseTranslation,
  segmentBatches,
  translationCost,
  translationSystemPrompt,
  translationUserPrompt,
} from "@/features/translation/logic";
import { AnthropicError, complete } from "@/lib/anthropic";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ jobId: z.uuid() });

const jobSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  project_id: z.uuid(),
  status: z.string(),
  options: z.object({ languages: z.array(z.string()).min(1).max(10) }).passthrough(),
});

const transcriptSchema = z.object({
  language: z.string(),
  segments: z.array(transcriptSegmentSchema).min(1),
});

const projectSchema = z.object({ duration_s: z.number().nullable() });

// A batch gets a few tries: the model can answer with a missing item, or the API can be busy.
const BATCH_ATTEMPTS = 3;

class JobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function translateBatch(system: string, items: { id: number; text: string }[]) {
  const user = translationUserPrompt(items);
  // Room for a translation up to about twice as long as the source, in tokens.
  const maxTokens = Math.min(16_000, 1_000 + user.length);
  for (let attempt = 1; attempt <= BATCH_ATTEMPTS; attempt++) {
    try {
      const { text, truncated } = await complete({ system, user, maxTokens });
      const parsed = truncated ? null : parseTranslation(text, items);
      if (parsed) return parsed;
      logger.warn("Unusable translation, retrying", { attempt, truncated });
    } catch (error) {
      if (error instanceof AnthropicError && !error.retryable) {
        throw new JobError(error.status === 0 ? "provider_not_configured" : "provider_failed");
      }
      logger.warn("Translation request failed, retrying", { attempt, error: String(error) });
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
  }
  throw new JobError("provider_failed");
}

export const translateProject = task({
  id: "translate-project",
  maxDuration: 60 * 30,
  // Retrying the whole run could bill twice: failures are handled (and refunded) explicitly instead.
  retry: { maxAttempts: 1 },
  run: async (payload: unknown, { ctx }) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();

    const updateJob = async (fields: Record<string, unknown>) => {
      const { error } = await supabase.from("jobs").update(fields).eq("id", jobId);
      if (error) throw error;
    };

    const { data: rawJob, error: jobError } = await supabase
      .from("jobs")
      .select("id, user_id, project_id, status, options")
      .eq("id", jobId)
      .single();
    if (jobError) throw jobError;
    const job = jobSchema.parse(rawJob);
    if (job.status !== "queued") {
      logger.warn("Job is not queued, skipping", { jobId, status: job.status });
      return { skipped: true };
    }

    let creditsReserved = 0;
    const done: string[] = [];

    try {
      await updateJob({
        status: "running",
        progress: 5,
        started_at: new Date().toISOString(),
        trigger_run_id: ctx.run.id,
      });

      const [
        { data: rawTranscript, error: transcriptError },
        { data: rawProject, error: projectError },
      ] = await Promise.all([
        supabase
          .from("transcripts")
          .select("language, segments")
          .eq("project_id", job.project_id)
          .eq("is_original", true)
          .single(),
        supabase.from("projects").select("duration_s").eq("id", job.project_id).single(),
      ]);
      if (transcriptError || !rawTranscript) throw new JobError("no_transcript");
      if (projectError) throw projectError;
      const source = transcriptSchema.parse(rawTranscript);
      const project = projectSchema.parse(rawProject);
      const duration = project.duration_s ?? (source.segments.at(-1)?.end ?? 0) / 1000;

      // 1. Reserve the credits for every language before any paid call.
      const languages = job.options.languages;
      const cost = translationCost(duration, languages.length);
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
      await updateJob({ progress: 10 });

      // 2. Translate each language, batch by batch, keeping every segment's time slot.
      const batches = segmentBatches(source.segments);
      const steps = languages.length * batches.length;
      let step = 0;
      for (const language of languages) {
        const system = translationSystemPrompt(source.language, language);
        const translations = new Map<number, string>();
        for (const batch of batches) {
          for (const [id, text] of await translateBatch(system, batch)) translations.set(id, text);
          step += 1;
          await updateJob({ progress: Math.min(95, 10 + Math.round((85 * step) / steps)) });
        }

        const track = buildTranslatedTranscript(source.segments, translations, language);
        // Replaces an earlier translation into the same language (the unique index is partial, so
        // an upsert cannot target it).
        const { error: deleteError } = await supabase
          .from("transcripts")
          .delete()
          .eq("project_id", job.project_id)
          .eq("language", language)
          .eq("is_original", false);
        if (deleteError) throw deleteError;
        const { data: inserted, error: upsertError } = await supabase
          .from("transcripts")
          .insert({
            project_id: job.project_id,
            user_id: job.user_id,
            job_id: jobId,
            language,
            is_original: false,
            provider: "claude",
            text: track.text,
            words: track.words,
            segments: track.segments,
          })
          .select("id")
          .single();
        if (upsertError) throw upsertError;
        // key words of the translation, in its own language; best effort
        await tasks
          .trigger("pick-key-words", { transcriptId: inserted.id })
          .catch((cause: unknown) =>
            logger.warn("Key words not started", { cause: String(cause) }),
          );
        done.push(language);
      }

      await updateJob({
        status: "succeeded",
        progress: 100,
        finished_at: new Date().toISOString(),
      });
      return { languages: done, credits: cost };
    } catch (error) {
      const code = error instanceof JobError ? error.code : "unknown";
      logger.error("Translation job failed", { jobId, code, done, error: String(error) });

      // All or nothing for the bill: a failed job is refunded in full, even if some languages
      // were already saved (the user keeps them).
      if (creditsReserved > 0) {
        const { error: refundError } = await supabase.rpc("refund_credits", { p_job_id: jobId });
        if (refundError) logger.error("Refund failed", { jobId, refundError });
      }
      await updateJob({
        status: "failed",
        error_code: code,
        finished_at: new Date().toISOString(),
      });
      return { failed: true, code };
    }
  },
});
