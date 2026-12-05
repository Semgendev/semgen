import type { AnimationIn, CaptionStyle } from "../captions/style";
import type { TextMotion } from "./plan";

// "Varied" text motion: each caption enters with its own move, taken from the family of the style's
// entrance (punchy, soft or elegant), so the video stays lively without losing its character. The
// caption engine already picks one variant per caption (entranceOf), the same in preview and export.
const FAMILIES: AnimationIn[][] = [
  ["pop", "slam", "whip", "fly", "track"],
  ["fade", "blurRise", "focus", "drift", "rack"],
  ["ink", "converge", "spread", "breathe", "riseLetters"],
];
const SOFT = 1;

export function withTextMotion<S extends Pick<CaptionStyle, "animation">>(
  style: S,
  motion: TextMotion,
): S {
  if (motion !== "varied") return style;
  // no motion stays no motion; a style that already varies keeps its own set
  if (style.animation.in === "none" || style.animation.variants) return style;
  const family = FAMILIES.find((f) => f.includes(style.animation.in)) ?? FAMILIES[SOFT]!;
  return { ...style, animation: { ...style.animation, variants: family } };
}
