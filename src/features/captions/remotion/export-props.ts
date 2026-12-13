import { z } from "zod";

import { brollPlacementSchema, type BrollPlacement } from "../../broll/plan";
import { editedTimeline, type EditedTimeline } from "../../edit/edited";
import { resolveEditPlan } from "../../edit/plan";
import { withTextMotion } from "../../edit/text-motion";

import { EXPORT_CAPTIONS, EXPORT_FITS } from "../../export/options";
import { transcriptWordSchema } from "../../transcription/types";
import { paginate, type CaptionPage } from "../paginate";
import { resolveCaptionStyle } from "../project-style";
import type { StyleMoves } from "../moves";
import type { CaptionStyle } from "../style";

// What the export (Remotion Lambda) receives: the raw data of the project, exactly as stored. The
// style, the captions and the moved texts are worked out inside the render with the same code as
// the preview, so the exported video is the one the user saw.

export const EXPORT_COMPOSITION_ID = "captioned-video";
// The preview plays at 60 images per second; the export uses 30 by default, the rate of most phone
// videos, which halves the render time (and its cost) with no visible loss. 60 is a Business option.
export const EXPORT_FPS = 30;

const size = z.number().int().min(16).max(4096);

export const exportPropsSchema = z.object({
  videoSrc: z.url(),
  words: z.array(transcriptWordSchema).max(50_000),
  // projects.caption_style as stored (checked by resolveCaptionStyle, which falls back on the default)
  captionStyle: z.unknown(),
  // size of the exported video
  width: size,
  height: size,
  // size of the source video, when its shape differs from the exported one (another format)
  source: z.object({ width: size, height: size }).optional(),
  fit: z.enum(EXPORT_FITS).default("crop"),
  // "none": the video alone, without its captions
  captions: z.enum(EXPORT_CAPTIONS).default("burned"),
  fps: z.union([z.literal(30), z.literal(60)]).default(EXPORT_FPS),
  // the small SemGen logo of free exports, decided by the server from the plan
  watermark: z.boolean().default(false),
  durationS: z
    .number()
    .positive()
    .max(3 * 60 * 60),
  // projects.edit_plan as stored (checked by resolveEditPlan, which falls back on "no edit")
  editPlan: z.unknown().optional(),
  // projects.face_track as stored, when the export follows the person (checked by resolveFaceTrack,
  // which falls back on a centred frame)
  faceTrack: z.unknown().optional(),
  // projects.scene_luma as stored (checked by resolveSceneLuma): readable caption colours
  sceneLuma: z.unknown().optional(),
  // the b-roll: placements as stored (sanitized again in the render), and a signed link per media
  broll: z
    .object({
      placements: z.unknown(),
      sources: z.record(
        z.string(),
        z.object({
          src: z.url(),
          kind: z.enum(["image", "video"]),
          width: z.number().int().min(16).max(16_384),
          height: z.number().int().min(16).max(16_384),
        }),
      ),
    })
    .optional(),
});
export type ExportProps = z.input<typeof exportPropsSchema>;

export function exportCaptions(
  props: Pick<ExportProps, "words" | "captionStyle"> &
    Partial<Pick<ExportProps, "editPlan" | "durationS" | "broll">>,
): {
  style: CaptionStyle;
  pages: CaptionPage[];
  moves: StyleMoves | undefined;
  edit: EditedTimeline | null;
} {
  const { presetId, style: chosen, moves } = resolveCaptionStyle(props.captionStyle);
  const style = withTextMotion(chosen, resolveEditPlan(props.editPlan).textMotion);
  const pages = paginate(props.words, style, presetId);
  const edit = props.durationS
    ? editedTimeline({
        editPlan: props.editPlan,
        durationMs: Math.round(props.durationS * 1000),
        pages,
        style,
        broll: shownBroll(props.broll),
      })
    : null;
  return { style, pages, moves: moves[presetId], edit };
}

// Length of the exported video, in seconds: shorter than the source when parts are cut.
export function exportDurationS(
  props: Parameters<typeof exportCaptions>[0] & Pick<ExportProps, "durationS">,
): number {
  const { edit } = exportCaptions(props);
  return edit ? edit.durationMs / 1000 : props.durationS;
}

// Does the source fill the exported frame as is (same shape, give or take a pixel of rounding)?
export function sameShape(
  frame: { width: number; height: number },
  source: { width: number; height: number } | undefined,
): boolean {
  if (!source) return true;
  return Math.abs(frame.width / frame.height - source.width / source.height) < 0.01;
}

// The b-roll that will really show (a placement whose media has a link), for its sounds: the same
// list in the preview and the export, so the same sounds.
export function shownBroll(
  broll: { placements: unknown; sources: Readonly<Record<string, unknown>> } | null | undefined,
): BrollPlacement[] {
  if (!broll) return [];
  const parsed = brollPlacementSchema.array().safeParse(broll.placements);
  return parsed.success ? parsed.data.filter((p) => broll.sources[p.media]) : [];
}
