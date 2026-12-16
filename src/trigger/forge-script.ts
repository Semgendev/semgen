import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import { countWords, estimateSeconds, wordBudget } from "@/features/forge/pacing";
import {
  EVALUATION_SYSTEM,
  evaluationUserPrompt,
  JUDGE_MODEL,
  REWRITE_MODES,
  rewriteUserPrompt,
  SCRIPT_MODEL,
  SCRIPT_SYSTEM,
  scriptUserPrompt,
} from "@/features/forge/prompts";
import {
  assetAnalysisSchema,
  BEAT_PURPOSES,
  combinedAnalysisSchema,
  evaluationSchema,
  referenceAnalysisSchema,
  resolveScripts,
  resolveSettings,
  voiceSettingsSchema,
  type Beat,
  type Evaluation,
  type ForgeSettings,
  type ScriptVersion,
} from "@/features/forge/schemas";
import {
  claimJob,
  completeJson,
  failJob,
  finishJob,
  ForgeJobError,
  jobUpdater,
  newId,
  failDeadJob,
} from "@/features/forge/server/job";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ jobId: z.uuid() });

export const scriptOptionsSchema = z.object({
  mode: z.enum(["draft", "custom", "grade", ...REWRITE_MODES]),
  baseVersionId: z.string().max(40).optional(),
  note: z.string().max(1500).default(""),
  customText: z.string().max(8000).default(""),
  explainIn: z.enum(["French", "English"]).default("French"),
});

const draftSchema = z.object({
  title: z.string().max(160).default(""),
  hookAlternatives: z.array(z.string().max(400)).max(5).default([]),
  beats: z
    .array(
      z.object({
        id: z.string().max(40).optional(),
        purpose: z.enum(BEAT_PURPOSES).catch("progression"),
        text: z.string().trim().min(1).max(1200),
        visual: z.string().max(400).default(""),
      }),
    )
    .min(1)
    .max(40),
});

const MAX_VERSIONS = 20;

