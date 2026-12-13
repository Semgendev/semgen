import { describe, expect, it } from "vitest";

import { paginate } from "@/features/captions/paginate";
import { CAPTION_PRESETS, DEFAULT_PRESET } from "@/features/captions/presets";

const word = (text: string, start: number, end: number) => ({
  text,
  start,
  end,
  confidence: null,
  speaker: null,
});

describe("paginate with a word whose end runs long", () => {
  it("never leaves a caption out (each one is on screen for a while, in order)", () => {
    const style = CAPTION_PRESETS[DEFAULT_PRESET];
    // "bonjour." ends 6 s after it started (a pause counted in the word): the next captions must
    // still show at their own time
    const words = [
      word("Bonjour.", 0, 6000),
      word("Ça", 600, 800),
      word("va.", 800, 1000),
      word("Oui", 1400, 1600),
      word("merci.", 1600, 1900),
      word("Et", 2600, 2700),
      word("toi ?", 2700, 3000),
    ];
    const pages = paginate(words, style);
    const shown = pages.flatMap((page) => page.words.map((one) => one.text));
    expect(shown).toEqual(words.map((one) => one.text));
    for (const [index, page] of pages.entries()) {
      expect(page.end - page.start).toBeGreaterThanOrEqual(150);
      const next = pages[index + 1];
      if (next) expect(next.start).toBeGreaterThanOrEqual(page.start);
      // a caption is on screen when its first word is said
      expect(page.start).toBeLessThanOrEqual(page.words[0]!.start);
    }
  });
});

describe("a word timed with no length", () => {
  it("fills at once instead of breaking the frame", async () => {
    const { fillProgress } = await import("@/features/captions/motion");
    const page = { words: [{ text: "y", start: 5060, end: 5060 }] } as unknown as Parameters<
      typeof fillProgress
    >[0];
    expect(fillProgress(page, 0, 4000)).toBe(0);
    expect(fillProgress(page, 0, 5100)).toBe(1);
  });
});
