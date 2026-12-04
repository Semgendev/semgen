import { describe, expect, it } from "vitest";

import {
  buildTranslatedTranscript,
  parseTranslation,
  segmentBatches,
  splitWords,
  spreadWords,
  translationCost,
} from "@/features/translation/logic";
import type { TranscriptSegment } from "@/features/transcription/types";

const segment = (start: number, end: number, text: string): TranscriptSegment => ({
  start,
  end,
  text,
  speaker: "A",
  word_start: 0,
  word_end: 0,
});

describe("translationCost", () => {
  it("bills one credit per started minute and per language", () => {
    expect(translationCost(30, 1)).toBe(1);
    expect(translationCost(61, 1)).toBe(2);
    expect(translationCost(61, 3)).toBe(6);
  });
});

describe("segmentBatches", () => {
  it("keeps every segment once, in order, under the size limit", () => {
    const segments = Array.from({ length: 10 }, (_, i) =>
      segment(i * 1000, i * 1000 + 900, "x".repeat(30)),
    );
    const batches = segmentBatches(segments, 100);
    expect(batches.flat().map((item) => item.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(
      batches.every((batch) => batch.reduce((n, item) => n + item.text.length, 0) <= 100),
    ).toBe(true);
  });
});

describe("parseTranslation", () => {
  const expected = [
    { id: 0, text: "Hello" },
    { id: 1, text: "World" },
  ];

  it("reads a valid answer, even wrapped in text", () => {
    const result = parseTranslation(
      'Sure: {"items":[{"id":0,"text":"Bonjour"},{"id":1,"text":"Monde"}]}',
      expected,
    );
    expect(result?.get(0)).toBe("Bonjour");
    expect(result?.get(1)).toBe("Monde");
  });

  it("refuses missing, duplicated, unknown or empty items", () => {
    expect(parseTranslation('{"items":[{"id":0,"text":"Bonjour"}]}', expected)).toBeNull();
    expect(
      parseTranslation('{"items":[{"id":0,"text":"a"},{"id":0,"text":"b"}]}', expected),
    ).toBeNull();
    expect(
      parseTranslation('{"items":[{"id":0,"text":"a"},{"id":5,"text":"b"}]}', expected),
    ).toBeNull();
    expect(
      parseTranslation('{"items":[{"id":0,"text":"a"},{"id":1,"text":"  "}]}', expected),
    ).toBeNull();
    expect(parseTranslation("not json", expected)).toBeNull();
  });
});

describe("splitWords", () => {
  it("splits on spaces, and per character for scripts without spaces", () => {
    expect(splitWords("Et depuis  tout ce temps", "fr")).toEqual([
      "Et",
      "depuis",
      "tout",
      "ce",
      "temps",
    ]);
    expect(splitWords("你好世界", "zh")).toEqual(["你", "好", "世", "界"]);
  });
});

describe("spreadWords", () => {
  it("fills the exact time slot, in order, proportionally to length", () => {
    const words = spreadWords(["a", "bbb"], 1000, 2000, "A");
    expect(words[0]?.start).toBe(1000);
    expect(words[1]?.end).toBe(2000);
    expect(words[0]?.end).toBe(words[1]?.start);
    expect(words[0]?.end).toBe(1250);
  });

  it("never gives a word zero length", () => {
    const words = spreadWords(["a", "b", "c"], 100, 101, null);
    expect(words.every((word) => word.end > word.start)).toBe(true);
  });
});

describe("buildTranslatedTranscript", () => {
  it("keeps every segment's start and end and indexes the new words", () => {
    const segments = [segment(0, 1000, "Hello world"), segment(1500, 3000, "How are you")];
    const result = buildTranslatedTranscript(
      segments,
      new Map([
        [0, "Bonjour le monde"],
        [1, "Comment ça va"],
      ]),
      "fr",
    );
    expect(result.segments.map((s) => [s.start, s.end])).toEqual([
      [0, 1000],
      [1500, 3000],
    ]);
    expect(result.segments[1]?.word_start).toBe(3);
    expect(result.segments[1]?.word_end).toBe(5);
    expect(result.words).toHaveLength(6);
    expect(result.text).toBe("Bonjour le monde Comment ça va");
  });
});
