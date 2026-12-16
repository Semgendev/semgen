import type { Beat, ForgeLanguage, Narration, NarrationWord } from "./schemas";

// How many words a narrator says per second, for short-form videos (a lively but clear pace).
// German words are longer, French has more short words: measured on ElevenLabs multilingual v2 at
// speed 1.0 with the voices of the account (≈ 2.6 / 2.8 / 2.2 words a second).
export const WORDS_PER_SECOND: Record<ForgeLanguage, number> = { en: 2.6, fr: 2.8, de: 2.2 };

// the pauses between beats (see Narration.gapMs) are part of the duration
const BREATH_S = 0.22;

export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

// The word budget of a script: what fits in the duration at the language's pace, with the voice's
// speed setting, minus the breaths between beats.
export function wordBudget(
  durationS: number,
  language: ForgeLanguage,
  speed = 1,
  beats = Math.max(3, Math.round(durationS / 7)),
): { target: number; min: number; max: number } {
  const speaking = Math.max(3, durationS - beats * BREATH_S);
  const target = Math.round(speaking * WORDS_PER_SECOND[language] * speed);
  return { target, min: Math.round(target * 0.9), max: Math.round(target * 1.06) };
}

export function estimateSeconds(beats: readonly Pick<Beat, "text">[], language: ForgeLanguage, speed = 1): number {
  const words = beats.reduce((sum, beat) => sum + countWords(beat.text), 0);
  const seconds = words / (WORDS_PER_SECOND[language] * speed) + beats.length * BREATH_S;
  return Math.round(seconds * 10) / 10;
}

// a short stable fingerprint of a sentence (FNV-1a), to know which narration parts are stale
export function textHash(text: string): string {
  let hash = 0x811c9dc5;
  const normalized = text.trim().replace(/\s+/g, " ");
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${normalized.length}-${hash.toString(36)}`;
}

// The beats whose narration must be (re)generated: new, changed, or read by another voice.
export function staleBeats(beats: readonly Beat[], narration: Narration | null, voiceId: string): string[] {
  if (!narration || narration.voiceId !== voiceId) return beats.map((beat) => beat.id);
  return beats
    .filter((beat) => {
      const section = narration.sections.find((one) => one.beatId === beat.id);
      return !section || section.textHash !== textHash(beat.text);
    })
    .map((beat) => beat.id);
}

// Where each section starts on the final timeline, and all words with their absolute times.
export function layoutNarration(narration: Pick<Narration, "sections" | "gapMs">): {
  offsetsMs: number[];
  totalMs: number;
  words: NarrationWord[];
  beatSpans: { beatId: string; start: number; end: number }[];
} {
  const offsetsMs: number[] = [];
  const words: NarrationWord[] = [];
  const beatSpans: { beatId: string; start: number; end: number }[] = [];
  let cursor = 0;
  for (const section of narration.sections) {
    offsetsMs.push(cursor);
    const base = cursor / 1000;
    for (const word of section.words) {
      words.push({ text: word.text, start: base + word.start, end: base + word.end });
    }
    beatSpans.push({ beatId: section.beatId, start: base, end: base + section.durationMs / 1000 });
    cursor += section.durationMs + narration.gapMs;
  }
  const totalMs = Math.max(0, cursor - (narration.sections.length > 0 ? narration.gapMs : 0));
  return { offsetsMs, totalMs, words, beatSpans };
}
