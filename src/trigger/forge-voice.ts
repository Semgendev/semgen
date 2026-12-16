import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import { wordsFromAlignment } from "@/features/forge/align";
import { layoutNarration, staleBeats, textHash } from "@/features/forge/pacing";
import {
  approvedScriptSchema,
  narrationSchema,
  voiceSettingsSchema,
  type Narration,
} from "@/features/forge/schemas";
import {
  claimJob,
  creditBalance,
  failJob,
  finishJob,
  ForgeJobError,
  jobUpdater,
  reserve,
  failDeadJob,
} from "@/features/forge/server/job";
import { probeMedia } from "@/features/media/probe";
import { ElevenLabsError, remainingCharacters, synthesize } from "@/lib/elevenlabs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ jobId: z.uuid() });
const optionsSchema = z.object({ beatIds: z.array(z.string().max(40)).max(40).optional() });

// 1 credit per started 700 characters narrated (≈ 30 s of speech)
export function voiceCost(characters: number): number {
  return characters <= 0 ? 0 : Math.ceil(characters / 700);
}

// ClipForge step 6: the approved script read by the chosen ElevenLabs voice, one file per beat, with
// word timings. Only new or changed beats (or those asked for) are generated again.
export const forgeVoice = task({
  id: "forge-voice",
  machine: "micro",
  maxDuration: 60 * 20,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => failDeadJob(payload),
  run: async (payload: unknown) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();
    const job = await claimJob(supabase, jobId);
    if (!job) return { skipped: "not_queued" };
    const update = jobUpdater(supabase, jobId);
    const workDir = await mkdtemp(join(tmpdir(), "forge-voice-"));
    let reserved = 0;
    try {
      const options = optionsSchema.parse(job.options);
      const { data: forge } = await supabase
        .from("forge_projects")
        .select("approved_script, voice, narration")
        .eq("project_id", job.project_id)
        .single();
      if (!forge) throw new ForgeJobError("project_not_found");
      const approved = approvedScriptSchema.safeParse(forge.approved_script);
      if (!approved.success) throw new ForgeJobError("script_not_approved");
      const voice = voiceSettingsSchema.parse(forge.voice ?? {});
      if (!voice.voiceId) throw new ForgeJobError("no_voice");
      const previous = narrationSchema.safeParse(forge.narration);
      // a library voice speaks as is: no need to add it to the account (no voice slot used)
      const accountVoiceId = voice.voiceId;
      // unchanged sentences keep their audio, even across script versions
      const old: Narration | null = previous.success ? previous.data : null;
      const beats = approved.data.beats;
      const stale = new Set([
        ...staleBeats(beats, old, accountVoiceId),
        ...(options.beatIds ?? []),
      ]);
      const characters = beats
        .filter((beat) => stale.has(beat.id))
        .reduce((sum, beat) => sum + beat.text.length, 0);

      const cost = voiceCost(characters);
      if (cost > 0) {
        if ((await creditBalance(supabase, job.user_id)) < cost)
          throw new ForgeJobError("insufficient_credits");
        const left = await remainingCharacters();
        if (left !== null && left < characters) throw new ForgeJobError("voice_quota");
        reserved = await reserve(supabase, job.user_id, jobId, cost);
      }
      await update({ progress: 10 });

      const sections: Narration["sections"] = [];
      let done = 0;
      for (const [index, beat] of beats.entries()) {
        const hash = textHash(beat.text);
        const kept = old?.sections.find(
          (section) => section.beatId === beat.id && section.textHash === hash,
        );
        if (kept && !stale.has(beat.id)) {
          sections.push(kept);
          continue;
        }
        const speech = await synthesize({
          voiceId: accountVoiceId,
          text: beat.text,
          previousText: beats[index - 1]?.text,
          nextText: beats[index + 1]?.text,
          settings: voice,
        });
        const file = join(workDir, `${beat.id}.mp3`);
        await writeFile(file, speech.audio);
        const info = await probeMedia(file).catch(() => null);
        const words = wordsFromAlignment(speech.alignment);
        const durationMs = Math.round(
          1000 * (info?.durationSeconds ?? words[words.length - 1]?.end ?? 0),
        );
        const key = `${job.user_id}/${job.project_id}/voice/${beat.id}-${hash}-${Date.now().toString(36)}.mp3`;
        const { error } = await supabase.storage
          .from("forge-media")
          .upload(key, speech.audio, { contentType: "audio/mpeg", upsert: true });
        if (error) throw new ForgeJobError("storage_failed");
        sections.push({ beatId: beat.id, textHash: hash, key, durationMs, words });
        done++;
        await update({ progress: Math.round(10 + (85 * done) / Math.max(1, stale.size)) });
      }

      const narration: Narration = {
        scriptVersionId: approved.data.versionId,
        voiceId: accountVoiceId,
        sections,
        gapMs: old?.gapMs ?? 220,
        totalMs: 0,
      };
      narration.totalMs = layoutNarration(narration).totalMs;
      await supabase.from("forge_projects").update({ narration }).eq("project_id", job.project_id);
      // the old files no longer used
      const used = new Set(sections.map((section) => section.key));
      const unused = (old?.sections ?? [])
        .map((section) => section.key)
        .filter((key) => !used.has(key));
      if (unused.length > 0) await supabase.storage.from("forge-media").remove(unused);
      await finishJob(supabase, jobId);
      return { generated: done, credits: reserved };
    } catch (caught) {
      const code =
        caught instanceof ForgeJobError
          ? caught.code
          : caught instanceof ElevenLabsError
            ? caught.status === 401
              ? "voice_auth"
              : caught.status === 429
                ? "voice_busy"
                : caught.code === "quota_exceeded"
                  ? "voice_quota"
                  : "voice_failed"
            : "unknown";
      logger.error("forge-voice failed", { error: String(caught) });
      await failJob(supabase, jobId, code, reserved);
      return { failed: code };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  },
});
