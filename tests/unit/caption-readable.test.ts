import { describe, expect, it } from "vitest";

import { CAPTION_PRESETS } from "@/features/captions/presets";
import {
  bandLuma,
  buildSceneLuma,
  contrast,
  DEFAULT_SCENE_LUMA,
  luminance,
  MIN_CONTRAST,
  readableColor,
  readableStyle,
  resolveSceneLuma,
  SCENE_BANDS,
  sceneLumaAt,
} from "@/features/captions/readable";

const grey = (encoded: number) => {
  const c = encoded;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

describe("readable colours", () => {
  it("lightens the deep red of the composed style on a dark video, keeping it red", () => {
    const fixed = readableColor("#B01C2E", DEFAULT_SCENE_LUMA);
    expect(fixed).not.toBeNull();
    expect(fixed).not.toBe("#B01C2E");
    const hex = fixed ?? "";
    expect(contrast(luminance(hex), grey(DEFAULT_SCENE_LUMA))).toBeGreaterThan(
      contrast(luminance("#B01C2E"), grey(DEFAULT_SCENE_LUMA)),
    );
    // on a very dark video it fully reaches the contrast of big text
    const deep = readableColor("#B01C2E", 0.12) ?? "";
    expect(contrast(luminance(deep), grey(0.12))).toBeGreaterThanOrEqual(MIN_CONTRAST);
    // still a red: the red channel leads
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    expect(r).toBeGreaterThan((g ?? 0) + 60);
    expect(r).toBeGreaterThan((b ?? 0) + 40);
  });

  it("keeps a colour that already stands out", () => {
    expect(readableColor("#FFFFFF", 0.2)).toBe("#FFFFFF");
    expect(readableColor("#FFD43BCC", 0.1)).toBe("#FFD43BCC");
  });

  it("darkens a vivid colour on a bright video, and asks for a halo for white", () => {
    const yellow = readableColor("#FFD43B", 0.92);
    expect(yellow).not.toBeNull();
    expect(luminance(yellow ?? "")).toBeLessThan(luminance("#FFD43B"));
    expect(readableColor("#FFFFFF", 0.95)).toBeNull();
  });

  it("gives white text a dark halo on a bright video, never touches a text on its band", () => {
    const mix = CAPTION_PRESETS.mix;
    const bright = readableStyle(mix, 0.95);
    expect(bright.base.fill).toEqual(mix.base.fill);
    expect(bright.base.shadow?.blurEm).toBeGreaterThanOrEqual(0.4);
    expect(bright.rows?.band).toEqual(mix.rows?.band);
    const dark = readableStyle(mix, 0.2);
    expect(readableStyle(mix, 0.35).emphasis.shadow).not.toBeNull();
    expect(dark.emphasis.fill).not.toEqual(mix.emphasis.fill);
    expect(dark.base).toBe(mix.base);
  });
});

describe("scene brightness", () => {
  it("measures the bands of the central part of an image", () => {
    const width = 10;
    const height = 16;
    const image = new Uint8Array(width * height * 3);
    // bottom half white
    for (let y = height / 2; y < height; y += 1)
      image.fill(255, y * width * 3, (y + 1) * width * 3);
    const bands = bandLuma(image, width, width, height);
    expect(bands).toHaveLength(SCENE_BANDS);
    expect(bands[0]).toBe(0);
    expect(bands[SCENE_BANDS - 1]).toBe(255);
  });

  it("stores, checks and reads the measures", () => {
    const samples = Array.from({ length: 6 }, (_, i) =>
      Array.from({ length: SCENE_BANDS }, () => (i < 3 ? 20 : 230)),
    );
    const scene = resolveSceneLuma(buildSceneLuma(samples, 500));
    expect(scene).not.toBeNull();
    expect(sceneLumaAt(scene, 0, 900, 66)).toBeLessThan(0.15);
    expect(sceneLumaAt(scene, 1600, 2500, 66)).toBeGreaterThan(0.85);
    expect(sceneLumaAt(null, 0, 1000, 50)).toBe(DEFAULT_SCENE_LUMA);
    expect(
      resolveSceneLuma({ v: 1, stepMs: 500, bands: SCENE_BANDS, values: [1, 2, 3] }),
    ).toBeNull();
  });
});
