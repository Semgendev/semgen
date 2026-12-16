import { z } from "zod";

import { PRESET_IDS } from "@/features/captions/presets";

// ClipForge Studio: the shapes stored in public.forge_projects / forge_references / forge_assets
// (supabase/migrations/20261216120000_forge.sql). Every value read from the database or from Claude
// goes through these schemas.

export const FORGE_LANGUAGES = ["fr", "en", "de"] as const;
export type ForgeLanguage = (typeof FORGE_LANGUAGES)[number];

export const FORGE_COUNTRIES = ["FR", "BE", "CH", "CA", "US", "GB", "AU", "DE", "AT", "BJ", "CI", "SN"] as const;

export const NARRATIVE_STYLES = [
  "transformation",
  "storytime",
  "mystery",
  "educational",
  "documentary",
  "motivational",
  "comedy",
  "asmr_calm",
] as const;

export const TONES = ["energetic", "calm", "suspenseful", "emotional", "conversational", "authoritative", "playful"] as const;

export const FORMATS = ["9:16", "16:9", "1:1", "4:5"] as const;

export const DURATIONS_S = [15, 20, 30, 45, 60, 90, 120] as const;

export const forgeSettingsSchema = z.object({
  durationS: z.number().int().min(10).max(180).default(45),
  language: z.enum(FORGE_LANGUAGES).default("fr"),
  country: z.enum(FORGE_COUNTRIES).default("FR"),
  niche: z.string().trim().max(120).default(""),
  style: z.enum(NARRATIVE_STYLES).default("transformation"),
  tone: z.enum(TONES).default("energetic"),
  format: z.enum(FORMATS).default("9:16"),
  instructions: z.string().trim().max(2000).default(""),
});
export type ForgeSettings = z.infer<typeof forgeSettingsSchema>;

export function resolveSettings(raw: unknown): ForgeSettings {
  const parsed = forgeSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : forgeSettingsSchema.parse({});
}

// ---------------------------------------------------------------------------
// Analysis of one reference (written by the forge-analyze task)
// ---------------------------------------------------------------------------

const seconds = z.number().min(0).max(36_000);

export const sceneSchema = z.object({
  start: seconds,
  end: seconds,
  description: z.string().max(600),
  actions: z.array(z.string().max(120)).max(12).default([]),
  camera: z.string().max(160).default(""),
  emotion: z.string().max(120).default(""),
});

export const momentSchema = z.object({
  at: seconds,
  label: z.string().max(240),
  why: z.string().max(400).default(""),
});

export const stageSchema = z.object({
  name: z.string().max(80),
  start: seconds,
  end: seconds,
  details: z.array(z.string().max(200)).max(10).default([]),
});

export const referenceAnalysisSchema = z.object({
  summary: z.string().max(1500),
  hasSpeech: z.boolean().default(false),
  speechLanguage: z.string().max(10).nullable().default(null),
  transcriptExcerpt: z.string().max(4000).default(""),
  stages: z.array(stageSchema).max(10).default([]),
  scenes: z.array(sceneSchema).max(40).default([]),
  keyMoments: z.array(momentSchema).max(20).default([]),
  satisfyingMoments: z.array(momentSchema).max(12).default([]),
  hookOpportunities: z.array(momentSchema).max(8).default([]),
  retentionMechanisms: z.array(z.string().max(300)).max(10).default([]),
  storytellingAngles: z.array(z.string().max(300)).max(8).default([]),
  audio: z
    .object({
      music: z.string().max(300).default(""),
      energy: z.string().max(300).default(""),
      notableSounds: z.array(z.string().max(120)).max(10).default([]),
    })
    .default({ music: "", energy: "", notableSounds: [] }),
});
export type ReferenceAnalysis = z.infer<typeof referenceAnalysisSchema>;

// what all the references have in common (forge_projects.analysis)
export const combinedAnalysisSchema = z.object({
  overview: z.string().max(2000),
  commonPatterns: z.array(z.string().max(300)).max(10).default([]),
  strongestOpenings: z.array(z.string().max(300)).max(6).default([]),
  retentionOpportunities: z.array(z.string().max(300)).max(10).default([]),
  angles: z
    .array(z.object({ title: z.string().max(120), pitch: z.string().max(500) }))
    .max(6)
    .default([]),
  musicMood: z.string().max(300).default(""),
  analyzedAt: z.string().max(40).optional(),
});
export type CombinedAnalysis = z.infer<typeof combinedAnalysisSchema>;

export const referenceMetadataSchema = z.object({
  durationS: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  fps: z.number().optional(),
  author: z.string().max(200).optional(),
  frames: z.array(z.object({ at: z.number(), key: z.string() })).max(40).optional(),
});

// ---------------------------------------------------------------------------
// Script
// ---------------------------------------------------------------------------

export const BEAT_PURPOSES = ["hook", "curiosity", "progression", "bridge", "payoff", "ending"] as const;

export const beatSchema = z.object({
  id: z.string().min(1).max(40),
  purpose: z.enum(BEAT_PURPOSES).catch("progression"),
  text: z.string().trim().min(1).max(1200),
  visual: z.string().max(400).default(""),
});
export type Beat = z.infer<typeof beatSchema>;

export const CRITERIA = [
  "hook",
  "curiosity",
  "coherence",
  "visual_relevance",
  "emotion",
  "retention",
  "pacing",
  "ending",
  "natural_language",
  "duration",
] as const;
export type Criterion = (typeof CRITERIA)[number];

