import { z } from "zod";

import { resolveFaceTrack, type FaceTrack } from "./track";

// Where the auto-reframe of a project is, as the page shows it.
// null: never asked (older project) · processing · ready (a path) · none (nobody to follow) · failed
export type FaceTrackStatus = "processing" | "ready" | "none" | "failed" | null;
export type FaceTrackState = { status: FaceTrackStatus; track: FaceTrack | null };

// projects.face_track / face_track_status, as read from the database.
export const faceTrackStateSchema = z
  .object({
    face_track: z.unknown().optional(),
    face_track_status: z.enum(["processing", "ready", "none", "failed"]).nullable().optional(),
  })
  .transform(
    (row): FaceTrackState => ({
      status: row.face_track_status ?? null,
      track: row.face_track_status === "ready" ? resolveFaceTrack(row.face_track) : null,
    }),
  );
