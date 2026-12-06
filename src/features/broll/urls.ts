import type { SupabaseClient } from "@supabase/supabase-js";

import { brollKey, brollThumbKey, type BrollMedia } from "./plan";

// Server only. Short-lived links to a project's b-roll files (private bucket): the file itself for
// the video, its small preview for the lists.
export type BrollUrls = Record<string, { src: string; thumb: string | null }>;

export const BROLL_URL_SECONDS = 6 * 60 * 60;

export async function signBrollUrls(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  media: readonly BrollMedia[],
  seconds = BROLL_URL_SECONDS,
): Promise<BrollUrls> {
  if (media.length === 0) return {};
  const keys = media.flatMap((one) => [
    brollKey(userId, projectId, one),
    brollThumbKey(userId, projectId, one.id),
  ]);
  const { data } = await supabase.storage.from("videos").createSignedUrls(keys, seconds);
  const byPath = new Map((data ?? []).map((row) => [row.path, row.signedUrl]));
  const urls: BrollUrls = {};
  for (const one of media) {
    const src = byPath.get(brollKey(userId, projectId, one));
    if (!src) continue;
    urls[one.id] = { src, thumb: byPath.get(brollThumbKey(userId, projectId, one.id)) ?? null };
  }
  return urls;
}
