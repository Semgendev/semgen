import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { logger, task, tasks } from "@trigger.dev/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { alignCustomText } from "@/features/forge/align";
import { canProduce, complianceChecklist } from "@/features/forge/compliance";
import {
  evenShots,
  joinArgs,
  mixArgs,
  repairShots,
  shotArgs,
  shotStarts,
  FADE_S,
  type AssetSpan,
} from "@/features/forge/edit";
import { sampleTimes } from "@/features/forge/frames";
import { layoutNarration, textHash } from "@/features/forge/pacing";
import {
  EDIT_SYSTEM,
  editUserPrompt,
  JUDGE_MODEL,
  SCRIPT_MODEL,
  SHOTS_SYSTEM,
} from "@/features/forge/prompts";
import {
  approvedScriptSchema,
  assetAnalysisSchema,
  audioChoiceSchema,
  narrationSchema,
  resolveSettings,
  RIGHTS,
  shotSchema,
  subtitlesSchema,
  type AssetAnalysis,
  type Production,
  type Shot,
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
import { extractFrames, sceneChanges } from "@/features/forge/server/media";
import { runFfmpeg } from "@/features/media/ffmpeg";
import { probeMedia } from "@/features/media/probe";
import { buildSegments } from "@/features/transcription/logic";
import type { TranscriptWord } from "@/features/transcription/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ jobId: z.uuid() });

const assetRowSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["video", "music", "sfx"]),
  origin: z.string(),
  rights: z.enum(RIGHTS),
  title: z.string().nullable(),
  storage_key: z.string().nullable(),
  url: z.string().nullable(),
  analysis: z.unknown().nullable(),
});
type AssetRow = z.infer<typeof assetRowSchema>;

const SIZES = {
  "9:16": [1080, 1920],
  "16:9": [1920, 1080],
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
} as const;
// the result must fit the videos bucket (50 MB, Supabase free plan)
const MAX_OUTPUT_BYTES = 48 * 1024 * 1024;
const SFX_VARIANTS = 3;

// 2 credits per started minute of finished video
export function produceCost(totalS: number): number {
  return Math.max(1, Math.ceil(totalS / 60)) * 2;
}

