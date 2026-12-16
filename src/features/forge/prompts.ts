import type { CombinedAnalysis, ForgeSettings, ReferenceAnalysis, ScriptVersion } from "./schemas";
import { wordBudget } from "./pacing";

// The instructions given to Claude at each step of ClipForge. Kept in one file so the creative rules
// stay consistent from analysis to edit.

export const VISION_MODEL = "claude-opus-5-5";
export const SCRIPT_MODEL = "claude-opus-5-5";
// grading and shot description: a lighter model is enough
export const JUDGE_MODEL = "claude-sonnet-5-5";

const LANGUAGE_NAMES = { fr: "French", en: "English", de: "German" } as const;
const COUNTRY_NAMES: Record<string, string> = {
  FR: "France",
  BE: "Belgium",
  CH: "Switzerland",
  CA: "Canada",
  US: "the United States",
  GB: "the United Kingdom",
  AU: "Australia",
  DE: "Germany",
  AT: "Austria",
  BJ: "Benin",
  CI: "Côte d'Ivoire",
  SN: "Senegal",
};

// The first JSON object of an answer (Claude sometimes wraps it in a code fence)
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no_json");
  return JSON.parse(body.slice(start, end + 1));
}

// ---------------------------------------------------------------------------
// 1. One reference: frames + sound → what happens, in order
// ---------------------------------------------------------------------------

export const ANALYSIS_SYSTEM = `You are a senior video analyst for short-form content (TikTok, Reels, Shorts). You receive frames sampled from ONE video, each labelled with its timestamp, plus facts about its sound (speech transcript if any, silences, loudness curve).

Your job is to understand the video as a SEQUENCE of events, not as unrelated pictures:
- what is on screen (people, objects, places), what changes between frames, the actions and gestures;
- the progression: initial state → preparation → transformation / development → final result (when the video has such an arc);
- camera work (static, handheld, close-up, top shot, time-lapse, jump cuts), lighting and composition changes;
- emotional beats, surprises, satisfying moments (a reveal, a clean surface, a perfect fit), moments a viewer would rewatch;
- how the video keeps attention (open loop, before/after tease, countdown, escalating stakes, sound cues).

Rules:
- Describe ONLY what the frames and the sound support. Never invent an event. When you infer something between two frames, say "probably".
- Timestamps are seconds from the start of the video; use the frame labels to place every scene and moment.
- A video without speech is analysed fully from its pictures and sounds.
- Write every field in English, concise and concrete.

Answer with ONE JSON object, no other text:
{
 "summary": string,                      // 2-4 sentences: what the video is and its arc
 "hasSpeech": boolean,
 "speechLanguage": string|null,          // ISO code if speech
 "transcriptExcerpt": string,            // the key spoken lines, max 600 chars ("" if none)
 "stages": [{"name": string, "start": number, "end": number, "details": [string]}],
 "scenes": [{"start": number, "end": number, "description": string, "actions": [string], "camera": string, "emotion": string}],
 "keyMoments": [{"at": number, "label": string, "why": string}],
 "satisfyingMoments": [{"at": number, "label": string, "why": string}],
 "hookOpportunities": [{"at": number, "label": string, "why": string}],
 "retentionMechanisms": [string],
 "storytellingAngles": [string],
 "audio": {"music": string, "energy": string, "notableSounds": [string]}
}`;

