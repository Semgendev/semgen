// Motion design v3 demo (docs/features/motion-catalogue-v3.md): a French script laid over a stock
// talking-head clip, each phrase tagged with the techniques measured in the study. The same shapes
// (beats, scenes) are what the AI planner will produce for a real video later.

export type Placement = "left" | "center" | "right";
export type Framing = "wide" | "tight" | "tightLeft" | "tightRight";

export type Scene =
  | { kind: "counter"; label: string; value: number; suffix: string }
  | { kind: "step"; step: string; text: string; icon: string }
  | { kind: "pins"; title: string; from: string; to: string }
  | { kind: "mint"; line1: string; line2: string; objects: string[] }
  | { kind: "repeat-bw"; shrinkAt: string[] }
  | { kind: "object"; image: string; at: string };

export type Beat = {
  start: number; // seconds
  end: number;
  text: string;
  // words drawn in the serif italic (part of the text, exact spelling)
  keys?: string[];
  // words drawn in the light box (A2); goes on its own line
  highlight?: string;
  // one word drawn very big under the line (A3)
  big?: string;
  place: Placement;
  framing: Framing;
  scene?: Scene;
};

export type TimedWord = { text: string; start: number; end: number };

export const DEMO_BEATS: Beat[] = [
  { start: 0.2, end: 2.3, text: "Tu veux vendre en ligne au Bénin ?", highlight: "en ligne", place: "left", framing: "wide" },
  {
    start: 2.4, end: 5.3, text: "Voici la méthode qui m'a rapporté deux millions et demi", place: "center", framing: "tight",
    scene: { kind: "counter", label: "qui m'a rapporté", value: 2500000, suffix: "FCFA" },
  },
  { start: 5.4, end: 7.5, text: "en seulement trois mois.", highlight: "trois mois", place: "right", framing: "tightLeft" },
  {
    start: 7.6, end: 10.4, text: "Étape une : trouver un produit qui se vend déjà.", place: "center", framing: "wide",
    scene: { kind: "step", step: "Étape 1", text: "Trouver un produit gagnant", icon: "chart_increasing_3d.png" },
  },
  { start: 10.5, end: 12.9, text: "Regarde ce que les gens achètent vraiment,", keys: ["achètent"], place: "left", framing: "tight" },
  {
    start: 13.0, end: 15.6, text: "puis livre de Cotonou à Abidjan.", place: "center", framing: "wide",
    scene: { kind: "pins", title: "Cotonou → Abidjan", from: "flag-bj.svg", to: "flag-ci.svg" },
  },
  {
    start: 15.7, end: 18.2, text: "La livraison, c'est cher… c'est très cher.", place: "center", framing: "tight",
    scene: { kind: "repeat-bw", shrinkAt: ["cher…", "très"] },
  },
  {
    start: 18.3, end: 21.0, text: "Alors négocie dès le départ.", place: "center", framing: "wide",
    scene: { kind: "mint", line1: "Alors négocie", line2: "dès le départ", objects: ["dollar_banknote_3d.png", "money_bag_3d.png"] },
  },
  {
    start: 21.1, end: 25.2, text: "Et ton business peut vraiment décoller.", big: "décoller", place: "left", framing: "tightRight",
    scene: { kind: "object", image: "rocket_3d.png", at: "décoller." },
  },
];

// Word timings spread over the phrase, longer words lasting longer (a stand-in for the real
// transcription timestamps).
export function beatWords(beat: Beat): TimedWord[] {
  const words = beat.text.split(/\s+/).filter(Boolean);
  const weights = words.map((word) => 1 + word.length * 0.18);
  const total = weights.reduce((sum, w) => sum + w, 0);
  const span = (beat.end - beat.start) * 0.92;
  let at = beat.start;
  return words.map((text, index) => {
    const length = (span * (weights[index] ?? 1)) / total;
    const word = { text, start: at, end: at + length * 0.9 };
    at += length;
    return word;
  });
}

// Splits a phrase into the caption lines of A1/A2: the highlighted words get a line of their own,
// the rest wraps at about maxChars letters.
export function captionLines(text: string, highlight: string | undefined, maxChars = 20): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const marked = highlight ? highlight.split(" ") : [];
  const lines: string[][] = [];
  let current: string[] = [];
  let index = 0;
  while (index < words.length) {
    const word = words[index] ?? "";
    const isMark = marked.length > 0 && words.slice(index, index + marked.length).join(" ").replace(/[?.,!…]$/, "") === marked.join(" ");
    if (isMark) {
      if (current.length) lines.push(current);
      lines.push(words.slice(index, index + marked.length));
      current = [];
      index += marked.length;
      continue;
    }
    const length = [...current, word].join(" ").length;
    if (current.length && length > maxChars) {
      lines.push(current);
      current = [];
    }
    current.push(word);
    index += 1;
  }
  if (current.length) lines.push(current);
  return lines;
}