async function fetchAsset(
  supabase: SupabaseClient,
  asset: AssetRow,
  dir: string,
  name: string,
): Promise<string> {
  const path = join(dir, name);
  if (asset.storage_key) {
    const bucket = asset.origin === "upload" ? "videos" : "forge-media";
    const { data, error } = await supabase.storage.from(bucket).download(asset.storage_key);
    if (error || !data) throw new ForgeJobError("storage_failed");
    await writeFile(path, Buffer.from(await data.arrayBuffer()));
    return path;
  }
  if (!asset.url?.startsWith("https://")) throw new ForgeJobError("asset_unreachable");
  const response = await fetch(asset.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new ForgeJobError("asset_unreachable");
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
  return path;
}

// What is in a clip, shot by shot (kept on the asset: described once, reused by every edit)
async function describeClip(
  file: string,
  durationS: number,
  dir: string,
  id: string,
): Promise<AssetAnalysis> {
  const scenes = await sceneChanges(file, 0.28);
  const times = sampleTimes(
    durationS,
    scenes,
    Math.min(16, Math.max(5, Math.round(durationS / 2))),
  );
  const frames = await extractFrames(file, times, dir, `a-${id}`);
  const images = await Promise.all(
    frames.map(async (frame) => ({
      label: `t=${frame.at.toFixed(1)}s`,
      mediaType: "image/jpeg" as const,
      data: (await readFile(frame.path)).toString("base64"),
    })),
  );
  try {
    return await completeJson(
      {
        system: SHOTS_SYSTEM,
        user: `Clip length: ${durationS.toFixed(1)} s. Describe it now.`,
        images,
        maxTokens: 3000,
        model: JUDGE_MODEL,
        effort: "low",
        timeoutMs: 180_000,
      },
      assetAnalysisSchema,
    );
  } catch {
    return { summary: "", shots: [{ start: 0, end: durationS, description: "clip", quality: 5 }] };
  }
}

// ClipForge step 8: the approved narration, the user's own (or licensed) footage cut by Claude on
// the story, the music under the voice and the sound effects on the cuts → one MP4, opened as an
// ordinary SemGen project (captions on the narration, styled with the chosen preset, exportable).
export const forgeProduce = task({
  id: "forge-produce",
  machine: "large-1x",
  maxDuration: 60 * 45,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => failDeadJob(payload),
  run: async (payload: unknown) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();
    const job = await claimJob(supabase, jobId);
    if (!job) return { skipped: "not_queued" };
    const update = jobUpdater(supabase, jobId);
    const workDir = await mkdtemp(join(tmpdir(), "forge-produce-"));
    let reserved = 0;
    const saveProduction = async (fields: Partial<Production>) => {
      const { data } = await supabase
        .from("forge_projects")
        .select("production")
        .eq("project_id", job.project_id)
        .single();
      const current = (data?.production as Record<string, unknown> | null) ?? {};
      await supabase
        .from("forge_projects")
        .update({ production: { ...current, ...fields } })
        .eq("project_id", job.project_id);
    };
    try {
      await saveProduction({ status: "running", step: "checking", errorCode: null });
      const { data: forge } = await supabase
        .from("forge_projects")
        .select("settings, approved_script, narration, subtitles, audio")
        .eq("project_id", job.project_id)
        .single();
      if (!forge) throw new ForgeJobError("project_not_found");
      const settings = resolveSettings(forge.settings);
      const approved = approvedScriptSchema.safeParse(forge.approved_script);
      const narrationParsed = narrationSchema.safeParse(forge.narration);
      const subtitles = subtitlesSchema.parse(forge.subtitles ?? {});
      const audio = audioChoiceSchema.parse(forge.audio ?? {});
      const { data: assetRows } = await supabase
        .from("forge_assets")
        .select("id, kind, origin, rights, title, storage_key, url, analysis")
        .eq("project_id", job.project_id);
      const assets = z.array(assetRowSchema).parse(assetRows ?? []);
      const { data: referenceRows } = await supabase
        .from("forge_references")
        .select("storage_key")
        .eq("project_id", job.project_id);
      const videos = assets.filter((asset) => asset.kind === "video");
      const music = audio.musicAssetId
        ? (assets.find((asset) => asset.id === audio.musicAssetId) ?? null)
        : null;

      // the narration must read exactly the approved script
      const narrationMatches =
        approved.success &&
        narrationParsed.success &&
        approved.data.beats.every((beat) =>
          narrationParsed.data.sections.some(
            (section) => section.beatId === beat.id && section.textHash === textHash(beat.text),
          ),
        );
      const checklist = complianceChecklist({
        scriptApproved: approved.success,
        narrationReady: !!narrationMatches,
        assets: videos.map((asset) => ({
          kind: asset.kind,
          rights: asset.rights,
          storageKey: asset.storage_key,
        })),
        referenceKeys: (referenceRows ?? []).flatMap((row) =>
          row.storage_key ? [String(row.storage_key)] : [],
        ),
        musicRights: music?.rights ?? null,
      });
      if (!canProduce(checklist) || !approved.success || !narrationParsed.success) {
        throw new ForgeJobError(
          `compliance_${checklist.find((item) => !item.ok && item.blocking)?.id ?? "failed"}`,
        );
      }
      const narration = {
        ...narrationParsed.data,
        // in the order of the approved script
        sections: approved.data.beats.map((beat) =>
          narrationParsed.data.sections.find((section) => section.beatId === beat.id)!,
        ),
      };
      const layout = layoutNarration(narration);
      const totalS = Math.round(layout.totalMs / 10) / 100 + 0.6;

      const cost = produceCost(totalS);
      if ((await creditBalance(supabase, job.user_id)) < cost)
        throw new ForgeJobError("insufficient_credits");
      reserved = await reserve(supabase, job.user_id, jobId, cost);
      await update({ progress: 5 });

      // 1. footage: downloaded, measured, described once
      await saveProduction({ step: "footage" });
      const files = new Map<string, string>();
      const spans: AssetSpan[] = [];
      const catalogue: Parameters<typeof editUserPrompt>[0]["catalogue"][number][] = [];
      for (const [index, asset] of videos.entries()) {
        const file = await fetchAsset(supabase, asset, workDir, `asset-${index}.mp4`);
        const info = await probeMedia(file).catch(() => null);
        if (!info?.width || info.durationSeconds < 0.5) continue;
        files.set(asset.id, file);
        spans.push({ id: asset.id, durationS: info.durationSeconds });
        let analysis = assetAnalysisSchema.safeParse(asset.analysis).data ?? null;
        if (!analysis) {
          analysis = await describeClip(file, info.durationSeconds, workDir, String(index));
          await supabase
            .from("forge_assets")
            .update({ analysis, status: "ready" })
            .eq("id", asset.id);
        }
        catalogue.push({
          assetId: asset.id,
          durationS: Math.round(info.durationSeconds * 10) / 10,
          summary: analysis.summary,
          shots: analysis.shots,
        });
        await update({ progress: Math.round(5 + (25 * (index + 1)) / videos.length) });
      }
      if (spans.length === 0) throw new ForgeJobError("no_usable_footage");

      // 2. the edit, decided on the story; made safe; even cuts if the answer is unusable
      await saveProduction({ step: "editing" });
      const beats = approved.data.beats.map((beat) => {
        const span = layout.beatSpans.find((one) => one.beatId === beat.id)!;
        return {
          beatId: beat.id,
          start: span.start,
          end: span.end,
          text: beat.text,
          visual: beat.visual,
        };
      });
      let shots: Shot[] = [];
      try {
        const plan = await completeJson(
          {
            system: EDIT_SYSTEM,
            user: editUserPrompt({ beats, totalS, catalogue }),
            maxTokens: 10000,
            model: SCRIPT_MODEL,
            effort: "high",
            timeoutMs: 300_000,
          },
          z.object({ shots: z.array(shotSchema).min(1).max(200) }),
        );
        shots = repairShots(plan.shots, spans, totalS);
      } catch (caught) {
        logger.warn("Edit plan failed, even cuts used", { error: String(caught) });
      }
      if (shots.length === 0) shots = evenShots(spans, layout.beatSpans, totalS);
      await saveProduction({ shots });
      await update({ progress: 40 });

      // 3. pictures: each shot, then joined
      await saveProduction({ step: "rendering" });
      const [width, height] = SIZES[settings.format];
      const clips: string[] = [];
      for (const [index, shot] of shots.entries()) {
        const output = join(workDir, `shot-${index}.mp4`);
        await runFfmpeg(
          shotArgs({
            source: files.get(shot.assetId)!,
            output,
            shot,
            extraS: shots[index + 1]?.transition === "fade" ? FADE_S : 0,
            width,
            height,
          }),
        );
        clips.push(output);
        await update({ progress: Math.round(40 + (35 * (index + 1)) / shots.length) });
      }
      const picture = join(workDir, "picture.mp4");
      await runFfmpeg(joinArgs({ clips, shots, output: picture }));
      for (const clip of clips) await rm(clip, { force: true });

      // 4. sound: narration, music, effects
      await saveProduction({ step: "mixing" });
      const narrationFiles: { file: string; offsetMs: number }[] = [];
      for (const [index, section] of narration.sections.entries()) {
        const { data, error } = await supabase.storage.from("forge-media").download(section.key);
        if (error || !data) throw new ForgeJobError("narration_missing");
        const file = join(workDir, `voice-${index}.mp3`);
        await writeFile(file, Buffer.from(await data.arrayBuffer()));
        narrationFiles.push({ file, offsetMs: layout.offsetsMs[index]! });
      }
      const musicFile = music
        ? await fetchAsset(supabase, music, workDir, "music.mp3").catch(() => null)
        : null;
      const starts = shotStarts(shots);
      const sfx = audio.sfx
        ? shots.flatMap((shot, index) =>
            shot.sfx
              ? [
                  {
                    file: join(
                      process.cwd(),
                      "public",
                      "sfx",
                      `${shot.sfx}-${(index % SFX_VARIANTS) + 1}.mp3`,
                    ),
                    atS: starts[index]!,
                  },
                ]
              : [],
          )
        : [];
      const output = join(workDir, "final.mp4");
      await runFfmpeg(
        mixArgs({
          video: picture,
          narration: narrationFiles,
          music: musicFile
            ? { file: musicFile, volume: audio.musicVolume, ducking: audio.ducking }
            : null,
          sfx,
          sfxVolume: audio.sfxVolume,
          voiceVolume: audio.voiceVolume,
          totalS,
          output,
        }),
      );
      let finalPath = output;
      if ((await stat(output)).size > MAX_OUTPUT_BYTES) {
        finalPath = join(workDir, "final-small.mp4");
        await runFfmpeg([
          "-y",
          "-i",
          output,
          "-c:v",
          "libx264",
          "-preset",
          "medium",
          "-crf",
          "24",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "copy",
          "-movflags",
          "+faststart",
          finalPath,
        ]);
      }
      const size = (await stat(finalPath)).size;
      if (size > MAX_OUTPUT_BYTES) throw new ForgeJobError("too_large");
      const info = await probeMedia(finalPath);
      await update({ progress: 90 });

      // 5. an ordinary SemGen project: its captions are the narration (or the user's own text)
      await saveProduction({ step: "publishing" });
      const { data: forgeProject } = await supabase
        .from("projects")
        .select("title")
        .eq("id", job.project_id)
        .single();
      const { data: inserted, error: insertError } = await supabase
        .from("projects")
        .insert({
          user_id: job.user_id,
          title: String(forgeProject?.title ?? "ClipForge").slice(0, 120),
          status: "processing",
          clip_of: job.project_id,
          caption_style: { preset: subtitles.preset },
        })
        .select("id")
        .single();
      if (insertError || !inserted) throw new ForgeJobError("unknown");
      const outputId = z.uuid().parse(inserted.id);
      const key = `${job.user_id}/${outputId}/source.mp4`;
      const { error: uploadError } = await supabase.storage
        .from("videos")
        .upload(key, await readFile(finalPath), { contentType: "video/mp4", upsert: true });
      if (uploadError) {
        await supabase.from("projects").delete().eq("id", outputId);
        throw new ForgeJobError("storage_failed");
      }
      const shown =
        subtitles.mode === "custom" && subtitles.customText.trim()
          ? alignCustomText(subtitles.customText, layout.words)
          : layout.words;
      const words: TranscriptWord[] = shown.map((word) => ({
        text: word.text,
        start: Math.round(word.start * 1000),
        end: Math.max(Math.round(word.start * 1000) + 40, Math.round(word.end * 1000)),
        confidence: 1,
        speaker: null,
      }));
      const { data: transcript } = await supabase
        .from("transcripts")
        .insert({
          project_id: outputId,
          user_id: job.user_id,
          language: settings.language,
          language_confidence: 1,
          is_original: true,
          provider: "elevenlabs",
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
          detected_language: settings.language,
          status: "ready",
        })
        .eq("id", outputId);
      await Promise.all([
        tasks.trigger("create-video-preview", { projectId: outputId }),
        tasks.trigger("create-working-copy", { projectId: outputId }),
        transcript ? tasks.trigger("pick-key-words", { transcriptId: transcript.id }) : null,
      ]).catch((cause: unknown) => logger.warn("Follow-up not started", { cause: String(cause) }));

      await supabase
        .from("forge_projects")
        .update({ output_project_id: outputId, step: 9 })
        .eq("project_id", job.project_id);
      await saveProduction({
        status: "ready",
        step: "done",
        outputProjectId: outputId,
        finishedAt: new Date().toISOString(),
      });
      await finishJob(supabase, jobId);
      return { outputProjectId: outputId, shots: shots.length, credits: reserved };
    } catch (caught) {
      const code = caught instanceof ForgeJobError ? caught.code : "unknown";
      logger.error("forge-produce failed", { error: String(caught) });
      await saveProduction({ status: "failed", errorCode: code.slice(0, 64) });
      await failJob(supabase, jobId, code, reserved);
      return { failed: code };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  },
});
