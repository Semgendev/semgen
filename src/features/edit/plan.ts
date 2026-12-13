import { z } from "zod";

import { motionSchema } from "../motion/blocks";
import { AUTO_CUT_KINDS, PACES } from "./detect";
import { keptSegments, type KeptSegment } from "./timeline";

// The editing choices of a project (projects.edit_plan): the cuts and the effects added on top of
// the video. Read by the preview and by the export alike, so that both show the same video.

export const ZOOM_MODES = ["off", "subtle", "dynamic"] as const;
export type ZoomMode = (typeof ZOOM_MODES)[number];

export const TRANSITION_MODES = [
  "off",
  "auto",
  "punch",
  "flash",
  "blur",
  "whip",
  "glitch",
] as const;
export type TransitionMode = (typeof TRANSITION_MODES)[number];

export const TEXT_MOTIONS = ["style", "varied"] as const;
export type TextMotion = (typeof TEXT_MOTIONS)[number];

export const MAX_CUTS = 2000;

export const editCutSchema = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative(),
    kind: z.enum([...AUTO_CUT_KINDS, "manual"]),
    confidence: z.number().min(0).max(1),
    on: z.boolean(),
  })
  .refine((cut) => cut.end > cut.start);
export type EditCut = z.infer<typeof editCutSchema>;

export const editPlanSchema = z.object({
  pace: z.enum(PACES).default("normal"),
  cuts: z.array(editCutSchema).max(MAX_CUTS).default([]),
  // True once the video was analyzed, even when nothing had to be cut.
  analyzed: z.boolean().default(false),
  zoom: z.enum(ZOOM_MODES).default("off"),
  transitions: z.enum(TRANSITION_MODES).default("off"),
  sound: z
    .object({ on: z.boolean(), volume: z.number().min(0).max(1) })
    .default({ on: false, volume: 0.6 }),
  textMotion: z.enum(TEXT_MOTIONS).default("style"),
  // motion design blocks drawn over the video (src/features/motion/blocks.ts)
  // (an unreadable value only turns the blocks off, never the rest of the edit)
  motion: motionSchema.catch({ on: false, blocks: [] }),
});
export type EditPlan = z.infer<typeof editPlanSchema>;

// Sound design: back on 2026-12-13, redone with meaning-driven rules (sound-rules.ts). Kept as a
// switch to turn it off everywhere (panel, preview, export) at once if needed.
export const SOUND_DESIGN_ENABLED = true;

export const EMPTY_EDIT_PLAN: EditPlan = editPlanSchema.parse({});

// The stored value, checked: anything unreadable means "no edit" (the plain video).
export function resolveEditPlan(raw: unknown): EditPlan {
  const parsed = editPlanSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : EMPTY_EDIT_PLAN;
}

// The parts of the video that are played, from the cuts that are on.
export function planSegments(plan: EditPlan, durationMs: number): KeptSegment[] {
  return keptSegments(
    plan.cuts.filter((cut) => cut.on),
    durationMs,
  );
}

// Is there anything to do on top of the plain video?
export function hasEdit(plan: EditPlan): boolean {
  return (
    plan.cuts.some((cut) => cut.on) ||
    plan.zoom !== "off" ||
    plan.transitions !== "off" ||
    (SOUND_DESIGN_ENABLED && plan.sound.on) ||
    plan.textMotion !== "style" ||
    hasMotion(plan)
  );
}

// Are motion design blocks shown?
export function hasMotion(plan: Pick<EditPlan, "motion">): boolean {
  return plan.motion.on && plan.motion.blocks.length > 0;
}
