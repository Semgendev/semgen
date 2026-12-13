import { describe, expect, it } from "vitest";

import { captionVeil } from "@/features/broll/remotion/broll-layer";
import { editedTimeline } from "@/features/edit/edited";
import { resolveEditPlan } from "@/features/edit/plan";
import {
  blockSounds,
  itemTimes,
  sanitizeBlocks,
  type MotionBlock,
} from "@/features/motion/blocks";

const block = (over: Partial<MotionBlock> & Pick<MotionBlock, "kind" | "start" | "end">): MotionBlock => ({
  items: [],
  beats: [],
  ...over,
});

const style = { animation: { in: "fade", out: "fade" }, seed: 1 } as unknown as Parameters<
  typeof editedTimeline
>[0]["style"];

describe("sanitizeBlocks", () => {
  it("keeps scenes apart: an overlapping scene waits until the speaker is seen again", () => {
    const blocks = sanitizeBlocks(
      [
        block({ kind: "stamp", start: 1000, end: 2500, title: "Reporté" }),
        block({ kind: "bubbles", start: 2000, end: 4000, items: ["patati", "patata"] }),
      ],
      20_000,
    );
    expect(blocks).toHaveLength(2);
    expect(blocks[1]!.start).toBeGreaterThanOrEqual(blocks[0]!.end + 400);
  });

  it("lets a flash land inside a scene", () => {
    const blocks = sanitizeBlocks(
      [
        block({ kind: "list", start: 1000, end: 5000, items: ["a", "b"] }),
        block({ kind: "flash", start: 3000, end: 3200 }),
      ],
      20_000,
    );
    expect(blocks.map((b) => [b.kind, b.start])).toEqual([
      ["list", 1000],
      ["flash", 3000],
    ]);
  });

  it("drops a block missing its words, and keeps lengths within the kind's limits", () => {
    const blocks = sanitizeBlocks(
      [
        block({ kind: "stamp", start: 0, end: 9000 }),
        block({ kind: "black-word", start: 3000, end: 30_000, title: "fini." }),
        block({ kind: "counter", start: 8000, end: 9000, title: "on a" }),
        block({ kind: "roulette", start: 12_000, end: 14_000, items: ["un", "deux"] }),
      ],
      60_000,
    );
    expect(blocks.map((b) => b.kind)).toEqual(["black-word"]);
    expect(blocks[0]!.end - blocks[0]!.start).toBe(2200);
  });

  it("cuts texts to what fits and keeps blocks inside the video", () => {
    const [stamp] = sanitizeBlocks(
      [block({ kind: "stamp", start: 9500, end: 11_000, title: "BEAUCOUP TROP LONG POUR UN TAMPON" })],
      10_400,
    );
    expect(stamp!.title!.length).toBeLessThanOrEqual(12);
    expect(stamp!.end).toBe(10_400);
  });
});

describe("itemTimes", () => {
  it("uses the beats given, then spreads the others over the block", () => {
    const times = itemTimes({ start: 1000, end: 5000, items: ["a", "b", "c"], beats: [1500] });
    expect(times[0]).toBe(1500);
    expect(times[1]).toBeLessThan(times[2]!);
    expect(times[2]!).toBeLessThan(5000);
  });
});

describe("blockSounds", () => {
  it("gives each block the sound of what it shows, never inside a cut-out part", () => {
    const segments = [
      { srcStart: 0, srcEnd: 4000, outStart: 0 },
      { srcStart: 6000, srcEnd: 20_000, outStart: 4000 },
    ];
    const sounds = blockSounds(
      [
        block({ kind: "stamp", start: 1000, end: 2000, title: "non" }),
        block({ kind: "black-word", start: 5000, end: 6000, title: "fini" }),
        block({ kind: "flash", start: 7000, end: 7200 }),
      ],
      segments,
      1,
    );
    expect(sounds.map((s) => [s.sound, s.at])).toEqual([
      ["hit", 1000],
      ["shutter", 5000],
    ]);
  });
});

describe("motion in the edit plan", () => {
  it("an unreadable motion value never loses the rest of the edit", () => {
    const plan = resolveEditPlan({
      zoom: "subtle",
      motion: { on: true, blocks: [{ kind: "nope" }] },
    });
    expect(plan.zoom).toBe("subtle");
    expect(plan.motion).toEqual({ on: false, blocks: [] });
  });

  it("blocks alone make an edited video, and full-screen blocks hide the captions", () => {
    const edit = editedTimeline({
      editPlan: {
        motion: {
          on: true,
          blocks: [
            block({ kind: "counter", start: 2000, end: 5000, value: 30_000, items: ["jours"] }),
            block({ kind: "stamp", start: 7000, end: 8000, title: "non" }),
          ],
        },
      },
      durationMs: 10_000,
      pages: [],
      style,
    });
    expect(edit?.blocks).toHaveLength(2);
    expect(edit?.fullScreen).toEqual([{ start: 2000, end: 5000 }]);
    const out = (ms: number) => ms;
    expect(captionVeil([], 3500, out, edit!.fullScreen)).toBe(0);
    expect(captionVeil([], 7500, out, edit!.fullScreen)).toBe(1);
  });

  it("blocks switched off show nothing", () => {
    const edit = editedTimeline({
      editPlan: { motion: { on: false, blocks: [block({ kind: "flash", start: 0, end: 200 })] } },
      durationMs: 10_000,
      pages: [],
      style,
    });
    expect(edit).toBeNull();
  });
});

describe("a block pushed later", () => {
  it("keeps each beat with its item", () => {
    const [, bubbles] = sanitizeBlocks(
      [
        block({ kind: "stamp", start: 600, end: 2100, title: "non" }),
        block({ kind: "bubbles", start: 2150, end: 4600, items: ["a", "b"], beats: [2220, 2820] }),
      ],
      20_000,
    );
    expect(bubbles!.start).toBe(2500);
    expect(bubbles!.beats).toEqual([2570, 3170]);
  });
});
