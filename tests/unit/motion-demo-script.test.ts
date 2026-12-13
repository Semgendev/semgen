import { describe, expect, it } from "vitest";

import { beatWords, captionLines, DEMO_BEATS } from "../../src/features/motion/demo-script";

describe("motion demo script", () => {
  it("puts the highlighted words on a line of their own", () => {
    expect(captionLines("Tu veux vendre en ligne au Bénin ?", "en ligne", 19)).toEqual([
      ["Tu", "veux", "vendre"],
      ["en", "ligne"],
      ["au", "Bénin", "?"],
    ]);
  });

  it("matches a highlight that ends the phrase with punctuation", () => {
    expect(captionLines("en seulement trois mois.", "trois mois", 19)).toEqual([["en", "seulement"], ["trois", "mois."]]);
  });

  it("wraps long phrases near the line length", () => {
    const lines = captionLines("Regarde ce que les gens achètent vraiment,", undefined, 19);
    for (const line of lines) expect(line.join(" ").length).toBeLessThanOrEqual(19 + 10);
    expect(lines.flat().join(" ")).toBe("Regarde ce que les gens achètent vraiment,");
  });

  it("spreads the words inside their phrase, in order", () => {
    for (const beat of DEMO_BEATS) {
      const words = beatWords(beat);
      expect(words.map((w) => w.text).join(" ")).toBe(beat.text);
      expect(words[0]?.start).toBe(beat.start);
      for (let i = 1; i < words.length; i++) expect(words[i]!.start).toBeGreaterThan(words[i - 1]!.start);
      expect(words.at(-1)!.end).toBeLessThanOrEqual(beat.end);
    }
  });
});
