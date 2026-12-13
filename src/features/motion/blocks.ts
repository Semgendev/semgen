import { z } from "zod";

import type { SoundId, WantedSound } from "../edit/sound-rules";
import { toOutput, type KeptSegment } from "../edit/timeline";

// Motion design blocks (2026-12-13, step 1 of the motion design plan, docs/PROGRESS.md): the scenes
// of the validated v3 demo (src/features/motion/remotion/fr-demo-v3.tsx) made reusable. Each block
// is one idea drawn over the video at its moment, with its own words (the AI writes them from what
// is said, step 2). Stored in projects.edit_plan.motion; times in ms of the SOURCE video, like the
// captions and the b-roll, so a cut never moves a block away from its words. Same code in the
// preview and the export (motion-layer.tsx).

export const MOTION_BLOCK_KINDS = [
  "stamp", // a red stamp slammed on the picture: one word ("REPORTÉ")
  "bubbles", // chat bubbles that pop in turn, then a typing bubble
  "list", // a list whose items pop in and get crossed out (excuses, myths…)
  "counter", // a paper page: a big figure that rolls up, a word above, a unit below
  "notification", // a phone notification drops from the top, its message typed
  "calendar", // a calendar whose date runs faster and faster, then flies away (time passing)
  "roulette", // a word roulette: the options roll one notch per beat
  "black-word", // cut to black, one word alone, glowing red
  "end-card", // dark end card: a handwritten line and a to-do list crossed out
  "flash", // a white flash (hides a cut, marks a shock)
  "glitch", // a 3-frame RGB glitch
] as const;
export type MotionBlockKind = (typeof MOTION_BLOCK_KINDS)[number];

// What each kind needs and how long it may stay (ms). `items`: how many lines it shows.
type KindRule = {
  minMs: number;
  maxMs: number;
  title: "none" | "optional" | "required";
  titleMax: number;
  items: [number, number];
  itemMax: number;
  value: boolean;
  // drawn over the whole picture: the captions step aside
  fullScreen: boolean;
};
export const KIND_RULES: Record<MotionBlockKind, KindRule> = {
  stamp: { minMs: 800, maxMs: 2500, title: "required", titleMax: 12, items: [0, 0], itemMax: 0, value: false, fullScreen: false },
  bubbles: { minMs: 1500, maxMs: 4500, title: "none", titleMax: 0, items: [1, 3], itemMax: 22, value: false, fullScreen: false },
  list: { minMs: 2000, maxMs: 7000, title: "optional", titleMax: 24, items: [2, 5], itemMax: 22, value: false, fullScreen: false },
  counter: { minMs: 2500, maxMs: 6500, title: "optional", titleMax: 40, items: [0, 1], itemMax: 16, value: true, fullScreen: true },
  notification: { minMs: 1800, maxMs: 4500, title: "optional", titleMax: 14, items: [1, 1], itemMax: 44, value: false, fullScreen: false },
  calendar: { minMs: 1500, maxMs: 3500, title: "none", titleMax: 0, items: [0, 0], itemMax: 0, value: false, fullScreen: false },
  roulette: { minMs: 1500, maxMs: 4500, title: "none", titleMax: 0, items: [3, 6], itemMax: 20, value: false, fullScreen: false },
  "black-word": { minMs: 600, maxMs: 2200, title: "required", titleMax: 14, items: [0, 0], itemMax: 0, value: false, fullScreen: true },
  "end-card": { minMs: 2000, maxMs: 5500, title: "optional", titleMax: 34, items: [1, 3], itemMax: 20, value: false, fullScreen: true },
  flash: { minMs: 150, maxMs: 400, title: "none", titleMax: 0, items: [0, 0], itemMax: 0, value: false, fullScreen: false },
  glitch: { minMs: 100, maxMs: 300, title: "none", titleMax: 0, items: [0, 0], itemMax: 0, value: false, fullScreen: false },
};

// flashes and glitches are moments, not scenes: they may land inside or between the other blocks
export function isInstant(kind: MotionBlockKind): boolean {
  return kind === "flash" || kind === "glitch";
}

export const MAX_MOTION_BLOCKS = 80;
// the speaker is seen a moment between two scenes
export const MIN_BLOCK_GAP_MS = 400;

const text = (max: number) => z.string().trim().max(max);

export const motionBlockSchema = z.object({
  kind: z.enum(MOTION_BLOCK_KINDS),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  title: text(60).optional(),
  items: z.array(text(60)).max(6).default([]),
  // when each item comes in (source ms), in order; missing ones are spread over the block
  beats: z.array(z.number().int().min(0)).max(6).default([]),
  // the counter's figure
  value: z.number().int().min(0).max(999_999_999).optional(),
});
export type MotionBlock = z.infer<typeof motionBlockSchema>;

