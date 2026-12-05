import { describe, expect, it } from "vitest";

import { faceSafeY } from "@/features/captions/face-safe";

describe("faceSafeY", () => {
  it("keeps the caption where it is when no face is known or it is far from the face", () => {
    expect(faceSafeY(66, null)).toBe(66);
    // face high in the frame (a selfie): the caption at the bottom is already clear
    expect(faceSafeY(66, 0.3)).toBe(66);
  });

  it("moves a caption that would cover the face just below it", () => {
    expect(faceSafeY(64, 0.45)).toBe(73);
    expect(faceSafeY(50, 0.42)).toBe(70);
  });

  it("goes above the face when there is no room below", () => {
    expect(faceSafeY(72, 0.66)).toBe(40);
  });

  it("never leaves the safe area", () => {
    for (let face = 0; face <= 1; face += 0.05) {
      const y = faceSafeY(64, face);
      expect(y).toBeGreaterThanOrEqual(12);
      expect(y).toBeLessThanOrEqual(86);
    }
  });
});
