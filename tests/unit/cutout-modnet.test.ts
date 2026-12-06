import { describe, expect, it } from "vitest";

import { blendMasks, modnetSize, toMaskBytes, toModnetInput } from "@/features/cutout/modnet";

describe("modnetSize", () => {
  it("keeps the shape with sides that are multiples of 32", () => {
    expect(modnetSize({ width: 1080, height: 1920 })).toEqual({ width: 224, height: 384 });
    expect(modnetSize({ width: 1920, height: 1080 })).toEqual({ width: 384, height: 224 });
    const square = modnetSize({ width: 720, height: 720 }, 256);
    expect(square).toEqual({ width: 256, height: 256 });
  });

  it("never goes below 32", () => {
    expect(modnetSize({ width: 10, height: 4000 })).toEqual({ width: 224, height: 89600 });
    expect(modnetSize({ width: 100, height: 100 }, 1).width).toBe(32);
  });
});

describe("toModnetInput", () => {
  it("splits the colours into planes scaled to -1..1", () => {
    const rgb = new Uint8Array([0, 255, 127.5, 255, 0, 0]);
    const input = toModnetInput(rgb, 2, 1);
    expect(Array.from(input.slice(0, 2))).toEqual([-1, 1]);
    expect(Array.from(input.slice(2, 4))).toEqual([1, -1]);
    expect(input[5]).toBe(-1);
  });

  it("refuses a frame that is too short", () => {
    expect(() => toModnetInput(new Uint8Array(5), 2, 1)).toThrow("frame_too_small");
  });
});

describe("toMaskBytes / blendMasks", () => {
  it("turns the matte into grey bytes, clamped", () => {
    expect(Array.from(toMaskBytes(new Float32Array([0, 0.5, 1, 1.4, -0.2])))).toEqual([
      0, 128, 255, 255, 0,
    ]);
  });

  it("blends two masks", () => {
    const first = new Uint8Array([0, 200]);
    const second = new Uint8Array([100, 0]);
    expect(Array.from(blendMasks(first, second, 0.5))).toEqual([50, 100]);
    expect(Array.from(blendMasks(first, second, 0))).toEqual([0, 200]);
    expect(() => blendMasks(first, new Uint8Array(3), 0.5)).toThrow("mask_size_mismatch");
  });
});
