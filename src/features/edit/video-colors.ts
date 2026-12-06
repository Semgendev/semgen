// Colours drawn into the video itself by the auto-edit effects (like the caption presets): they are
// video content, so no theme colour of the app applies to them (tests/unit/no-raw-colors.test.ts).

// light of the "flash" transition
export const FLASH_LIGHT = "rgb(255 255 255)";
// scan lines of the "glitch" transition
export const GLITCH_LINES =
  "repeating-linear-gradient(0deg, rgb(0 0 0 / 0.35) 0px, rgb(0 0 0 / 0.35) 2px, transparent 2px, transparent 5px)";

// B-roll (src/features/broll/remotion/broll-layer.tsx): the white paper of a photo card, its soft
// shadow, the dimming of the video behind it, the hairline between the two halves of a split.
export const BROLL_CARD_PAPER = "#FAFAF7";
export const BROLL_CARD_SHADOW = "0 1.2em 3em rgb(0 0 0 / 0.45), 0 0.2em 0.6em rgb(0 0 0 / 0.3)";
export const BROLL_DIM = "rgb(0 0 0 / 0.28)";
export const BROLL_SPLIT_LINE = "rgb(255 255 255 / 0.85)";
export const BROLL_BACKDROP = "#0B0B0C";

// B-roll v2 (docs/features/broll-catalogue.md): the light page of the text layouts, its ink, the
// squared paper lines, the soft shadow of floating cards, the ring of a round inset, the warm light
// leak, the dark veil behind an unfolding window.
export const BROLL_PAGE = "#F3F1EC";
export const BROLL_INK = "#121212";
export const BROLL_INK_SOFT = "rgb(18 18 18 / 0.62)";
export const BROLL_GRID =
  "repeating-linear-gradient(0deg, rgb(0 0 0 / 0.07) 0px, rgb(0 0 0 / 0.07) 1px, transparent 1px, transparent 4.5%), repeating-linear-gradient(90deg, rgb(0 0 0 / 0.07) 0px, rgb(0 0 0 / 0.07) 1px, transparent 1px, transparent 8%)";
export const BROLL_FLOAT_SHADOW = "0 1.6em 3.2em rgb(0 0 0 / 0.42), 0 0.3em 0.8em rgb(0 0 0 / 0.25)";
export const BROLL_SOFT_SHADOW = "0 1.4em 2.6em rgb(0 0 0 / 0.18), 0 0.2em 0.5em rgb(0 0 0 / 0.12)";
export const BROLL_RING = "rgb(255 255 255 / 0.95)";
export const BROLL_LEAK =
  "radial-gradient(60% 45% at 78% 22%, rgb(255 214 150 / 1) 0%, rgb(255 140 70 / 0.85) 35%, rgb(255 80 90 / 0.35) 65%, transparent 100%), radial-gradient(50% 40% at 15% 80%, rgb(255 190 120 / 0.8) 0%, transparent 70%)";
export const BROLL_VEIL = "rgb(0 0 0 / 0.45)";
