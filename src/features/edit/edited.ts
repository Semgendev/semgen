import type { BrollPlacement } from "../broll/plan";
import type { CaptionPage } from "../captions/paginate";
import { entranceOf } from "../captions/motion";
import type { CaptionStyle } from "../captions/style";
import { buildMotionPlan, type MotionPlan } from "./motion-plan";
import { SOUND_DESIGN_ENABLED, hasEdit, planSegments, resolveEditPlan } from "./plan";
import { isUncut, outputDuration, type KeptSegment } from "./timeline";

// The edited video in one value, for the preview and the export alike (same code = same video).
export type EditedTimeline = {
  segments: KeptSegment[];
  // null when nothing is added on top of the cuts (no zoom, transition or sound)
  motion: MotionPlan | null;
  durationMs: number;
};

export function editedTimeline({
  editPlan,
  durationMs,
  pages,
  style,
  broll = [],
}: {
  // projects.edit_plan as stored (checked here)
  editPlan: unknown;
  durationMs: number;
  // the captions, in the time of the source video
  pages: CaptionPage[];
  style: Pick<CaptionStyle, "animation" | "seed">;
  // the b-roll shown (source time), for its sounds
  broll?: readonly Pick<BrollPlacement, "start" | "layout">[];
}): EditedTimeline | null {
  const plan = resolveEditPlan(editPlan);
  if (!hasEdit(plan) || durationMs <= 0) return null;
  const segments = planSegments(plan, durationMs);
  const effects =
    plan.zoom !== "off" || plan.transitions !== "off" || (SOUND_DESIGN_ENABLED && plan.sound.on);
  const motion = effects
    ? buildMotionPlan({
        plan,
        segments,
        pages: pages.map((page) => ({ ...page, entrance: entranceOf(page, style) })),
        broll: [...broll],
      })
    : null;
  if (!motion && isUncut(segments, durationMs)) return null;
  return { segments, motion, durationMs: outputDuration(segments) };
}
