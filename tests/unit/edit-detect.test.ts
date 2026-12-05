import { describe, expect, it } from "vitest";

import { proposeCuts, removableWords, savedMs } from "@/features/edit/detect";

// words laid out one after the other: [text, start, end]
const say = (...items: [string, number, number][]) =>
  items.map(([text, start, end]) => ({ text, start, end }));

describe("removableWords", () => {
  it("finds hesitations", () => {
    const words = say(["Bon", 0, 200], ["euh", 300, 500], ["voilà.", 600, 900]);
    expect([...removableWords(words)]).toEqual([[1, "filler"]]);
  });

  it("finds a word said twice by mistake, not one doubled on purpose", () => {
    const words = say(
      ["le", 0, 100],
      ["le", 150, 250],
      ["chat", 300, 500],
      ["très", 600, 700],
      ["très", 750, 850],
      ["beau", 900, 1100],
    );
    expect([...removableWords(words)]).toEqual([[0, "stutter"]]);
  });

  it("finds a cut-off word started again", () => {
    const words = say(["pro-", 0, 200], ["problème", 300, 800]);
    expect([...removableWords(words)]).toEqual([[0, "stutter"]]);
  });

  it("removes a first attempt said again, hesitations included", () => {
    const words = say(
      ["Je", 0, 100],
      ["vais", 100, 200],
      ["vous", 200, 300],
      ["euh", 400, 600],
      ["je", 800, 900],
      ["vais", 900, 1000],
      ["vous", 1000, 1100],
      ["montrer.", 1100, 1500],
    );
    const removed = removableWords(words);
    expect([...removed.keys()]).toEqual([0, 1, 2, 3]);
    expect(removed.get(0)).toBe("retake");
  });

  it("keeps a sentence that is not said again", () => {
    const words = say(["Je", 0, 100], ["vais", 100, 200], ["bien.", 200, 400]);
    expect(removableWords(words).size).toBe(0);
  });
});

describe("proposeCuts", () => {
  it("proposes nothing for a video without speech", () => {
    expect(proposeCuts([], 10_000, "normal")).toEqual([]);
  });

  it("cuts long pauses, the start and the end, and keeps some air", () => {
    const words = say(["Salut", 1000, 1400], ["toi.", 1450, 1800], ["Ça", 3000, 3200], ["va?", 3200, 3600]);
    const cuts = proposeCuts(words, 6000, "normal");
    expect(cuts).toEqual([
      { start: 0, end: 850, kind: "silence", confidence: 0.95 },
      { start: 1950, end: 2850, kind: "silence", confidence: 0.95 },
      { start: 3750, end: 6000, kind: "silence", confidence: 0.95 },
    ]);
    expect(savedMs(cuts)).toBe(850 + 900 + 2250);
  });

  it("leaves short pauses alone, more of them on a gentle pace", () => {
    const words = say(["a", 0, 300], ["b", 1000, 1300]);
    expect(proposeCuts(words, 1300, "normal")).toHaveLength(1);
    expect(proposeCuts(words, 1300, "gentle")).toHaveLength(0);
  });

  it("cuts a hesitation together with the pause around it", () => {
    const words = say(["Bon", 0, 300], ["euh", 400, 700], ["voilà", 800, 1100]);
    expect(proposeCuts(words, 1100, "normal")).toEqual([
      { start: 400, end: 700, kind: "filler", confidence: 0.9 },
    ]);
  });

  it("labels a cut with its strongest reason", () => {
    const words = say(
      ["on", 0, 100],
      ["va", 100, 200],
      ["euh", 300, 500],
      ["on", 700, 800],
      ["va", 800, 900],
      ["partir", 900, 1300],
    );
    const [cut] = proposeCuts(words, 1300, "dynamic");
    expect(cut).toMatchObject({ start: 0, kind: "retake", confidence: 0.75 });
    expect(cut!.end).toBeGreaterThanOrEqual(500);
    expect(cut!.end).toBeLessThanOrEqual(700);
  });

  it("does not count cuts that are off", () => {
    expect(
      savedMs([
        { start: 0, end: 100, on: false },
        { start: 200, end: 500 },
      ]),
    ).toBe(300);
  });
});
