import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { deleteWorkingCopy } from "@/lib/aws/working-copy-storage";

import { projectIdSchema, projectTitleSchema } from "./schemas";

export const projectStatusSchema = z.enum([
  "uploading",
  "uploaded",
  "processing",
  "ready",
  "failed",
]);

export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const previewStatusSchema = z.enum(["pending", "processing", "ready", "failed"]);

export type PreviewStatus = z.infer<typeof previewStatusSchema>;

export const projectSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: projectStatusSchema,
  source_video_key: z.string().nullable(),
  preview_status: previewStatusSchema,
  preview_video_key: z.string().nullable(),
  source_size_bytes: z.number().nullable(),
  duration_s: z.number().nullable(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  detected_language: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string().nullable().optional(),
  // validated by features/captions/project-style.ts when used
  caption_style: z.unknown().optional(),
  edit_plan: z.unknown().optional(),
  // validated by features/reframe/track.ts when used
  face_track: z.unknown().optional(),
  face_track_status: z.enum(["processing", "ready", "none", "failed"]).nullable().optional(),
  // validated by features/captions/readable.ts when used
  scene_luma: z.unknown().optional(),
  // validated by features/broll/plan.ts when used
  broll: z.unknown().optional(),
  // "clips" = a clipping request (features/clips), no video of its own
  kind: z.enum(["video", "clips", "forge"]).catch("video").optional(),
  // validated by features/clips/plan.ts when used
  clipping: z.unknown().optional(),
  // the clipping request this project was cut from
  clip_of: z.uuid().nullable().optional(),
});

export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const PROJECT_LIST_COLUMNS =
  "id, title, status, source_video_key, preview_status, preview_video_key, source_size_bytes, duration_s, width, height, detected_language, created_at, updated_at, caption_style, kind, clipping, clip_of";
// one project page also reads its auto-edit and its auto-reframe path (never for the whole list)
const PROJECT_COLUMNS = `${PROJECT_LIST_COLUMNS}, edit_plan, face_track, face_track_status, scene_luma, broll`;

const SIGNED_URL_SECONDS = 60 * 60;

export function parseProjects(rows: unknown): ProjectSummary[] {
  return z.array(projectSummarySchema).parse(rows);
}

export async function listProjects(supabase: SupabaseClient, limit = 100) {
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return parseProjects(data);
}

export async function getProject(supabase: SupabaseClient, projectId: string) {
  const id = projectIdSchema.safeParse(projectId);
  if (!id.success) return null;

  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  return data ? projectSummarySchema.parse(data) : null;
}

// Short-lived read links for the private bucket, one per project whose browser-safe preview is
// ready. The original file is never played in the browser (it may be HEVC, HDR, .mov...).
export async function getVideoUrls(
  supabase: SupabaseClient,
  projects: ProjectSummary[],
): Promise<Record<string, string>> {
  const playable = projects.filter(
    (project) => project.preview_status === "ready" && project.preview_video_key,
  );
  if (playable.length === 0) return {};

  const { data, error } = await supabase.storage.from("videos").createSignedUrls(
    playable.map((project) => project.preview_video_key as string),
    SIGNED_URL_SECONDS,
  );
  if (error || !data) return {};

  const urls: Record<string, string> = {};
  playable.forEach((project, index) => {
    const signed = data[index]?.signedUrl;
    if (signed) urls[project.id] = signed;
  });
  return urls;
}

export type MutationResult =
  { ok: true } | { ok: false; code: "invalid" | "not_found" | "unknown" };

export async function renameProject(
  supabase: SupabaseClient,
  projectId: string,
  title: string,
): Promise<MutationResult> {
  const id = projectIdSchema.safeParse(projectId);
  const parsedTitle = projectTitleSchema.safeParse(title);
  if (!id.success || !parsedTitle.success) return { ok: false, code: "invalid" };

  const { data, error } = await supabase
    .from("projects")
    .update({ title: parsedTitle.data })
    .eq("id", id.data)
    .select("id");
  if (error) return { ok: false, code: "unknown" };
  return data.length === 0 ? { ok: false, code: "not_found" } : { ok: true };
}

// Removes the video files first, then the row: a failed storage call leaves the project intact.
export async function deleteProjectWithFiles(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
): Promise<MutationResult> {
  const id = projectIdSchema.safeParse(projectId);
  if (!id.success) return { ok: false, code: "invalid" };

  // The working copy lives on S3: removed first, like the Storage files.
  const { data: owned } = await supabase
    .from("projects")
    .select("working_video_key")
    .eq("id", id.data)
    .maybeSingle();
  if (owned?.working_video_key) {
    try {
      await deleteWorkingCopy(String(owned.working_video_key));
    } catch {
      return { ok: false, code: "unknown" };
    }
  }

  const folder = `${userId}/${id.data}`;
  const { data: files, error: listError } = await supabase.storage.from("videos").list(folder);
  if (listError) return { ok: false, code: "unknown" };

  // the b-roll photos and clips sit one folder down (list is not recursive)
  const { data: brollFiles } = await supabase.storage.from("videos").list(`${folder}/broll`, {
    limit: 1000,
  });
  const paths = [
    ...files.filter((file) => file.id !== null).map((file) => `${folder}/${file.name}`),
    ...(brollFiles ?? []).map((file) => `${folder}/broll/${file.name}`),
  ];
  if (paths.length > 0) {
    const { error: removeError } = await supabase.storage.from("videos").remove(paths);
    if (removeError) return { ok: false, code: "unknown" };
  }

  const { data, error } = await supabase.from("projects").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, code: "unknown" };
  return data.length === 0 ? { ok: false, code: "not_found" } : { ok: true };
}
