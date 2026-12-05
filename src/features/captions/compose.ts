import { seeded } from "./seeded";
import type { CaptionStyle, ComposeKind } from "./style";

// "Composed" styles: every caption gets its own layout, chosen from what is said, so the screen never
// repeats the same template. Decided once for all captions (no AI call, free and instant), the same in
// the preview and the export:
// - line: one plain line, the key word in the accent colour (a calm moment);
// - band: the key word alone on a black band, the rest in an italic serif around it (a strong word);
// - serif: the sentence in a large italic serif, the key word in the accent colour (a question, an
//   aside).
// The key words themselves are picked by the AI (key-words.ts): a caption holding one is a strong
// moment, one without is a calm one.

type ComposedWord = { text: string; key?: boolean };

const QUESTION = /[?？¿]$/;
// how often each layout comes up for a caption holding a key word picked by the AI
const WEIGHTS: [ComposeKind, number][] = [
  ["band", 0.6],
  ["serif", 0.25],
  ["line", 0.15],
];

function preferred(words: ComposedWord[], seed: number): { kind: ComposeKind; forced: boolean } {
  const last = words[words.length - 1]?.text ?? "";
  const hasKey = words.some((word) => word.key);
  // two words or less: the band if one of them is a key word, else one punchline row
  if (words.length <= 2) return { kind: hasKey ? "band" : "serif", forced: true };
  // no key word: a question gets its punchline row, anything else stays calm
  if (!hasKey) return { kind: QUESTION.test(last) ? "serif" : "line", forced: false };
  let roll = seeded(seed, 17);
  for (const [kind, weight] of WEIGHTS) {
    if (roll < weight) return { kind, forced: false };
    roll -= weight;
  }
  return { kind: "band", forced: false };
}

// One layout per caption, never the same twice in a row unless the words ask for it (two questions
// in a row both stay in serif).
export function composeKinds(pages: { firstWord: number; words: ComposedWord[] }[]): ComposeKind[] {
  const kinds: ComposeKind[] = [];
  pages.forEach((page, index) => {
    const { kind, forced } = preferred(page.words, page.firstWord + 1);
    const previous = kinds[index - 1];
    if (forced || kind !== previous) {
      kinds.push(kind);
      return;
    }
    const others = WEIGHTS.map(([one]) => one).filter((one) => one !== previous);
    kinds.push(others[Math.floor(seeded(page.firstWord + 1, 23) * others.length)] ?? "line");
  });
  return kinds;
}

// The style of one caption of a composed style: its layout's changes laid over the style.
export function composedStyle(style: CaptionStyle, kind: ComposeKind | undefined): CaptionStyle {
  const over = kind ? style.compose?.[kind] : undefined;
  if (!over) return style;
  return {
    ...style,
    layout: over.layout ?? style.layout,
    maxCharsPerLine: over.maxCharsPerLine ?? style.maxCharsPerLine,
    lineGapEm: over.lineGapEm ?? style.lineGapEm,
    base: { ...style.base, ...over.base },
    emphasis: { ...style.emphasis, ...over.emphasis },
    animation: over.emphasisIn
      ? { ...style.animation, emphasis: over.emphasisIn }
      : style.animation,
  };
}

// Rows of a composed caption, as in a newsroom title card: each row of the same caption has its own
// treatment, so one caption mixes them (Ashanti's reference: "brigaram" on a black band, "Nicolas &
// Whindersson" in an italic serif, "quem esta certo?" in a tight red bold).
// - band: the key word, white bold on a dark band;
// - serif: the context, in an italic serif;
// - bold: the punchline (the end of the sentence, a question), tight bold in the accent colour.
// Rows keep the order of speech, so the band sits on top when the key word opens the sentence, at
// the bottom when it closes it: the reading always makes sense.
export const ROW_ROLES = ["band", "serif", "bold"] as const;
export type RowRole = (typeof ROW_ROLES)[number];
export type ComposedRow = { role: RowRole; words: number[] };

type RowWord = { text: string; emphasis: boolean };

// past this many letters a row is cut in two (a context row and a punchline row)
const SPLIT_CHARS = 14;
// a single row never goes past this many letters: it is cut, keeping its treatment
const MAX_ROW_CHARS = 22;

function charsOf(words: RowWord[], indices: number[]): number {
  return indices.reduce((sum, index) => sum + (words[index]?.text.length ?? 0) + 1, -1);
}

