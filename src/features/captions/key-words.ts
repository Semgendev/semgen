import { z } from "zod";

import type { TranscriptWord } from "@/features/transcription/types";

// Key words chosen by AI: Claude Haiku reads the transcript and marks the words that carry the
// meaning or the emotion of each sentence (a number, a name, a strong verb...). Every style uses
// them to pick the big / coloured word of a caption; the old rules only break ties. Free for the
// user: a few thousand tokens for a 10-minute video.

export const KEY_WORDS_MODEL = "claude-haiku-5-5";

// words sent per request: small enough for a fast answer, big enough to keep the context
const BATCH_WORDS = 700;

export type KeyWordBatch = { from: number; to: number };

// Cuts the transcript into batches that end at a sentence end when possible.
export function keyWordBatches(words: Pick<TranscriptWord, "text">[]): KeyWordBatch[] {
  const batches: KeyWordBatch[] = [];
  let from = 0;
  while (from < words.length) {
    let to = Math.min(words.length, from + BATCH_WORDS);
    if (to < words.length) {
      // look back up to 150 words for the end of a sentence
      for (let index = to - 1; index > to - 150; index -= 1) {
        if (/[.!?…]["»”)]?$/.test(words[index]?.text ?? "")) {
          to = index + 1;
          break;
        }
      }
    }
    batches.push({ from, to });
    from = to;
  }
  return batches;
}

export const KEY_WORDS_SYSTEM = [
  "You mark the key words of a video transcript, for animated captions where each key word is shown bigger and in colour.",
  "Each word is preceded by its number in brackets, e.g. [12]money.",
  "Pick the words a viewer must not miss: numbers, amounts, names, strong nouns, strong verbs, emotional or surprising words, the punchline of a sentence.",
  "Never pick fillers (um, euh, like), articles, pronouns, prepositions, conjunctions or auxiliary verbs.",
  "Pick about one word in every five, at least one per sentence, never two words next to each other.",
  "The transcript can be in any language: judge the meaning in that language.",
  'Answer with JSON only, no comment: {"keys":[numbers]}',
].join("\n");

export function keyWordsUserPrompt(
  words: Pick<TranscriptWord, "text">[],
  batch: KeyWordBatch,
): string {
  return words
    .slice(batch.from, batch.to)
    .map((word, offset) => `[${batch.from + offset}]${word.text}`)
    .join(" ");
}

const answerSchema = z.object({ keys: z.array(z.number().int()).max(BATCH_WORDS) });

// The indices of the key words of a batch, or null when the answer cannot be used. Numbers out of
// the batch are dropped.
export function parseKeyWords(text: string, batch: KeyWordBatch): number[] | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let json: unknown;
  try {
    json = JSON.parse(match[0]);
  } catch {
    return null;
  }
  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) return null;
  return [...new Set(parsed.data.keys)].filter((index) => index >= batch.from && index < batch.to);
}

// Every word gets its mark (true or false): a transcript where at least one word has a mark has
// been read by the AI.
export function applyKeyWords<T extends TranscriptWord>(words: T[], keys: Iterable<number>): T[] {
  const set = new Set(keys);
  return words.map((word, index) => ({ ...word, key: set.has(index) }));
}

export function hasKeyWords(words: Pick<TranscriptWord, "key">[]): boolean {
  return words.some((word) => word.key !== undefined);
}
