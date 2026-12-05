import { FILLER } from "../captions/paginate";
import type { TranscriptWord } from "../transcription/types";
import type { TimeRange } from "./timeline";

// Finds what the auto-edit proposes to remove, from the words and their timing alone (no extra
// audio analysis: instant and free). Each proposal is one cut the user can turn off.

export const AUTO_CUT_KINDS = ["silence", "filler", "stutter", "retake"] as const;
export type AutoCutKind = (typeof AUTO_CUT_KINDS)[number];

export type ProposedCut = TimeRange & { kind: AutoCutKind; confidence: number };

// How tight the edit is: the shortest pause that is removed, and the air kept around the speech so
// that it still breathes naturally.
export const PACES = ["gentle", "normal", "dynamic"] as const;
export type Pace = (typeof PACES)[number];
export const PACE_SETTINGS: Record<Pace, { minGapMs: number; keepMs: number }> = {
  gentle: { minGapMs: 900, keepMs: 250 },
  normal: { minGapMs: 500, keepMs: 150 },
  dynamic: { minGapMs: 280, keepMs: 90 },
};

// The stronger reason wins when several removed words share one cut.
const KIND_RANK: Record<AutoCutKind, number> = { silence: 0, filler: 1, stutter: 2, retake: 3 };
const CONFIDENCE: Record<Exclude<AutoCutKind, "silence">, number> = {
  filler: 0.9,
  stutter: 0.85,
  retake: 0.75,
};
const SILENCE_CONFIDENCE = 0.95;

// Words said twice on purpose ("très très", "no no", "bye bye"): never a stutter.
const DOUBLED_ON_PURPOSE = new Set(
  "très tres non oui si pas vite bien encore plus trop ok no yes very so bye really go come beaucoup muito sí".split(
    " ",
  ),
);
// A restated sentence is only looked for this many words back.
const RETAKE_LOOKBACK = 12;
// Two words more than this apart are not one stutter.
const STUTTER_MAX_GAP_MS = 1000;

type WordTiming = Pick<TranscriptWord, "text" | "start" | "end">;

function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, "");
}

// Words to remove, with the reason. Retakes first: a whole first attempt is removed at once.
export function removableWords(words: WordTiming[]): Map<number, Exclude<AutoCutKind, "silence">> {
  const removed = new Map<number, Exclude<AutoCutKind, "silence">>();
  const norm = words.map((w) => normalized(w.text));
  const spoken = (i: number) => norm[i] !== "" && !FILLER.test(words[i]!.text.trim());

  // Retakes: a run of words said again right after ("je vais vous je vais vous montrer"): the first
  // attempt goes, the last complete one stays. Hesitations inside the first attempt go with it.
  for (let i = 0; i < words.length; i += 1) {
    if (!spoken(i)) continue;
    let matched = 0;
    for (let j = i + 2; j <= Math.min(words.length - 2, i + RETAKE_LOOKBACK); j += 1) {
      // the first attempt: the spoken words from i to j (excluded)
      const first: number[] = [];
      for (let k = i; k < j; k += 1) if (spoken(k)) first.push(k);
      if (first.length < 2) continue;
      // ...said again in full from j
      const second: number[] = [];
      for (let k = j; k < words.length && second.length < first.length; k += 1) {
        if (spoken(k)) second.push(k);
      }
      if (second.length < first.length) break;
      if (second[0] !== j) continue;
      if (first.every((index, m) => norm[index] === norm[second[m]!])) {
        matched = j;
        break;
      }
    }
    if (matched > 0) {
      for (let k = i; k < matched; k += 1) removed.set(k, "retake");
      i = matched - 1;
    }
  }

  for (let i = 0; i < words.length; i += 1) {
    if (removed.has(i)) continue;
    const text = words[i]!.text.trim();
    if (FILLER.test(text)) {
      removed.set(i, "filler");
      continue;
    }
    const next = words[i + 1];
    if (!next || !norm[i]) continue;
    const close = next.start - words[i]!.end <= STUTTER_MAX_GAP_MS;
    // the same word twice in a row ("le le", "the the")
    const repeated = norm[i] === norm[i + 1] && !DOUBLED_ON_PURPOSE.has(norm[i]!);
    // a cut-off start of the next word ("pro- problème")
    const broken = /-$/.test(text) && (norm[i + 1] ?? "").startsWith(norm[i]!);
    if (close && (repeated || broken)) removed.set(i, "stutter");
  }
  return removed;
}

// The cuts proposed for a whole video: long pauses, and the removed words with the pause around
// them (one cut each, so that each one can be turned off).
export function proposeCuts(words: WordTiming[], durationMs: number, pace: Pace): ProposedCut[] {
  if (words.length === 0 || durationMs <= 0) return [];
  const { minGapMs, keepMs } = PACE_SETTINGS[pace];
  const removed = removableWords(words);
  const kept: number[] = [];
  for (let i = 0; i < words.length; i += 1) if (!removed.has(i)) kept.push(i);

  const cuts: ProposedCut[] = [];
  // the gaps between two kept words (and before the first / after the last one)
  for (let g = 0; g <= kept.length; g += 1) {
    const before = g > 0 ? words[kept[g - 1]!]! : null;
    const after = g < kept.length ? words[kept[g]!]! : null;
    const gapStart = before ? before.end : 0;
    const gapEnd = after ? after.start : durationMs;
    const fromIndex = g > 0 ? kept[g - 1]! + 1 : 0;
    const toIndex = g < kept.length ? kept[g]! : words.length;
    const inside: number[] = [];
    for (let i = fromIndex; i < toIndex; i += 1) inside.push(i);

    if (inside.length === 0) {
      if (gapEnd - gapStart <= minGapMs) continue;
      // the very start and end keep a little less air
      const start = before ? gapStart + keepMs : 0;
      const end = after ? gapEnd - keepMs : durationMs;
      if (end - start > 0) {
        cuts.push({ start, end, kind: "silence", confidence: SILENCE_CONFIDENCE });
      }
      continue;
    }

    let kind: AutoCutKind = "filler";
    let confidence = 1;
    for (const index of inside) {
      const reason = removed.get(index)!;
      if (KIND_RANK[reason] > KIND_RANK[kind]) kind = reason;
      confidence = Math.min(confidence, CONFIDENCE[reason]);
    }
    const firstRemoved = words[inside[0]!]!;
    const lastRemoved = words[inside.at(-1)!]!;
    const start = before ? Math.min(gapStart + keepMs, firstRemoved.start) : 0;
    const end = after ? Math.max(gapEnd - keepMs, lastRemoved.end) : durationMs;
    if (end - start > 0) cuts.push({ start, end, kind, confidence });
  }
  return cuts;
}

// Time removed by the cuts that are on.
export function savedMs(cuts: (TimeRange & { on?: boolean })[]): number {
  return cuts.filter((c) => c.on !== false).reduce((total, c) => total + (c.end - c.start), 0);
}
