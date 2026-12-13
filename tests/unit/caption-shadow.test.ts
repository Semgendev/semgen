import { describe, expect, it } from "vitest";

import { CAPTION_PRESETS, PRESET_IDS } from "@/features/captions/presets";
import { applyTweaks, captionTweaksSchema, hasShadow } from "@/features/captions/tweaks";

const withShadow = PRESET_IDS.map((id) => CAPTION_PRESETS[id]).find((style) => hasShadow(style));
const without = PRESET_IDS.map((id) => CAPTION_PRESETS[id]).find((style) => !hasShadow(style));

describe("shadow tweak", () => {
  it("is read from a saved project", () => {
    expect(captionTweaksSchema.parse({ shadow: 150 }).shadow).toBe(150);
    expect(() => captionTweaksSchema.parse({ shadow: 500 })).toThrow();
  });

  it("removes the shadow at 0 %", () => {
    if (!withShadow) return;
    const next = applyTweaks(withShadow, { shadow: 0 });
    expect(next.base.shadow).toBeNull();
    expect(next.emphasis.shadow).toBeNull();
  });

  it("makes the style's shadow darker above 100 %", () => {
    if (!withShadow) return;
    const look = withShadow.base.shadow ? "base" : "emphasis";
    const before = withShadow[look].shadow!;
    const after = applyTweaks(withShadow, { shadow: 200 })[look].shadow!;
    const alpha = (color: string) => (color.length === 9 ? parseInt(color.slice(7), 16) : 255);
    expect(alpha(after.color)).toBeGreaterThanOrEqual(alpha(before.color));
    expect(after.blurEm).toBeGreaterThan(before.blurEm);
  });

  it("adds a soft shadow to a style that had none", () => {
    if (!without) return;
    expect(applyTweaks(without, { shadow: 100 }).base.shadow).not.toBeNull();
  });
});
