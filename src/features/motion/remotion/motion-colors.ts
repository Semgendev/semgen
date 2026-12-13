// Colours drawn into the video by the motion design v3 layouts (docs/features/motion-catalogue-v3.md).
// They are video content, so no theme colour of the app applies to them
// (tests/unit/no-raw-colors.test.ts allows this file).

// A1/A2 editorial captions: white sans words, the light box behind a highlighted key word, its ink.
export const CAPTION_INK = "#FFFFFF";
export const CAPTION_GHOST_SHADOW = "0 0.06em 0.35em rgb(0 0 0 / 0.55)";
export const HIGHLIGHT_BOX = "#EEF8EC";
export const HIGHLIGHT_INK = "#14301F";

// B1/B2 plain pages: deep green, mint, their inks.
export const PAGE_DEEP_GREEN = "#1B3022";
export const PAGE_MINT = "#F1FBEF";
export const PAGE_MINT_INK = "#16261B";
export const PAGE_INK_ON_DARK = "#F4F7F2";

// B4/B6 dark HUD: night green background, fog, the dotted rulers, glowing green figures.
export const HUD_BG_CENTER = "#21392B";
export const HUD_BG_EDGE = "#07110B";
export const HUD_RULER = "rgb(220 240 225 / 0.45)";
export const HUD_OUTLINE_DIGITS = "rgb(170 220 185 / 0.38)";
export const HUD_GLOW_GREEN = "#7CFF8A";
export const HUD_GLOW_SHADOW = "0 0 0.25em rgb(124 255 138 / 0.75), 0 0 0.8em rgb(124 255 138 / 0.35)";
export const HUD_TITLE_SHADOW = "0 0 0.3em rgb(255 255 255 / 0.55)";
export const HUD_DASH = "rgb(255 255 255 / 0.85)";
export const PIN_RED = "#E0262F";
export const PIN_RED_DARK = "#9E1219";
export const PIN_RING = "#FFFFFF";

// B7 step page: lit concrete wall, window shadows, fine grid, the dark pill.
export const WALL_LIGHT = "#E9E9E6";
export const WALL_DARK = "#8D8D8A";
export const WINDOW_SHADOW = "rgb(30 30 30 / 0.42)";
export const WALL_GRID = "rgb(0 0 0 / 0.14)";
export const STEP_INK = "#151515";
export const PILL_BG = "#2C2C2E";
export const PILL_BORDER = "rgb(255 255 255 / 0.12)";
export const PILL_INK = "#F2F2F2";
export const PILL_SHADOW = "0 0.5em 1.4em rgb(0 0 0 / 0.35)";

// C3 black-and-white repeat, film flash.
export const BW_BACKDROP = "#000000";
export const FILM_FLASH_CORE = "rgb(255 246 228 / 1)";
export const FILM_FLASH_EDGE = "rgb(255 170 90 / 0)";

// cards and objects
export const CARD_SHADOW = "0 1.2em 3em rgb(0 0 0 / 0.35)";
export const OBJECT_SHADOW = "drop-shadow(0 0.6em 1.2em rgb(0 0 0 / 0.35))";

// v2 demo (2026-12-13): Braise oranges, frosted glass on a light wall, warm paper page, captions.
export const EMBER = "#FF5E1A";
export const EMBER_LIGHT = "#FF8A4C";
export const EMBER_AMBER = "#FFB37A";
export const EMBER_DEEP = "#D1440A";
export const EMBER_PILL = "linear-gradient(100deg, #D1440A 0%, #FF5E1A 55%, #FF8A4C 100%)";
export const EMBER_PILL_GLOW = "0 0.12em 0.6em rgb(255 94 26 / 0.45)";
export const EMBER_TEXT_FILL = "linear-gradient(180deg, #FF8A4C 0%, #FF5E1A 45%, #C73E08 100%)";
export const WHITE = "#FFFFFF";
export const TITLE_INK = "#16110E";
export const CAPTION_SHADOW = "0 0.04em 0.45em rgb(0 0 0 / 0.6), 0 0 0.1em rgb(0 0 0 / 0.35)";
export const BOTTOM_SHADE = "linear-gradient(to top, rgb(12 8 6 / 0.62) 0%, rgb(12 8 6 / 0.35) 35%, rgb(12 8 6 / 0) 100%)";
export const GLASS_FILL = "linear-gradient(160deg, rgb(255 255 255 / 0.82), rgb(255 255 255 / 0.58))";
export const GLASS_EDGE = "rgb(255 255 255 / 0.9)";
export const GLASS_DROP = "0 1.1em 2.6em rgb(40 22 10 / 0.28), inset 0 1px 0 rgb(255 255 255 / 0.95)";
export const GLASS_DARK_FILL = "linear-gradient(160deg, rgb(28 20 15 / 0.72), rgb(14 10 8 / 0.62))";
export const GLASS_DARK_EDGE = "rgb(255 255 255 / 0.16)";
export const PAPER_BG = "#F7F1EA";
export const PAPER_INK = "#1A120D";
export const PAPER_INK_SOFT = "rgb(26 18 13 / 0.62)";
export const PAPER_DOT = "rgb(26 18 13 / 0.1)";
export const DAY_ON = "#FF5E1A";
export const DAY_OFF = "rgb(255 255 255 / 0.16)";
export const DAY_LOST = "rgb(150 140 132 / 0.55)";
export const VIGNETTE = "radial-gradient(ellipse at 50% 42%, rgb(0 0 0 / 0) 45%, rgb(0 0 0 / 0.6) 100%)";

// ---- demo v3 (2026-12-13) ----
// red ink of the "excuse" crosses and the "reporté" stamps (alarm role)
export const STAMP_RED = "#E8352B";
export const STAMP_RED_GLOW = "0 0 18px rgb(232 53 43 / 0.55), 0 0 42px rgb(232 53 43 / 0.35)";
// light leak of the page transitions (screen blend): warm ember + amber
export const LIGHT_LEAK =
  "radial-gradient(ellipse 70% 55% at 20% 30%, rgb(255 138 76 / 0.95), transparent 70%), radial-gradient(ellipse 60% 50% at 85% 75%, rgb(255 179 122 / 0.85), transparent 70%)";
export const FLASH_WHITE = "#FFFFFF";
// caption words not said yet: a ghost of the white
export const CAPTION_GHOST = "rgb(255 255 255 / 0.42)";
// the notification card (dark glass)
export const NOTIF_FILL = "linear-gradient(170deg, rgb(40 34 30 / 0.86), rgb(22 18 15 / 0.82))";
export const NOTIF_EDGE = "rgb(255 255 255 / 0.14)";
export const NOTIF_TEXT_SOFT = "rgb(255 255 255 / 0.68)";
// the RGB split of the glitch
export const GLITCH_CYAN = "rgb(0 229 255 / 0.85)";
export const GLITCH_RED = "rgb(255 42 79 / 0.85)";
// paper page with a fine design grid
export const PAPER_GRID = "rgb(22 17 14 / 0.06)";
export const SPEED_LINE = "rgb(255 255 255 / 0.55)";
export const END_BG = "radial-gradient(ellipse at 50% 30%, #2A1C14 0%, #0B0806 70%)";
