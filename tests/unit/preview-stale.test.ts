import { describe, expect, it } from "vitest";

import { PREVIEW_STALE_MS, isPreviewStale } from "@/features/projects/preview-stale";

const now = Date.parse("2026-12-05T00:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("isPreviewStale", () => {
  it("lets a recent preview keep working", () => {
    expect(isPreviewStale({ preview_status: "processing", updated_at: ago(60_000) }, now)).toBe(
      false,
    );
  });

  it("flags a preview stuck in processing", () => {
    expect(
      isPreviewStale({ preview_status: "processing", updated_at: ago(PREVIEW_STALE_MS + 1) }, now),
    ).toBe(true);
  });

  it("ignores other states and missing dates", () => {
    expect(
      isPreviewStale({ preview_status: "ready", updated_at: ago(PREVIEW_STALE_MS * 9) }, now),
    ).toBe(false);
    expect(isPreviewStale({ preview_status: "processing", updated_at: null }, now)).toBe(false);
  });
});
