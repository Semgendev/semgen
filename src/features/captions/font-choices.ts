import type { FontId, TextLook } from "./style";

// The fonts offered when a word or a caption is given its own font (double tap on the video), each
// with the weight and slant that look best (and are shipped: scripts/host-caption-fonts.mjs).
export type FontGroup = "serif" | "sans" | "display" | "script" | "mono";
export type FontChoice = {
  id: FontId;
  weight: TextLook["weight"];
  italic: boolean;
  group: FontGroup;
};

export const FONT_GROUPS: readonly FontGroup[] = ["serif", "sans", "display", "script", "mono"];

export const FONT_CHOICES: readonly FontChoice[] = [
  // serif: editorial, luxury, magazine
  { id: "instrument", weight: 400, italic: true, group: "serif" },
  { id: "cormorant", weight: 500, italic: true, group: "serif" },
  { id: "playfair", weight: 900, italic: true, group: "serif" },
  { id: "bodoni", weight: 700, italic: false, group: "serif" },
  { id: "gloock", weight: 400, italic: false, group: "serif" },
  { id: "caslon", weight: 400, italic: false, group: "serif" },
  { id: "dm-serif", weight: 400, italic: false, group: "serif" },
  { id: "fraunces", weight: 600, italic: true, group: "serif" },
  { id: "young-serif", weight: 400, italic: false, group: "serif" },
  { id: "newsreader", weight: 500, italic: false, group: "serif" },
  { id: "italiana", weight: 400, italic: false, group: "serif" },
  { id: "gilda", weight: 400, italic: false, group: "serif" },
  // sans: clean, modern, newsroom
  { id: "arimo", weight: 700, italic: false, group: "sans" },
  { id: "inter-tight", weight: 800, italic: false, group: "sans" },
  { id: "geist", weight: 700, italic: false, group: "sans" },
  { id: "instrument-sans", weight: 700, italic: false, group: "sans" },
  { id: "space-grotesk", weight: 700, italic: false, group: "sans" },
  { id: "montserrat", weight: 800, italic: false, group: "sans" },
  { id: "poppins", weight: 700, italic: false, group: "sans" },
  { id: "manrope", weight: 700, italic: false, group: "sans" },
  { id: "sora", weight: 700, italic: false, group: "sans" },
  { id: "outfit", weight: 700, italic: false, group: "sans" },
  { id: "figtree", weight: 900, italic: false, group: "sans" },
  // display: loud, condensed, wide
  { id: "anton", weight: 400, italic: false, group: "display" },
  { id: "bebas", weight: 400, italic: false, group: "display" },
  { id: "oswald", weight: 700, italic: false, group: "display" },
  { id: "big-shoulders", weight: 900, italic: false, group: "display" },
  { id: "archivo-black", weight: 400, italic: false, group: "display" },
  { id: "unbounded", weight: 800, italic: false, group: "display" },
  { id: "dela-gothic", weight: 400, italic: false, group: "display" },
  { id: "syne", weight: 800, italic: false, group: "display" },
  { id: "bricolage", weight: 800, italic: false, group: "display" },
  { id: "anybody", weight: 800, italic: false, group: "display" },
  { id: "syncopate", weight: 700, italic: false, group: "display" },
  { id: "michroma", weight: 400, italic: false, group: "display" },
  { id: "shrikhand", weight: 400, italic: false, group: "display" },
  // script: handwritten, signature
  { id: "permanent-marker", weight: 400, italic: false, group: "script" },
  { id: "caveat", weight: 700, italic: false, group: "script" },
  { id: "great-vibes", weight: 400, italic: false, group: "script" },
  { id: "pinyon", weight: 400, italic: false, group: "script" },
  // mono
  { id: "space-mono", weight: 700, italic: false, group: "mono" },
];

export function fontChoiceOf(id: FontId): FontChoice | undefined {
  return FONT_CHOICES.find((choice) => choice.id === id);
}

// Names shown in the picker (font names are not translated).
export const FONT_NAMES: Record<FontId, string> = {
  anton: "Anton",
  bebas: "Bebas Neue",
  montserrat: "Montserrat",
  playfair: "Playfair",
  poppins: "Poppins",
  instrument: "Instrument Serif",
  "inter-tight": "Inter Tight",
  pinyon: "Pinyon Script",
  manrope: "Manrope",
  bricolage: "Bricolage",
  fraunces: "Fraunces",
  syne: "Syne",
  sora: "Sora",
  "dm-serif": "DM Serif",
  outfit: "Outfit",
  anybody: "Anybody",
  inter: "Inter",
  figtree: "Figtree",
  newsreader: "Newsreader",
  bodoni: "Bodoni Moda",
  "great-vibes": "Great Vibes",
  arimo: "Arimo",
  gloock: "Gloock",
  cormorant: "Cormorant",
  caslon: "Caslon Display",
  "young-serif": "Young Serif",
  italiana: "Italiana",
  gilda: "Gilda Display",
  "space-grotesk": "Space Grotesk",
  unbounded: "Unbounded",
  "big-shoulders": "Big Shoulders",
  oswald: "Oswald",
  "archivo-black": "Archivo Black",
  "instrument-sans": "Instrument Sans",
  geist: "Geist",
  "dela-gothic": "Dela Gothic",
  shrikhand: "Shrikhand",
  "permanent-marker": "Permanent Marker",
  caveat: "Caveat",
  "space-mono": "Space Mono",
  syncopate: "Syncopate",
  michroma: "Michroma",
};
