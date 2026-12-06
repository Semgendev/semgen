import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import { buildSceneLuma } from "@/features/captions/readable";
import { buildFaceTrack } from "@/features/reframe/track";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { detectFaces, FACE_SAMPLES_PER_SECOND } from "@/server/detect-faces";

const payloadSchema = z.object({ projectId: z.uuid() });

const projectSchema = z.object({
  source_video_key: z.string().nullable(),
  preview_video_key: z.string().nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
});

const SIGNED_URL_SECONDS = 60 * 60;
// a "processing" older than this was cut off (crash, timeout): it can be claimed again
const STALE_MS = 30 * 60 * 1000;

// Auto-reframe: finds where the person is in the video and stores the path of a calm virtual camera
// (projects.face_track), used by every format of another shape, in the preview and the export.
// Started with the transcription, or when the user picks "follow the person" on an older project.
// Free for the user: about 1 s of CPU per 20 s of video.
export const trackFaces = task({
  id: "track-faces",
  machine: "small-2x",
  maxDuration: 60 * 20,
  retry: { maxAttempts: 1 },
  onFailure: async ({ payload }) => {
    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) return;
    await createSupabaseAdminClient()
      .from("projects")
      .update({ face_track_status: "failed" })
      .eq("id", parsed.data.projectId)
      .eq("face_track_status", "processing");
  },
  run: async (payload: unknown) => {
    const { projectId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();

    // Atomic claim: a second trigger finds nothing to claim and stops.
    const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
    const { data: claimed, error: claimError } = await supabase
      .from("projects")
      .update({ face_track_status: "processing" })
      .eq("id", projectId)
      .or(
        `face_track_status.is.null,face_track_status.eq.failed,and(face_track_status.eq.processing,updated_at.lt.${staleBefore})`,
      )
      .not("source_video_key", "is", null)
      .select("source_video_key, preview_video_key, width, height");
    if (claimError) throw claimError;
    if (claimed.length === 0) return { skipped: true };
    const project = projectSchema.parse(claimed[0]);

    try {
      // the browser-safe preview decodes faster than an iPhone HEVC original; same picture
      const key = project.preview_video_key ?? project.source_video_key;
      if (!key || !project.width || !project.height) throw new Error("video_not_ready");
      const { data: signed, error: signError } = await supabase.storage
        .from("videos")
        .createSignedUrl(key, SIGNED_URL_SECONDS);
      if (signError || !signed) throw new Error("video_unavailable");

      const frames = await detectFaces(
        signed.signedUrl,
        { width: project.width, height: project.height },
        { onProgress: (seconds) => logger.info("Faces", { seconds }) },
      );
      const track = buildFaceTrack(frames);
      const scene = buildSceneLuma(
        frames.map((frame) => frame.bands ?? []),
        Math.round(1000 / FACE_SAMPLES_PER_SECOND),
      );
      const { error: updateError } = await supabase
        .from("projects")
        .update({
          face_track: track,
          face_track_status: track ? "ready" : "none",
          scene_luma: scene,
        })
        .eq("id", projectId);
      if (updateError) throw updateError;
      return { frames: frames.length, points: track?.points.length ?? 0 };
    } catch (caught) {
      logger.error("Face tracking failed", { projectId, error: String(caught) });
      await supabase.from("projects").update({ face_track_status: "failed" }).eq("id", projectId);
      return { failed: true };
    }
  },
});
