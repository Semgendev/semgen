// Decorative light of the landing page (D25): the oranges of the Braise identity, used only in
// glows, gradients and the hero beam — never as a text colour (contrast checked in tokens.json).
// The landing always shows the Braise identity, so these do not follow the visitor's palette
// (tests/unit/no-raw-colors.test.ts allows this file).

export const EMBER = "#FF5E1A";
export const EMBER_LIGHT = "#FF8A4C";
export const EMBER_AMBER = "#FFB37A";

// soft glows behind the hero phone and the final call to action
export const GLOW_HERO = `radial-gradient(closest-side, rgb(255 94 26 / 0.55), rgb(255 138 76 / 0.28) 45%, transparent 75%)`;
export const GLOW_AMBER = `radial-gradient(closest-side, rgb(255 179 122 / 0.5), transparent 72%)`;
export const GLOW_SOFT = `radial-gradient(closest-side, rgb(255 94 26 / 0.18), transparent 70%)`;

// the orange gradient of the accent words and the big figures
export const ACCENT_GRADIENT = `linear-gradient(100deg, ${EMBER} 0%, ${EMBER_LIGHT} 55%, ${EMBER_AMBER} 100%)`;
// darker version for accent words on light backgrounds: stays readable on white
export const ACCENT_GRADIENT_DEEP =
  "linear-gradient(100deg, #C43D08 0%, #E04A0A 45%, #F06A2A 100%)";

// the primary button: deep orange, white text (AA 4.6–5.7, D25), lit from the top
export const BUTTON_GRADIENT = "linear-gradient(180deg, #DB4D10 0%, #C43D08 55%, #B93A08 100%)";
export const BUTTON_SHADOW =
  "0 1px 0 rgb(255 255 255 / 0.35) inset, 0 -1px 0 rgb(0 0 0 / 0.12) inset, 0 8px 24px -8px rgb(209 68 10 / 0.65), 0 2px 6px rgb(209 68 10 / 0.25)";
export const BUTTON_SHADOW_HOVER =
  "0 1px 0 rgb(255 255 255 / 0.4) inset, 0 -1px 0 rgb(0 0 0 / 0.12) inset, 0 14px 32px -10px rgb(209 68 10 / 0.75), 0 3px 8px rgb(209 68 10 / 0.3)";

// glass surfaces (glassmorphism): light and dark versions
export const GLASS_LIGHT = "rgb(255 255 255 / 0.62)";
export const GLASS_DARK = "rgb(20 16 13 / 0.55)";
export const GLASS_BORDER_LIGHT = "rgb(255 255 255 / 0.75)";
export const GLASS_BORDER_DARK = "rgb(255 255 255 / 0.1)";
export const GLASS_SHADOW =
  "0 10px 40px -12px rgb(120 45 10 / 0.25), 0 2px 8px rgb(120 45 10 / 0.08)";

// the phone frame of the hero
export const PHONE_FRAME = "#121010";
export const PHONE_SHADOW =
  "0 40px 80px -30px rgb(120 40 5 / 0.55), 0 18px 40px -20px rgb(0 0 0 / 0.35)";

// fine grid behind the hero, faded at the edges
export const GRID_LINE_LIGHT = "rgb(26 18 13 / 0.06)";
export const GRID_LINE_DARK = "rgb(255 255 255 / 0.05)";

// labels and handles drawn on top of the sample videos (always white on a dark veil, whatever the theme)
export const ON_MEDIA = "#FFFFFF";
export const MEDIA_SCRIM = "rgb(10 8 6 / 0.55)";
export const MEDIA_INK = "#1A120D";