// Where to cut a run of words in two rows: on the best break (punctuation, linking word), aiming a
// bit before the middle (the context row is the short one, as in the reference).
function cutPoint(words: RowWord[], indices: number[]): number {
  let best = 1;
  let bestScore = -Infinity;
  const total = charsOf(words, indices);
  for (let cut = 1; cut < indices.length; cut += 1) {
    const before = charsOf(words, indices.slice(0, cut));
    const last = words[indices[cut - 1] ?? 0]?.text ?? "";
    const balance = -Math.abs(before / Math.max(1, total) - 0.45) * 10;
    const score = balance + (/[,;:.!?…]$/.test(last) ? 6 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = cut;
    }
  }
  return best;
}

// A row too long for the screen is cut, each part keeping the role.
function capRow(words: RowWord[], row: ComposedRow): ComposedRow[] {
  if (row.words.length < 2 || charsOf(words, row.words) <= MAX_ROW_CHARS) return [row];
  const cut = cutPoint(words, row.words);
  return [
    ...capRow(words, { role: row.role, words: row.words.slice(0, cut) }),
    ...capRow(words, { role: row.role, words: row.words.slice(cut) }),
  ];
}

// A run of words without the key word: a context row and a punchline row when it is long enough,
// else one row (the punchline when it closes the caption, the context otherwise).
function runRows(words: RowWord[], indices: number[], closes: boolean): ComposedRow[] {
  if (indices.length === 0) return [];
  if (indices.length >= 3 && charsOf(words, indices) > SPLIT_CHARS) {
    const cut = cutPoint(words, indices);
    return [
      { role: "serif", words: indices.slice(0, cut) },
      { role: "bold", words: indices.slice(cut) },
    ];
  }
  return [{ role: closes ? "bold" : "serif", words: indices }];
}

export function composeRows(words: RowWord[], kind: ComposeKind | undefined): ComposedRow[] {
  const all = words.map((_, index) => index);
  if (all.length === 0) return [];
  const key = words.findIndex((word) => word.emphasis);
  let rows: ComposedRow[];
  if (kind === "line") {
    // a calm moment: one quiet row of serif
    rows = [{ role: "serif", words: all }];
  } else if (kind === "band" && key >= 0) {
    const before = all.slice(0, key);
    const after = all.slice(key + 1);
    rows = [
      ...runRows(words, before, false),
      { role: "band", words: [key] },
      ...runRows(words, after, true),
    ];
  } else {
    // "serif" (a question, an aside): the context in serif, the punchline in bold
    rows = runRows(words, all, true);
  }
  return rows.flatMap((row) => capRow(words, row));
}

// Cards that build up over several captions, so the composed style never repeats one template:
// a caption can stay on screen while the next one adds its rows under it (the sentence goes on) or
// above it (a key word lands on top as a headline), then the card is cleared and the next one
// starts afresh (often the band alone). Decided from the text and its timing, the same everywhere.
export type CardPlace = {
  // indices (in the captions) of the first and last caption of the card
  first: number;
  last: number;
  // this caption's rows go above the rows already there
  above: boolean;
};

type CardPage = {
  start: number;
  speechEnd: number;
  firstWord: number;
  compose?: ComposeKind;
  words: RowWord[];
};

// a card never holds more rows than this, nor more captions
const MAX_CARD_ROWS = 3;
const MAX_CARD_PAGES = 3;
// the next caption joins the card only if it follows closely (same breath)
const JOIN_GAP_MS = 900;
const SENTENCE_END = /[.!?…。！？]$/;

export function composeCards(pages: CardPage[]): CardPlace[] {
  const places: CardPlace[] = [];
  let first = 0;
  let rows = 0;
  pages.forEach((page, index) => {
    const own = composeRows(page.words, page.compose).length;
    const previous = pages[index - 1];
    const lastText = previous?.words[previous.words.length - 1]?.text ?? "";
    const canJoin =
      previous !== undefined &&
      index - first < MAX_CARD_PAGES &&
      rows + own <= MAX_CARD_ROWS &&
      page.start - previous.speechEnd <= JOIN_GAP_MS &&
      // a finished sentence clears the card, unless the next caption is a headline word
      (!SENTENCE_END.test(lastText) || page.compose === "band");
    // joins about two times out of three when it can: the eye never knows what comes next
    const joins = canJoin && seeded(page.firstWord + 1, 31) < 0.65;
    if (!joins) {
      first = index;
      rows = 0;
    }
    rows += own;
    // a band lands on top of what is there (a headline); other rows follow the reading, below
    // (only a band alone: a sentence put above would be read backwards)
    const headline = own === 1 && composeRows(page.words, page.compose)[0]?.role === "band";
    const above = joins && headline && seeded(page.firstWord + 1, 37) < 0.7;
    places.push({ first, last: index, above });
  });
  // every caption of a card knows its last one
  for (let index = places.length - 1; index >= 0; index -= 1) {
    const place = places[index];
    const next = places[index + 1];
    if (place && next && next.first === place.first) place.last = next.last;
  }
  return places;
}
