import { describe, expect, it } from "vitest";

import {
  applyKeyWords,
  hasKeyWords,
  keyWordBatches,
  keyWordsUserPrompt,
  parseKeyWords,
} from "@/features/captions/key-words";
import { paginate, pickEmphasis } from "@/features/captions/paginate";
import type { TranscriptWord } from "@/features/transcription/types";

function words(text: string): TranscriptWord[] {
  return text.split(" ").map((word, index) => ({
    text: word,
    start: index * 300,
    end: index * 300 + 250,
    confidence: 1,
    speaker: null,
  }));
}

describe("key words chosen by AI", () => {
  it("numbers the words of a batch for the prompt", () => {
    const list = words("Je gagne mille euros");
    expect(keyWordsUserPrompt(list, { from: 1, to: 3 })).toBe("[1]gagne [2]mille");
  });

  it("cuts long transcripts at a sentence end", () => {
    const list = words(
      Array.from({ length: 1000 }, (_, i) => (i === 649 ? "fin." : "mot")).join(" "),
    );
    const batches = keyWordBatches(list);
    expect(batches[0]).toEqual({ from: 0, to: 650 });
    expect(batches.at(-1)?.to).toBe(1000);
  });

  it("reads the answer and drops numbers out of the batch", () => {
    expect(parseKeyWords('Voici : {"keys":[3, 5, 5, 99]}', { from: 0, to: 10 })).toEqual([3, 5]);
    expect(parseKeyWords("pas de json", { from: 0, to: 10 })).toBeNull();
    expect(parseKeyWords('{"keys":"3"}', { from: 0, to: 10 })).toBeNull();
  });

  it("marks every word, and a marked transcript is done", () => {
    const list = words("un deux trois");
    expect(hasKeyWords(list)).toBe(false);
    const marked = applyKeyWords(list, [1]);
    expect(marked.map((word) => word.key)).toEqual([false, true, false]);
    expect(hasKeyWords(marked)).toBe(true);
  });

  it("the AI's word wins over the longest word", () => {
    expect(pickEmphasis([{ text: "extraordinairement" }, { text: "riche", key: true }])).toBe(1);
    expect(pickEmphasis([{ text: "extraordinairement" }, { text: "riche" }])).toBe(0);
  });

  it("captions use the AI's key word", () => {
    const marked = applyKeyWords(words("aujourd'hui je deviens riche"), [3]);
    const pages = paginate(marked, {
      layout: "line",
      grouping: "phrase",
      maxWordsPerPage: 6,
      maxCharsPerLine: 30,
      keyWord: undefined,
      singleWords: false,
    });
    expect(pages[0]?.words.find((word) => word.emphasis)?.text).toBe("riche");
  });
});
