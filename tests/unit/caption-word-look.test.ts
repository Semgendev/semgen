import { describe, expect, it } from "vitest";

import { FONT_CHOICES, FONT_NAMES } from "@/features/captions/font-choices";
import { FONT_FACES } from "@/features/captions/fonts-data";
import { styleMovesSchema, setWordLook, wordColorOf, wordLookOf } from "@/features/captions/moves";
import { CAPTION_PRESETS } from "@/features/captions/presets";
import { FONT_IDS } from "@/features/captions/style";
import { applyWordLook } from "@/features/captions/word-look";

describe("word look", () => {
  it("sets, merges and clears the colour, the font and the band of words", () => {
    let moves = setWordLook({}, [100, 400], { color: "#FF3B30" });
    moves = setWordLook(moves, [100], { font: "gloock", band: "#2F6BFF" });
    expect(wordLookOf(moves, 100)).toEqual({ color: "#FF3B30", font: "gloock", band: "#2F6BFF" });
    expect(wordColorOf(moves, 400)).toBe("#FF3B30");
    expect(styleMovesSchema.safeParse(moves).success).toBe(true);
    moves = setWordLook(moves, [400], { color: undefined });
    expect(moves.words?.["400"]).toBeUndefined();
    moves = setWordLook(moves, [100], { color: undefined, font: undefined, band: undefined });
    expect(moves.words).toBeUndefined();
  });

  it("refuses a font that does not exist", () => {
    const moves = setWordLook({}, [100], { font: "comic-sans" });
    expect(moves.words).toBeUndefined();
  });

  it("draws the word with its own colour, font and band", () => {
    const band = CAPTION_PRESETS.mix.rows?.band ?? {};
    const look = { ...CAPTION_PRESETS.mix.emphasis, ...band };
    const own = applyWordLook(look, { color: "#FFD43B", font: "cormorant", band: "#2F6BFF" });
    expect(own.fill).toEqual({ type: "solid", color: "#FFD43B" });
    expect(own.font).toBe("cormorant");
    expect(own.italic).toBe(true);
    expect(own.box?.color).toBe("#2F6BFF");
    expect(applyWordLook(look, undefined)).toBe(look);
  });

  it("offers only fonts that are shipped, at a weight that is shipped", () => {
    for (const choice of FONT_CHOICES) {
      const style = choice.italic ? "italic" : "normal";
      const shipped = FONT_FACES.some(
        (face) =>
          face.id === choice.id && face.style === style && Number(face.weight) === choice.weight,
      );
      expect(shipped, `${choice.id} ${choice.weight} ${style}`).toBe(true);
    }
    for (const id of FONT_IDS) expect(FONT_NAMES[id]).toBeTruthy();
  });
});
