import { describe, expect, it } from "vitest";

import {
  isUncut,
  keptSegments,
  mergeRanges,
  outputDuration,
  remapWords,
  toOutput,
  toSource,
} from "@/features/edit/timeline";

describe("mergeRanges", () => {
  it("sorts, clamps and merges overlapping or touching cuts", () => {
    expect(
      mergeRanges(
        [
          { start: 500, end: 800 },
          { start: -100, end: 100 },
          { start: 700, end: 1000 },
          { start: 1000, end: 1200 },
          { start: 1900, end: 2500 },
          { start: 300, end: 300 },
        ],
        2000,
      ),
    ).toEqual([
      { start: 0, end: 100 },
      { start: 500, end: 1200 },
      { start: 1900, end: 2000 },
    ]);
  });
});

describe("keptSegments", () => {
  it("keeps the whole video when nothing is cut", () => {
    const segments = keptSegments([], 5000);
    expect(segments).toEqual([{ srcStart: 0, srcEnd: 5000, outStart: 0 }]);
    expect(isUncut(segments, 5000)).toBe(true);
  });

  it("plays the parts between the cuts one after the other", () => {
    const segments = keptSegments(
      [
        { start: 1000, end: 2000 },
        { start: 3000, end: 3500 },
      ],
      5000,
    );
    expect(segments).toEqual([
      { srcStart: 0, srcEnd: 1000, outStart: 0 },
      { srcStart: 2000, srcEnd: 3000, outStart: 1000 },
      { srcStart: 3500, srcEnd: 5000, outStart: 2000 },
    ]);
    expect(outputDuration(segments)).toBe(3500);
    expect(isUncut(segments, 5000)).toBe(false);
  });

  it("drops a kept piece too short to be seen", () => {
    const segments = keptSegments(
      [
        { start: 1000, end: 2000 },
        { start: 2050, end: 3000 },
      ],
      4000,
    );
    expect(segments.map((s) => [s.srcStart, s.srcEnd])).toEqual([
      [0, 1000],
      [3000, 4000],
    ]);
  });

  it("never returns an empty video", () => {
    expect(keptSegments([{ start: 0, end: 5000 }], 5000)).toEqual([
      { srcStart: 0, srcEnd: 5000, outStart: 0 },
    ]);
  });
});

describe("toOutput / toSource", () => {
  const segments = keptSegments([{ start: 1000, end: 2000 }], 4000);

  it("maps kept moments both ways", () => {
    expect(toOutput(segments, 500)).toBe(500);
    expect(toOutput(segments, 2500)).toBe(1500);
    expect(toSource(segments, 1500)).toBe(2500);
    expect(toSource(segments, 999)).toBe(999);
  });

  it("sends a cut moment to what comes next", () => {
    expect(toOutput(segments, 1500)).toBe(1000);
    expect(toSource(segments, 1000)).toBe(2000);
  });

  it("clamps past the end", () => {
    expect(toOutput(keptSegments([{ start: 3000, end: 4000 }], 4000), 3500)).toBe(3000);
    expect(toSource(segments, 99999)).toBe(4000);
  });
});

describe("remapWords", () => {
  const segments = keptSegments([{ start: 1000, end: 2000 }], 4000);
  const word = (text: string, start: number, end: number) => ({ text, start, end });

  it("removes the words that were cut and moves the others", () => {
    const words = [
      word("a", 100, 400),
      word("euh", 1100, 1400),
      word("b", 2100, 2400),
      // mostly kept: clamped to its segment
      word("c", 800, 1100),
    ];
    expect(remapWords(words, segments)).toEqual([
      word("a", 100, 400),
      word("b", 1100, 1400),
      word("c", 800, 1000),
    ]);
  });
});