export const evaluationSchema = z.object({
  scores: z
    .array(
      z.object({
        criterion: z.enum(CRITERIA),
        score: z.number().min(0).max(10),
        explanation: z.string().max(500),
      }),
    )
    .max(CRITERIA.length),
  strengths: z.array(z.string().max(300)).max(6).default([]),
  improvements: z.array(z.string().max(300)).max(6).default([]),
});
export type Evaluation = z.infer<typeof evaluationSchema>;

export const scriptVersionSchema = z.object({
  id: z.string().min(1).max(40),
  createdAt: z.string().max(40),
  // what produced it: first draft, a rewrite instruction, or the user's own text
  origin: z.string().max(60),
  title: z.string().max(160).default(""),
  hookAlternatives: z.array(z.string().max(400)).max(5).default([]),
  beats: z.array(beatSchema).min(1).max(40),
  wordCount: z.number().int().min(0),
  estimatedS: z.number().min(0),
  evaluation: evaluationSchema.nullable().default(null),
});
export type ScriptVersion = z.infer<typeof scriptVersionSchema>;

export function resolveScripts(raw: unknown): ScriptVersion[] {
  const parsed = z.array(z.unknown()).safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.flatMap((item) => {
    const one = scriptVersionSchema.safeParse(item);
    return one.success ? [one.data] : [];
  });
}

export const approvedScriptSchema = z.object({
  versionId: z.string().max(40),
  approvedAt: z.string().max(40),
  beats: z.array(beatSchema).min(1).max(40),
});
export type ApprovedScript = z.infer<typeof approvedScriptSchema>;

// ---------------------------------------------------------------------------
// Subtitles, voice, narration, audio
// ---------------------------------------------------------------------------

export const subtitlesSchema = z.object({
  mode: z.enum(["auto", "custom"]).default("auto"),
  customText: z.string().max(8000).default(""),
  preset: z.enum(PRESET_IDS).default("cinema"),
  maxLines: z.union([z.literal(1), z.literal(2)]).default(2),
});
export type ForgeSubtitles = z.infer<typeof subtitlesSchema>;

export const voiceSettingsSchema = z.object({
  voiceId: z.string().max(64).nullable().default(null),
  voiceName: z.string().max(120).default(""),
  // a voice of the public library, added to the account when it is first used
  sharedOwnerId: z.string().max(80).nullable().default(null),
  stability: z.number().min(0).max(1).default(0.45),
  similarity: z.number().min(0).max(1).default(0.8),
  style: z.number().min(0).max(1).default(0.25),
  speed: z.number().min(0.7).max(1.2).default(1),
  speakerBoost: z.boolean().default(true),
});
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

export const narrationWordSchema = z.object({
  text: z.string().max(200),
  start: z.number().min(0),
  end: z.number().min(0),
});
export type NarrationWord = z.infer<typeof narrationWordSchema>;

export const narrationSchema = z.object({
  scriptVersionId: z.string().max(40),
  voiceId: z.string().max(64),
  // a hash of what was read: a changed sentence makes only its own part stale
  sections: z
    .array(
      z.object({
        beatId: z.string().max(40),
        textHash: z.string().max(80),
        key: z.string().max(400),
        durationMs: z.number().int().min(0),
        words: z.array(narrationWordSchema).max(2000),
      }),
    )
    .max(40),
  // seconds of silence between sections
  gapMs: z.number().int().min(0).max(2000).default(220),
  totalMs: z.number().int().min(0),
});
export type Narration = z.infer<typeof narrationSchema>;

export const audioChoiceSchema = z.object({
  musicAssetId: z.uuid().nullable().default(null),
  musicVolume: z.number().min(0).max(1).default(0.16),
  voiceVolume: z.number().min(0).max(1.5).default(1),
  sfx: z.boolean().default(true),
  sfxVolume: z.number().min(0).max(1).default(0.5),
  ducking: z.boolean().default(true),
});
export type AudioChoice = z.infer<typeof audioChoiceSchema>;

// ---------------------------------------------------------------------------
// Production
// ---------------------------------------------------------------------------

export const ZOOMS = ["none", "in", "out", "punch"] as const;
export const TRANSITIONS = ["cut", "fade", "flash"] as const;
export const SFX_FAMILIES = ["whoosh", "pop", "hit", "riser", "swell", "click", "ding", "boom", "tick"] as const;

export const shotSchema = z.object({
  assetId: z.string().min(1).max(40),
  in: z.number().min(0),
  out: z.number().min(0),
  // seconds of the final video this shot fills
  duration: z.number().min(0.3).max(60),
  zoom: z.enum(ZOOMS).catch("none"),
  transition: z.enum(TRANSITIONS).catch("cut"),
  sfx: z.enum(SFX_FAMILIES).nullable().catch(null).default(null),
  reason: z.string().max(300).default(""),
});
export type Shot = z.infer<typeof shotSchema>;

export const assetShotSchema = z.object({
  start: z.number().min(0),
  end: z.number().min(0),
  description: z.string().max(400),
  quality: z.number().min(0).max(10).default(5),
});
export const assetAnalysisSchema = z.object({
  summary: z.string().max(800),
  shots: z.array(assetShotSchema).max(30),
});
export type AssetAnalysis = z.infer<typeof assetAnalysisSchema>;

export const productionSchema = z.object({
  status: z.enum(["idle", "running", "ready", "failed"]).default("idle"),
  step: z.string().max(40).default(""),
  shots: z.array(shotSchema).max(200).default([]),
  outputProjectId: z.uuid().nullable().default(null),
  errorCode: z.string().max(64).nullable().default(null),
  finishedAt: z.string().max(40).nullable().default(null),
});
export type Production = z.infer<typeof productionSchema>;

export const RIGHTS = ["owned", "licensed", "ai_generated", "reference_only", "uncertain"] as const;
export type Rights = (typeof RIGHTS)[number];
