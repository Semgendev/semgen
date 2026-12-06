"use server";

import { tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUserId } from "@/lib/supabase/session";

import {
  brollKey,
  brollMediaSchema,
  brollPlacementSchema,
  brollThumbKey,
  MAX_BROLL_MEDIA,
  MAX_BROLL_RUNS_PER_DAY,
  resolveBroll,
  sanitizePlacements,
  sniffBrollType,
  type Broll,
  type BrollMedia,
} from "./plan";
import { signBrollUrls, type BrollUrls } from "./urls";

// The b-roll of a project. Users cannot write projects directly (column grant): everything goes
// through here, checked. The files themselves are uploaded by the browser into the user's own
// folder of the private bucket (storage RLS), then registered here once their real type is checked.

type Failure = { ok: false; code: "invalid" | "unauthorized" | "not_found" | "limit" | "unknown" };

// a "placing" older than this was cut off: it can be asked again
const PLACING_STALE_MS = 10 * 60 * 1000;

async function ownedProject(
  projectId: string,
): Promise<
  { ok: true; userId: string; broll: Broll; durationMs: number; updatedAt: string | null } | Failure
> {
  if (!z.uuid().safeParse(projectId).success) return { ok: false, code: "invalid" };
  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false, code: "unauthorized" };
  // RLS: only the owner's project is found
  const { data, error } = await supabase
    .from("projects")
    .select("broll, duration_s, updated_at")
    .eq("id", projectId)
    .maybeSingle();
  if (error) return { ok: false, code: "unknown" };
  if (!data) return { ok: false, code: "not_found" };
  const row = z
    .object({
      broll: z.unknown(),
      duration_s: z.number().nullable(),
      updated_at: z.string().nullable(),
    })
    .parse(data);
  return {
    ok: true,
    userId,
    broll: resolveBroll(row.broll),
    durationMs: Math.round((row.duration_s ?? 0) * 1000),
    updatedAt: row.updated_at,
  };
}

async function save(projectId: string, userId: string, broll: Broll): Promise<boolean> {
  const { error } = await createSupabaseAdminClient()
    .from("projects")
    .update({ broll })
    .eq("id", projectId)
    .eq("user_id", userId);
  return !error;
}

// The first bytes of an uploaded file, to check what it really is.
async function firstBytes(key: string): Promise<Uint8Array | null> {
  const { data } = await createSupabaseAdminClient()
    .storage.from("videos")
    .createSignedUrl(key, 60);
  if (!data) return null;
  try {
    const response = await fetch(data.signedUrl, {
      headers: { range: "bytes=0-63" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer()).subarray(0, 64);
  } catch {
    return null;
  }
}

async function removeFiles(userId: string, projectId: string, media: BrollMedia): Promise<void> {
  await createSupabaseAdminClient()
    .storage.from("videos")
    .remove([brollKey(userId, projectId, media), brollThumbKey(userId, projectId, media.id)]);
}

export type AddBrollResult = { ok: true; broll: Broll; urls: BrollUrls } | Failure;

// Registers a photo or a clip the browser has just uploaded (and its small preview).
export async function addBrollMedia(projectId: string, media: unknown): Promise<AddBrollResult> {
  const parsed = brollMediaSchema.safeParse(media);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const project = await ownedProject(projectId);
  if (!project.ok) return project;
  const item = parsed.data;
  const { userId, broll } = project;
  if (broll.media.some((one) => one.id === item.id)) return { ok: false, code: "invalid" };
  if (broll.media.length >= MAX_BROLL_MEDIA) {
    await removeFiles(userId, projectId, item);
    return { ok: false, code: "limit" };
  }
  // the real type, from the file's first bytes: anything else is removed at once
  const bytes = await firstBytes(brollKey(userId, projectId, item));
  if (!bytes || sniffBrollType(bytes) !== item.kind) {
    await removeFiles(userId, projectId, item);
    return { ok: false, code: "invalid" };
  }
  const next: Broll = { ...broll, media: [...broll.media, item] };
  if (!(await save(projectId, userId, next))) return { ok: false, code: "unknown" };
  const urls = await signBrollUrls(createSupabaseAdminClient(), userId, projectId, next.media);
  return { ok: true, broll: next, urls };
}

export type BrollResult = { ok: true; broll: Broll } | Failure;

export async function removeBrollMedia(projectId: string, mediaId: string): Promise<BrollResult> {
  const project = await ownedProject(projectId);
  if (!project.ok) return project;
  const { userId, broll } = project;
  const item = broll.media.find((one) => one.id === mediaId);
  if (!item) return { ok: false, code: "not_found" };
  const next: Broll = {
    ...broll,
    media: broll.media.filter((one) => one.id !== mediaId),
    placements: broll.placements.filter((one) => one.media !== mediaId),
  };
  if (!(await save(projectId, userId, next))) return { ok: false, code: "unknown" };
  await removeFiles(userId, projectId, item);
  return { ok: true, broll: next };
}

// The placements changed by hand (layout, moved, removed, added).
export async function setBrollPlacements(
  projectId: string,
  placements: unknown,
): Promise<BrollResult> {
  const parsed = z.array(brollPlacementSchema).max(100).safeParse(placements);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const project = await ownedProject(projectId);
  if (!project.ok) return project;
  const { userId, broll, durationMs } = project;
  const next: Broll = {
    ...broll,
    placements: sanitizePlacements(parsed.data, broll.media, durationMs),
  };
  if (!(await save(projectId, userId, next))) return { ok: false, code: "unknown" };
  return { ok: true, broll: next };
}

// Asks Claude to place the b-roll (Trigger.dev task place-broll). Free, but limited per day.
export async function requestBrollPlacement(projectId: string): Promise<BrollResult> {
  const project = await ownedProject(projectId);
  if (!project.ok) return project;
  const { userId, broll, updatedAt } = project;
  if (broll.media.length === 0) return { ok: false, code: "invalid" };
  const now = Date.now();
  const running =
    broll.status === "placing" &&
    updatedAt !== null &&
    now - new Date(updatedAt).getTime() < PLACING_STALE_MS;
  if (running) return { ok: true, broll };
  const runs = (broll.runs ?? []).filter((at) => now - new Date(at).getTime() < 24 * 3600 * 1000);
  if (runs.length >= MAX_BROLL_RUNS_PER_DAY) return { ok: false, code: "limit" };
  const next: Broll = { ...broll, status: "placing", runs: [...runs, new Date(now).toISOString()] };
  if (!(await save(projectId, userId, next))) return { ok: false, code: "unknown" };
  try {
    await tasks.trigger("place-broll", { projectId });
  } catch {
    await save(projectId, userId, { ...next, status: "failed" });
    return { ok: false, code: "unknown" };
  }
  return { ok: true, broll: next };
}