export const motionSchema = z
  .object({
    on: z.boolean(),
    blocks: z.array(motionBlockSchema).max(MAX_MOTION_BLOCKS),
  })
  .default({ on: false, blocks: [] });
export type Motion = z.infer<typeof motionSchema>;

// Clean blocks: texts cut to what fits on screen, lengths kept within the kind's limits, inside the
// video, scenes never overlapping (the first ones win), beats inside their block. A block missing
// the words it needs is dropped.
export function sanitizeBlocks(blocks: readonly MotionBlock[], durationMs: number): MotionBlock[] {
  const limit = durationMs > 0 ? durationMs : Infinity;
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  const kept: MotionBlock[] = [];
  let sceneEnd = -Infinity;
  for (const block of sorted) {
    const rule = KIND_RULES[block.kind];
    const instant = isInstant(block.kind);
    const start = Math.max(0, Math.round(instant ? block.start : Math.max(block.start, sceneEnd + MIN_BLOCK_GAP_MS)));
    const wanted = Math.max(rule.minMs, Math.min(rule.maxMs, Math.round(block.end - block.start)));
    const end = Math.min(limit, start + wanted);
    if (end - start < rule.minMs * 0.75) continue;
    const title = block.title?.slice(0, rule.titleMax).trim() || undefined;
    if (rule.title === "required" && !title) continue;
    const items = block.items
      .map((item) => item.slice(0, rule.itemMax).trim())
      .filter(Boolean)
      .slice(0, rule.items[1]);
    if (items.length < rule.items[0]) continue;
    if (rule.value && block.value === undefined) continue;
    // a block pushed later takes its beats along (each one stays with its item)
    const shift = start - Math.round(block.start);
    const beats = [...block.beats]
      .sort((a, b) => a - b)
      .slice(0, items.length)
      .map((at) => Math.min(end - 1, Math.max(start, at + Math.max(0, shift))));
    const clean: MotionBlock = { kind: block.kind, start, end, items, beats };
    if (rule.title !== "none" && title) clean.title = title;
    if (rule.value && block.value !== undefined) clean.value = block.value;
    kept.push(clean);
    if (!instant) sceneEnd = end;
  }
  return kept;
}

// When each item comes in (source ms): its beat when given, else spread over the first 60 % of the
// block (after a short entrance). Always as many as the items.
export function itemTimes(block: Pick<MotionBlock, "start" | "end" | "items" | "beats">): number[] {
  const count = block.items.length;
  const first = block.start + 250;
  const span = Math.max(0, (block.end - block.start) * 0.6 - 250);
  return block.items.map((_, i) => block.beats[i] ?? Math.round(first + (count > 1 ? (span * i) / (count - 1) : 0)));
}

// The parts of the video where a full-screen block hides the speaker (source ms): the captions step
// aside there.
export function fullScreenSpans(blocks: readonly MotionBlock[]): { start: number; end: number }[] {
  return blocks.filter((b) => KIND_RULES[b.kind].fullScreen).map(({ start, end }) => ({ start, end }));
}

// Each block sounds like what it shows (sound-rules.ts: a sound only when it means something).
// at: output ms. Kept or dropped with the other sounds by pickSounds.
export function blockSounds(
  blocks: readonly MotionBlock[],
  segments: KeptSegment[],
  volume: number,
): WantedSound[] {
  const kept = (ms: number) => segments.some((seg) => ms >= seg.srcStart && ms < seg.srcEnd);
  const wanted: WantedSound[] = [];
  const add = (ms: number, sound: SoundId, loud: number) => {
    if (kept(ms)) wanted.push({ at: toOutput(segments, ms), sound, volume: loud * volume, reason: "motion" });
  };
  for (const block of blocks) {
    const times = itemTimes(block);
    switch (block.kind) {
      case "stamp":
        add(block.start, "hit", 0.75);
        break;
      case "bubbles":
      case "list":
        times.forEach((at) => add(at, "pop", 0.55));
        break;
      case "counter":
        add(block.start + 500, "tick", 0.5);
        add(block.start + 1100, "ding", 0.45);
        break;
      case "notification":
        add(block.start, "ding", 0.6);
        add(block.start + 300, "type", 0.4);
        break;
      case "calendar":
        add(block.start, "clock", 0.55);
        add(Math.max(block.start, block.end - 350), "whoosh", 0.55);
        break;
      case "roulette":
        times.slice(1).forEach((at) => add(at, "tick", 0.5));
        break;
      case "black-word":
        add(block.start, "boom", 0.7);
        break;
      case "end-card":
        add(block.start, "paper", 0.5);
        break;
      case "flash":
        add(block.start, "shutter", 0.6);
        break;
      case "glitch":
        add(block.start, "glitch", 0.55);
        break;
    }
  }
  return wanted;
}
