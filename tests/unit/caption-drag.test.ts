import { describe, expect, it } from "vitest";

import { SNAP_PCT, settledMs, snapToCenter } from "@/features/captions/remotion/captioned-video";

describe("snapToCenter", () => {
  it("holds the text on the vertical centre line when it comes close", () => {
    const result = snapToCenter(40, 80, 9.5, 0);
    expect(result.snapX).toBe(true);
    expect(result.dx).toBe(10);
    expect(result.snapY).toBe(false);
    expect(result.dy).toBe(0);
  });

  it("holds it on the horizontal centre line too", () => {
    const result = snapToCenter(50, 70, 0, -20.8);
    expect(result.snapY).toBe(true);
    expect(result.dy).toBe(-20);
  });

  it("lets the text go once the finger goes on past the line", () => {
    const result = snapToCenter(40, 80, 10 + SNAP_PCT + 0.5, 0);
    expect(result.snapX).toBe(false);
    expect(result.dx).toBeCloseTo(10 + SNAP_PCT + 0.5);
  });

  it("does nothing when the text could not be measured", () => {
    expect(snapToCenter(null, null, 3, 4)).toEqual({ dx: 3, dy: 4, snapX: false, snapY: false });
  });
});

describe("settledMs", () => {
  const page = {
    start: 1000,
    end: 3000,
    words: [
      { text: "un", start: 1000, end: 1300 },
      { text: "deux", start: 1500, end: 1900 },
    ],
  } as Parameters<typeof settledMs>[0];

  it("shows a caption still coming in with all its words", () => {
    expect(settledMs(page, 1100)).toBe(2100);
  });

  it("keeps the moment when the caption is already settled", () => {
    expect(settledMs(page, 2500)).toBe(2500);
  });

  it("never reaches the moment the caption leaves", () => {
    expect(settledMs(page, 3400)).toBe(2999);
  });
});
