import { describe, expect, it } from "vitest";

import { composeCards, composeRows } from "@/features/captions/compose";
import { setWordColor, styleMovesSchema, wordColorOf } from "@/features/captions/moves";
import { cardText } from "@/features/captions/remotion/composed-rows";

const words = (...texts: string[]) =>
  texts.map((text) => ({ text: text.replace("*", ""), emphasis: text.endsWith("*") }));

describe("composed rows (title card of the reference video)", () => {
  it("lays out the reference: band on top, serif context, bold punchline", () => {
    const rows = composeRows(
      words("brigaram*", "Nicolas", "&", "Whindersson", "quem", "esta", "certo?"),
      "band",
    );
    expect(rows.map((row) => row.role)).toEqual(["band", "serif", "bold"]);
    expect(rows[0]?.words).toEqual([0]);
    // every word is shown once, in the order of speech
    expect(rows.flatMap((row) => row.words)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("puts the band at the bottom when the key word closes the sentence", () => {
    const rows = composeRows(words("Le", "secret", "c'est", "la", "régularité*"), "band");
    expect(rows.at(-1)?.role).toBe("band");
    expect(rows.flatMap((row) => row.words)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps a calm caption in serif and never makes a row too long", () => {
    const rows = composeRows(
      words("Franchement", "je", "ne", "m'y", "attendais", "vraiment", "pas"),
      "line",
    );
    expect(rows.every((row) => row.role === "serif")).toBe(true);
    for (const row of rows) {
      const text = row.words
        .map((index) => ["Franchement", "je", "ne", "m'y", "attendais", "vraiment", "pas"][index])
        .join(" ");
      expect(text.length).toBeLessThanOrEqual(22);
    }
  });

  it("shows a title without trailing comma or full stop", () => {
    expect(cardText("brigaram,")).toBe("brigaram");
    expect(cardText("pas.")).toBe("pas");
    expect(cardText("certo ?")).toBe("certo ?");
    expect(cardText("...")).toBe("...");
  });
});

describe("composed cards (build up, then clear)", () => {
  const page = (index: number, texts: string[], compose: "band" | "serif" | "line") => ({
    start: index * 1000,
    speechEnd: index * 1000 + 700,
    firstWord: index * 10,
    compose,
    words: words(...texts),
  });

  it("never holds more than three rows nor reads a sentence backwards", () => {
    const pages = Array.from({ length: 40 }, (_, index) =>
      index % 3 === 0
        ? page(index, ["Fâchés*"], "band")
        : page(index, ["un", "petit", "pas"], index % 2 ? "serif" : "line"),
    );
    const cards = composeCards(pages);
    expect(cards).toHaveLength(40);
    const joined = cards.filter((card, index) => card.first !== index).length;
    // it mixes: some captions join the card on screen, others start a new one
    expect(joined).toBeGreaterThan(0);
    expect(joined).toBeLessThan(40);
    cards.forEach((card, index) => {
      const rows = pages
        .slice(card.first, card.last + 1)
        .reduce((sum, one) => sum + composeRows(one.words, one.compose).length, 0);
      expect(rows).toBeLessThanOrEqual(3);
      // only a band alone goes on top
      if (card.above) expect(pages[index]?.compose).toBe("band");
    });
    // the same every time (preview = export)
    expect(composeCards(pages)).toEqual(cards);
  });

  it("starts a new card after a long silence", () => {
    const pages = [
      page(0, ["voici"], "line"),
      { ...page(1, ["la", "suite"], "serif"), start: 5000 },
    ];
    expect(composeCards(pages)[1]?.first).toBe(1);
  });
});

describe("colour of one word", () => {
  it("is stored per word and can be taken back", () => {
    const moves = setWordColor({}, 1200, "#FF3B30");
    expect(styleMovesSchema.safeParse(moves).success).toBe(true);
    expect(wordColorOf(moves, 1200)).toBe("#FF3B30");
    expect(wordColorOf(moves, 1500)).toBeUndefined();
    const back = setWordColor(moves, 1200, undefined);
    expect(back.words).toBeUndefined();
    expect(styleMovesSchema.safeParse({ words: { "12": { color: "red" } } }).success).toBe(false);
  });
});
