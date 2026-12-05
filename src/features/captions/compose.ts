import { seeded } from "./motion";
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
// how often each layout comes up when nothing in the caption asks for one in particular
const WEIGHTS: [ComposeKind, number][] = [
  ["band", 0.45],
  ["serif", 0.3],
  ["line", 0.25],
];

function preferred(words: ComposedWord[], seed: number): { kind: ComposeKind; forced: boolean } {
  const last = words[words.length - 1]?.text ?? "";
  if (QUESTION.test(last)) return { kind: "serif", forced: true };
  if (words.length <= 2) return { kind: "band", forced: true };
  if (!words.some((word) => word.key)) return { kind: "line", forced: false };
  let roll = seeded(seed, 17);
  for (const [kind, weight] of WEIGHTS) {
    if (roll < weight) return { kind, forced: false };
    roll -= weight;
  }
  return { kind: "line", forced: false };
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