function withIds(beats: z.infer<typeof draftSchema>["beats"]): Beat[] {
  const seen = new Set<string>();
  return beats.map((beat, index) => {
    let id = beat.id && /^[\w-]{1,40}$/.test(beat.id) ? beat.id : `b${index + 1}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);
    return { id, purpose: beat.purpose, text: beat.text, visual: beat.visual };
  });
}

// The user's own text, split into beats on paragraphs then sentences (workflow "my own script")
function beatsFromText(text: string): Beat[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const pieces =
    paragraphs.length >= 3
      ? paragraphs
      : (text.replace(/\s+/g, " ").match(/[^.!?…]+[.!?…]+["»”]?|[^.!?…]+$/g) ?? []);
  const beats = pieces
    .map((piece) => piece.trim())
    .filter(Boolean)
    .slice(0, 40);
  return beats.map((piece, index) => ({
    id: `b${index + 1}`,
    purpose: index === 0 ? "hook" : index === beats.length - 1 ? "ending" : "progression",
    text: piece.slice(0, 1200),
    visual: "",
  }));
}

function mean(evaluation: Evaluation | null): number {
  if (!evaluation || evaluation.scores.length === 0) return 0;
  return evaluation.scores.reduce((sum, one) => sum + one.score, 0) / evaluation.scores.length;
}

// ClipForge step 4: writes, rewrites or grades the script. Free (capped per day in Postgres).
export const forgeScript = task({
  id: "forge-script",
  machine: "micro",
  maxDuration: 60 * 15,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => failDeadJob(payload),
  run: async (payload: unknown) => {
    const { jobId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();
    const job = await claimJob(supabase, jobId);
    if (!job) return { skipped: "not_queued" };
    const update = jobUpdater(supabase, jobId);
    try {
      const options = scriptOptionsSchema.parse(job.options);
      const { data: forge } = await supabase
        .from("forge_projects")
        .select("settings, analysis, scripts, voice")
        .eq("project_id", job.project_id)
        .single();
      if (!forge) throw new ForgeJobError("project_not_found");
      const settings: ForgeSettings = resolveSettings(forge.settings);
      const voice = voiceSettingsSchema.parse(forge.voice ?? {});
      const versions = resolveScripts(forge.scripts);
      const combined = combinedAnalysisSchema.safeParse(forge.analysis);
      const { data: referenceRows } = await supabase
        .from("forge_references")
        .select("title, analysis")
        .eq("project_id", job.project_id)
        .eq("status", "done")
        .order("position");
      const references = (referenceRows ?? []).flatMap((row) => {
        const parsed = referenceAnalysisSchema.safeParse(row.analysis);
        return parsed.success
          ? [{ title: (row.title as string | null) ?? null, analysis: parsed.data }]
          : [];
      });
      const { data: assetRows } = await supabase
        .from("forge_assets")
        .select("analysis")
        .eq("project_id", job.project_id)
        .eq("kind", "video");
      const footage = (assetRows ?? []).flatMap((row) => {
        const parsed = assetAnalysisSchema.safeParse(row.analysis);
        return parsed.success ? [parsed.data.summary] : [];
      });
      await update({ progress: 10 });

      const budget = wordBudget(settings.durationS, settings.language, voice.speed);
      const base = options.baseVersionId
        ? versions.find((version) => version.id === options.baseVersionId)
        : versions[0];

      const write = async (user: string) => {
        const draft = await completeJson(
          {
            system: SCRIPT_SYSTEM,
            user,
            maxTokens: 12000,
            model: SCRIPT_MODEL,
            effort: "high",
            timeoutMs: 300_000,
          },
          draftSchema,
        );
        let beats = withIds(draft.beats);
        // a script far from its budget gets one correction pass (never sped up to fit)
        const words = beats.reduce((sum, beat) => sum + countWords(beat.text), 0);
        if (words < budget.min * 0.92 || words > budget.max * 1.08) {
          const fixed = await completeJson(
            {
              system: SCRIPT_SYSTEM,
              user: `${user}\n\nYour draft has ${words} words but the budget is ${budget.target} (${budget.min}-${budget.max}). Rewrite it to fit the budget, same JSON shape, keep its best lines:\n${JSON.stringify({ title: draft.title, beats })}`,
              maxTokens: 12000,
              model: SCRIPT_MODEL,
              effort: "medium",
              timeoutMs: 300_000,
            },
            draftSchema,
          ).catch(() => null);
          if (fixed) beats = withIds(fixed.beats);
        }
        return { title: draft.title, hookAlternatives: draft.hookAlternatives, beats };
      };

      const grade = async (beats: Beat[]): Promise<Evaluation | null> => {
        const wordCount = beats.reduce((sum, beat) => sum + countWords(beat.text), 0);
        try {
          return await completeJson(
            {
              system: EVALUATION_SYSTEM,
              user: evaluationUserPrompt({
                version: {
                  beats,
                  wordCount,
                  estimatedS: estimateSeconds(beats, settings.language, voice.speed),
                },
                settings,
                analysisOverview: combined.success
                  ? combined.data.overview
                  : references.map((ref) => ref.analysis.summary).join(" "),
                explainIn: options.explainIn,
              }),
              maxTokens: 4000,
              model: JUDGE_MODEL,
              effort: "medium",
            },
            evaluationSchema,
          );
        } catch (caught) {
          logger.warn("Script grading failed", { error: String(caught) });
          return null;
        }
      };

      // grading only (after the user edited the script by hand): the version's own grade is updated
      if (options.mode === "grade") {
        if (!base) throw new ForgeJobError("no_script");
        const graded = await grade(base.beats);
        if (!graded) throw new ForgeJobError("ai_unavailable");
        await supabase
          .from("forge_projects")
          .update({
            scripts: versions.map((version) =>
              version.id === base.id ? { ...version, evaluation: graded } : version,
            ),
          })
          .eq("project_id", job.project_id);
        await finishJob(supabase, jobId);
        return { graded: base.id };
      }

      let title = base?.title ?? "";
      let hookAlternatives: string[] = [];
      let beats: Beat[];
      if (options.mode === "custom") {
        beats = beatsFromText(options.customText);
        if (beats.length === 0) throw new ForgeJobError("empty_text");
      } else if (options.mode === "draft" || !base) {
        if (references.length === 0 && !settings.instructions && !settings.niche) {
          throw new ForgeJobError("no_material");
        }
        const draft = await write(
          scriptUserPrompt({
            settings,
            analysis: combined.success ? combined.data : null,
            references,
            speed: voice.speed,
            footage,
            notesIn: options.explainIn,
          }),
        );
        ({ title, hookAlternatives, beats } = draft);
      } else {
        const mode = options.mode;
        const draft = await write(
          rewriteUserPrompt({ base, mode, note: options.note, settings, speed: voice.speed, notesIn: options.explainIn }),
        );
        ({ title, hookAlternatives, beats } = draft);
      }
      await update({ progress: 60 });

      let evaluation = await grade(beats);
      // a weak first draft is improved once, the better of the two is kept
      if (options.mode === "draft" && evaluation && mean(evaluation) < 7) {
        const improvedDraft = await write(
          rewriteUserPrompt({
            base: {
              id: "tmp",
              createdAt: "",
              origin: "draft",
              title,
              hookAlternatives,
              beats,
              wordCount: 0,
              estimatedS: 0,
              evaluation,
            },
            mode: "improve",
            note: "",
            settings,
            speed: voice.speed,
            notesIn: options.explainIn,
          }),
        ).catch(() => null);
        if (improvedDraft) {
          const improvedEvaluation = await grade(improvedDraft.beats);
          if (mean(improvedEvaluation) > mean(evaluation)) {
            ({ beats } = improvedDraft);
            hookAlternatives =
              improvedDraft.hookAlternatives.length > 0
                ? improvedDraft.hookAlternatives
                : hookAlternatives;
            evaluation = improvedEvaluation;
          }
        }
      }
      await update({ progress: 92 });

      const version: ScriptVersion = {
        id: newId("v"),
        createdAt: new Date().toISOString(),
        origin: options.mode,
        title: title.slice(0, 160),
        hookAlternatives: hookAlternatives.slice(0, 5),
        beats,
        wordCount: beats.reduce((sum, beat) => sum + countWords(beat.text), 0),
        estimatedS: estimateSeconds(beats, settings.language, voice.speed),
        evaluation,
      };
      await supabase
        .from("forge_projects")
        .update({ scripts: [version, ...versions].slice(0, MAX_VERSIONS) })
        .eq("project_id", job.project_id);
      await finishJob(supabase, jobId);
      return { versionId: version.id, words: version.wordCount };
    } catch (caught) {
      const code = caught instanceof ForgeJobError ? caught.code : "unknown";
      logger.error("forge-script failed", { error: String(caught) });
      await failJob(supabase, jobId, code, 0);
      return { failed: code };
    }
  },
});
