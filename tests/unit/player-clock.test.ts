import { describe, expect, it } from "vitest";

import { formatClock } from "@/features/captions/player-controls";

describe("formatClock", () => {
  it("shows hundredths for the editor", () => {
    expect(formatClock(7.35)).toBe("0:07.35");
    expect(formatClock(83.5)).toBe("1:23.50");
  });

  it("has a short form for the thin player bar", () => {
    expect(formatClock(0, true)).toBe("0:00");
    expect(formatClock(7.99, true)).toBe("0:07");
    expect(formatClock(83.5, true)).toBe("1:23");
    expect(formatClock(-3, true)).toBe("0:00");
  });
});
