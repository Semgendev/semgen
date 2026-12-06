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