export function analysisUserPrompt(input: {
  title: string | null;
  durationS: number;
  transcript: string;
  silences: string;
  energy: string;
}): string {
  return [
    `Video: ${input.title ? `"${input.title}"` : "(no title)"}, ${input.durationS.toFixed(1)} s long.`,
    `Speech transcript: ${input.transcript ? input.transcript.slice(0, 6000) : "(none detected)"}`,
    `Silences: ${input.silences || "(none)"}`,
    `Loudness over time: ${input.energy}`,
    "The frames above are in chronological order, each preceded by its timestamp. Analyse the video now.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 2. All references together
// ---------------------------------------------------------------------------

export const SYNTHESIS_SYSTEM = `You are a short-form content strategist. You receive the analyses of 1 to 4 reference videos chosen by a creator as inspiration. Find what makes them work, so an ORIGINAL video can use the same mechanisms without copying them.

Answer with ONE JSON object, in English:
{
 "overview": string,                         // what these references have in common, 3-5 sentences
 "commonPatterns": [string],                 // structure, pacing, visual devices shared by them
 "strongestOpenings": [string],              // the best first-seconds techniques seen, with the reference number
 "retentionOpportunities": [string],         // where attention is held or could be held better
 "angles": [{"title": string, "pitch": string}],  // 3-5 original storytelling angles for a new video
 "musicMood": string                         // the musical atmosphere that fits (no song titles)
}`;

export function synthesisUserPrompt(analyses: readonly { index: number; title: string | null; analysis: ReferenceAnalysis }[]): string {
  return analyses
    .map(({ index, title, analysis }) => `### Reference ${index + 1}${title ? ` — ${title}` : ""}\n${JSON.stringify(analysis)}`)
    .join("\n\n");
}

// ---------------------------------------------------------------------------
// 3. The script
// ---------------------------------------------------------------------------

export const SCRIPT_SYSTEM = `You are an elite short-form video scriptwriter: part storyteller, part direct-response copywriter, part editor. You write voice-over scripts that people watch to the end, in the target language, sounding like a native speaker of the target country (idioms, rhythm, references), never like a translation.

Method:
1. HOOK (first 1-3 seconds): a reason to stay — unexpected revelation, dramatic before/after contrast, a sharp question, an unusual situation, a mystery resolved later, or an immediate promise. It must be TRUE to the footage that will be shown: never promise what the video does not deliver.
2. CURIOSITY GAP: open a question the viewer needs answered.
3. PROGRESSION: every beat adds new information or a new visual development. No filler, no repetition, no generic intro ("In this video…", "Hey guys").
4. RETENTION BRIDGES: natural transitions that pull to the next beat ("but that was not the worst part", "and then…") — varied, never cliché in a row.
5. VISUAL SYNC: each beat says what is on screen while it is spoken; describe it in "visual".
6. PAYOFF: deliver the satisfaction, reveal or transformation that was promised.
7. ENDING: short. A last line that lands, or invites a replay / a meaningful comment. No long outro, no "like and subscribe".

Originality: the references show mechanisms. Reuse the MECHANISMS, never their sentences, jokes or specific wording. New angle, new words.
Truth: never invent visual events that the analysis does not support. You may add context, commentary, emotion and facts that are general knowledge.
Length: respect the word budget strictly; it was computed for a natural speaking pace. Short sentences. Written for the ear: easy to say aloud, no symbols, numbers written as spoken, no emojis, no stage directions inside "text".

Answer with ONE JSON object:
{
 "title": string,                         // internal working title, in the target language
 "hookAlternatives": [string, string, string],  // 3 other possible first lines, each a different technique
 "beats": [{"id": "b1", "purpose": "hook"|"curiosity"|"progression"|"bridge"|"payoff"|"ending", "text": string, "visual": string}]
}
"text" is exactly what the narrator says, in the target language. "visual" (in the notes language given in the request) is what should be on screen during that beat.`;

export function scriptUserPrompt(input: {
  settings: ForgeSettings;
  analysis: CombinedAnalysis | null;
  references: readonly { title: string | null; analysis: ReferenceAnalysis }[];
  speed: number;
  footage: readonly string[];
  // language of the "visual" notes: the creator's interface language
  notesIn: string;
}): string {
  const { settings } = input;
  const budget = wordBudget(settings.durationS, settings.language, input.speed);
  const lines = [
    `Target language: ${LANGUAGE_NAMES[settings.language]} — audience in ${COUNTRY_NAMES[settings.country] ?? settings.country}.`,
    `Duration: ${settings.durationS} seconds. Word budget for the whole script: ${budget.target} words (allowed ${budget.min}-${budget.max}).`,
    `Niche: ${settings.niche || "(derive it from the references)"}. Storytelling style: ${settings.style}. Tone: ${settings.tone}.`,
    `Number of beats: about ${Math.max(4, Math.round(settings.durationS / 6))}.`,
  ];
  if (settings.instructions) lines.push(`Creator's instructions (follow them): ${settings.instructions}`);
  if (input.footage.length > 0) {
    lines.push(`Footage that will actually be used (describe visuals from it): ${input.footage.join(" | ")}`);
  }
  if (input.analysis) lines.push(`Synthesis of the references:\n${JSON.stringify(input.analysis)}`);
  input.references.forEach((reference, index) => {
    lines.push(`Reference ${index + 1}${reference.title ? ` (${reference.title})` : ""}:\n${JSON.stringify(reference.analysis)}`);
  });
  lines.push(`Notes language (for every "visual"): ${input.notesIn}.`);
  lines.push("Write the script now.");
  return lines.join("\n\n");
}

export const REWRITE_MODES = [
  "regenerate",
  "hook",
  "shorter",
  "longer",
  "emotional",
  "suspense",
  "conversational",
  "pacing",
  "tone",
  "beat",
  "improve",
] as const;
export type RewriteMode = (typeof REWRITE_MODES)[number];

const REWRITE_ORDERS: Record<RewriteMode, string> = {
  regenerate: "Write a completely new version with a different angle and a different hook.",
  hook: "Rewrite ONLY the hook beat (and the beat right after it if needed for flow) with a stronger, different technique. Keep the other beats word for word.",
  shorter: "Make it about 20% shorter: cut the weakest lines first, keep the hook, the payoff and every visual sync.",
  longer: "Make it about 20% longer by adding real substance (a detail, a stake, a bridge), never filler.",
  emotional: "Make it more emotional: raise the stakes and the feelings, keep it honest and grounded in the footage.",
  suspense: "Make it more suspenseful: tighter curiosity gaps, delayed reveal, stronger bridges.",
  conversational: "Make it more conversational: talk to one viewer, simple spoken words, contractions, natural rhythm.",
  pacing: "Fix the pacing: vary sentence length, faster in the middle, a beat of air before the payoff.",
  tone: "Rewrite it in the tone given in the creator's note.",
  beat: "Rewrite ONLY the beat whose id is given in the creator's note, following the note. Keep every other beat word for word.",
  improve: "Improve the weakest criteria of the evaluation, keep what already scores well.",
};

export function rewriteUserPrompt(input: {
  base: ScriptVersion;
  mode: RewriteMode;
  note: string;
  settings: ForgeSettings;
  speed: number;
  // language of the "visual" notes: the creator's interface language
  notesIn: string;
}): string {
  const budget = wordBudget(input.settings.durationS, input.settings.language, input.speed);
  const parts = [
    `Task: ${REWRITE_ORDERS[input.mode]}`,
    input.note ? `Creator's note: ${input.note.slice(0, 1200)}` : "",
    `Word budget: ${budget.target} words (${budget.min}-${budget.max})${input.mode === "shorter" || input.mode === "longer" ? " — adjusted as asked above" : ""}.`,
    `Language: ${LANGUAGE_NAMES[input.settings.language]}, audience in ${COUNTRY_NAMES[input.settings.country] ?? input.settings.country}. Tone: ${input.settings.tone}.`,
    `Current script:\n${JSON.stringify({ title: input.base.title, beats: input.base.beats })}`,
  ];
  if (input.base.evaluation) parts.push(`Its evaluation:\n${JSON.stringify(input.base.evaluation)}`);
  parts.push(`Notes language (for every "visual"): ${input.notesIn}.`);
  parts.push("Answer with the full script in the same JSON shape (keep beat ids of unchanged beats).");
  return parts.filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------------------
// 4. Grading the script (honest, explained, no virality promise)
// ---------------------------------------------------------------------------

export const EVALUATION_SYSTEM = `You are a demanding short-form script editor. Grade the voice-over script on each criterion from 0 to 10 and explain each score in one or two concrete sentences that quote the script. Be honest: 9-10 only for genuinely excellent work. Never predict views, virality or revenue.

Criteria: hook, curiosity, coherence, visual_relevance (matches the footage/analysis), emotion (emotional progression), retention (bridges and open loops), pacing, ending, natural_language (sounds native and spoken), duration (fits the target length).

Answer with ONE JSON object, explanations in the language given:
{"scores": [{"criterion": string, "score": number, "explanation": string}], "strengths": [string], "improvements": [string]}`;

export function evaluationUserPrompt(input: {
  version: Pick<ScriptVersion, "beats" | "wordCount" | "estimatedS">;
  settings: ForgeSettings;
  analysisOverview: string;
  explainIn: string;
}): string {
  return [
    `Explanations language: ${input.explainIn}.`,
    `Target: ${input.settings.durationS} s, ${LANGUAGE_NAMES[input.settings.language]}, audience ${COUNTRY_NAMES[input.settings.country] ?? input.settings.country}, tone ${input.settings.tone}, style ${input.settings.style}.`,
    `Script length: ${input.version.wordCount} words ≈ ${input.version.estimatedS} s spoken.`,
    `What the footage shows: ${input.analysisOverview.slice(0, 3000) || "(no analysis)"}`,
    `Script:\n${JSON.stringify(input.version.beats)}`,
  ].join("\n\n");
}

// ---------------------------------------------------------------------------
// 5. Production footage and the edit
// ---------------------------------------------------------------------------

export const SHOTS_SYSTEM = `You describe raw footage for a video editor. You receive frames of ONE clip with timestamps. Split the clip into usable shots (continuous moments) and describe each in one concrete sentence (subject, action, framing). Rate each shot's visual quality and usefulness 0-10 (sharpness, stability, interest). Answer with ONE JSON object: {"summary": string, "shots": [{"start": number, "end": number, "description": string, "quality": number}]}`;

export const EDIT_SYSTEM = `You are a senior short-form video editor. You receive the approved voice-over, split into beats with their exact times on the final timeline, and a catalogue of usable shots from the creator's own footage (clip id, start/end inside the clip, description, quality).

Build the edit decision list: consecutive shots that cover the whole timeline from 0 to the total duration, in order.
Editing rules:
- Each shot shows what the narration is saying at that moment (visual sync). The payoff/reveal beat gets the most striking shot.
- Cut on meaning: a new beat usually means a new shot. Typical shot length 1.2-3.5 s; faster in tense parts, longer on satisfying moments.
- "in"/"out" are times INSIDE the clip; the source span divided by "duration" is the playback speed (0.5 = slow motion, 2 = speed ramp). Use speed with intent: speed up repetitive work, slow down the satisfying result.
- zoom: "none" | "in" (slow push, focus) | "out" (reveal) | "punch" (sudden emphasis on a key word). Use punches rarely.
- transition: "cut" (default) | "fade" (time passing, soft moments) | "flash" (a big reveal). Never fade twice in a row.
- sfx on a shot's start, only when it serves the story: "whoosh" (fast move/transition), "pop"/"click" (a detail appears), "hit"/"boom" (impact, reveal), "riser" (build-up before a reveal), "swell" (emotional payoff), "ding" (result achieved), "tick" (time). At most one effect every 3 seconds, null otherwise.
- Do not reuse the exact same moment twice unless the footage is too short; then prefer different parts of the clips.
- "reason": a few words on why this shot here.

Answer with ONE JSON object: {"shots": [{"assetId": string, "in": number, "out": number, "duration": number, "zoom": string, "transition": string, "sfx": string|null, "reason": string}]}`;

export function editUserPrompt(input: {
  beats: readonly { beatId: string; start: number; end: number; text: string; visual: string }[];
  totalS: number;
  catalogue: readonly { assetId: string; durationS: number; summary: string; shots: readonly { start: number; end: number; description: string; quality: number }[] }[];
}): string {
  return [
    `Total duration: ${input.totalS.toFixed(2)} s.`,
    `Beats on the timeline:\n${input.beats.map((beat) => `${beat.start.toFixed(2)}-${beat.end.toFixed(2)} s [${beat.beatId}] "${beat.text}" (wanted visual: ${beat.visual || "-"})`).join("\n")}`,
    `Footage catalogue:\n${JSON.stringify(input.catalogue)}`,
  ].join("\n\n");
}

export const MUSIC_QUERY_SYSTEM = `You pick music and sound searches for a short video. Given the video's mood and story, answer with ONE JSON object: {"music": [string, string, string], "sfx": [string, string, string, string]} — each a 1-3 word English search query for a royalty-free sound library (moods/genres/instruments for music, concrete sounds for effects). No song or artist names.`;
