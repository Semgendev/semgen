"use server";

import { tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUserId } from "@/lib/supabase/session";

export type StartFaceTrackingResult =
  | { ok: true }
  | { ok: false; code: "invalid" | "unauthorized" | "not_found" | "unknown" };

// Starts the analysis of where the person is (auto-reframe) for a project that has none yet: older
// projects, or one whose analysis failed. New projects get it with their transcription. Free: the
// task claims the project itself, so a double click runs it once.
export async function startFaceTracking(projectId: string): Promise<StartFaceTrackingResult> {
  const parsed = z.uuid().safeParse(projectId);
  if (!parsed.success) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false, code: "unauthorized" };

  // RLS: only the owner's project is found
  const { data, error } = await supabase
    .from("projects")
    .select("id, face_track_status, source_video_key")
    .eq("id", parsed.data)
    .maybeSingle();
  if (error) return { ok: false, code: "unknown" };
  if (!data?.source_video_key) return { ok: false, code: "not_found" };
  if (data.face_track_status === "ready" || data.face_track_status === "none") return { ok: true };

  try {
    await tasks.trigger("track-faces", { projectId: parsed.data });
    return { ok: true };
  } catch {
    return { ok: false, code: "unknown" };
  }
}
