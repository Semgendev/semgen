// A preview "processing" for longer than this was cut off (crash, timeout, deploy): it can restart.
export const PREVIEW_STALE_MS = 20 * 60 * 1000;

export function isPreviewStale(
  project: { preview_status: string; updated_at?: string | null | undefined },
  now: number = Date.now(),
): boolean {
  if (project.preview_status !== "processing" || !project.updated_at) return false;
  return now - new Date(project.updated_at).getTime() > PREVIEW_STALE_MS;
}
