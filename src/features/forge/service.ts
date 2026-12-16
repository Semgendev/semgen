import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { layoutNarration } from "./pacing";
import {
  approvedScriptSchema,
  assetAnalysisSchema,
  audioChoiceSchema,
  combinedAnalysisSchema,
  narrationSchema,
  productionSchema,
  referenceAnalysisSchema,
  referenceMetadataSchema,
  resolveScripts,
  resolveSettings,
  RIGHTS,
  subtitlesSchema,
  voiceSettingsSchema,
} from "./schemas";

// Everything the ClipForge workspace shows, read as the user (RLS), with short signed links.

const SIGNED_S = 60 * 60;

async function sign(supabase: SupabaseClient, bucket: string, keys: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (keys.length === 0) return map;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(keys, SIGNED_S);
  (data ?? []).forEach((entry, index) => {
    if (entry.signedUrl) map.set(keys[index]!, entry.signedUrl);
  });
  return map;
}

const jobRowSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  status: z.enum(["queued", "running", "succeeded", "failed", "cancelled"]),
  progress: z.number(),
  error_code: z.string().nullable(),
  created_at: z.string(),
});

export async function getForgeWorkspace(supabase: SupabaseClient, projectId: string) {
  const [{ data: project }, { data: forge }, { data: referenceRows }, { data: assetRows }, { data: jobRows }] =
    await Promise.all([
      supabase.from("projects").select("id, title, kind, created_at").eq("id", projectId).maybeSingle(),
      supabase.from("forge_projects").select("*").eq("project_id", projectId).maybeSingle(),
      supabase.from("forge_references").select("*").eq("project_id", projectId).order("position"),
      supabase.from("forge_assets").select("*").eq("project_id", projectId).order("created_at"),
      supabase
        .from("jobs")
        .select("id, type, status, progress, error_code, created_at")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
  if (!project || project.kind !== "forge" || !forge) return null;

  const references = (referenceRows ?? []).map((row) => ({
    id: String(row.id),
    position: Number(row.position),
    source: String(row.source) as "youtube" | "tiktok" | "upload" | "link",
    url: (row.url as string | null) ?? null,
    storageKey: (row.storage_key as string | null) ?? null,
    title: (row.title as string | null) ?? null,
    thumbnailUrl: (row.thumbnail_url as string | null) ?? null,
    status: String(row.status) as "pending" | "analyzing" | "done" | "failed",
    errorCode: (row.error_code as string | null) ?? null,
    metadata: referenceMetadataSchema.catch({}).parse(row.metadata ?? {}),
    analysis: referenceAnalysisSchema.safeParse(row.analysis).data ?? null,
  }));
  const assets = (assetRows ?? []).map((row) => ({
    id: String(row.id),
    kind: String(row.kind) as "video" | "music" | "sfx",
    origin: String(row.origin),
    rights: z.enum(RIGHTS).catch("uncertain").parse(row.rights),
    license: (row.license as string | null) ?? null,
    attribution: (row.attribution as string | null) ?? null,
    title: (row.title as string | null) ?? null,
    storageKey: (row.storage_key as string | null) ?? null,
    url: (row.url as string | null) ?? null,
    status: String(row.status),
    analysis: assetAnalysisSchema.safeParse(row.analysis).data ?? null,
  }));

  // the latest job of each kind
  const jobs: Record<string, z.infer<typeof jobRowSchema>> = {};
  for (const row of jobRows ?? []) {
    const job = jobRowSchema.safeParse(row);
    if (job.success && !jobs[job.data.type]) jobs[job.data.type] = job.data;
  }

  const narration = narrationSchema.safeParse(forge.narration).data ?? null;
  const savedProduction = productionSchema.safeParse(forge.production ?? {}).data ?? productionSchema.parse({});
  // A worker that died mid-render leaves "running" behind while its job is already failed (and
  // refunded): show it as failed so the edit can be started again.
  const produceJob = jobs.forge_produce;
  const production =
    savedProduction.status === "running" && (!produceJob || produceJob.status === "failed" || produceJob.status === "cancelled")
      ? { ...savedProduction, status: "failed" as const, errorCode: produceJob?.error_code ?? "crashed" }
      : savedProduction;
  const outputProjectId = (forge.output_project_id as string | null) ?? null;

  // signed links: frames of the report, uploaded videos, narration parts, the finished video
  const frameKeys = references.flatMap((reference) => (reference.metadata.frames ?? []).map((frame) => frame.key));
  const videoKeys = [
    ...references.flatMap((reference) => (reference.storageKey ? [reference.storageKey] : [])),
    ...assets.flatMap((asset) => (asset.kind === "video" && asset.storageKey ? [asset.storageKey] : [])),
  ];
  let outputVideoKey: string | null = null;
  if (outputProjectId) {
    const { data: output } = await supabase
      .from("projects")
      .select("source_video_key, preview_video_key, preview_status, status")
      .eq("id", outputProjectId)
      .maybeSingle();
    outputVideoKey =
      (output?.preview_status === "ready" ? (output.preview_video_key as string | null) : null) ??
      (output?.source_video_key as string | null) ??
      null;
  }
  const [frameUrls, videoUrls, voiceUrls] = await Promise.all([
    sign(supabase, "forge-media", frameKeys),
    sign(supabase, "videos", [...videoKeys, ...(outputVideoKey ? [outputVideoKey] : [])]),
    sign(supabase, "forge-media", narration ? narration.sections.map((section) => section.key) : []),
  ]);

  return {
    project: { id: String(project.id), title: String(project.title) },
    step: Number(forge.step),
    settings: resolveSettings(forge.settings),
    analysis: combinedAnalysisSchema.safeParse(forge.analysis).data ?? null,
    scripts: resolveScripts(forge.scripts),
    approved: approvedScriptSchema.safeParse(forge.approved_script).data ?? null,
    subtitles: subtitlesSchema.parse(forge.subtitles ?? {}),
    voice: voiceSettingsSchema.parse(forge.voice ?? {}),
    audio: audioChoiceSchema.parse(forge.audio ?? {}),
    narration: narration
      ? {
          ...narration,
          totalMs: layoutNarration(narration).totalMs,
          urls: Object.fromEntries(narration.sections.map((section) => [section.beatId, voiceUrls.get(section.key) ?? null])),
        }
      : null,
    production,
    outputProjectId,
    outputVideoUrl: outputVideoKey ? (videoUrls.get(outputVideoKey) ?? null) : null,
    references: references.map((reference) => ({
      ...reference,
      videoUrl: reference.storageKey ? (videoUrls.get(reference.storageKey) ?? null) : null,
      frames: (reference.metadata.frames ?? []).map((frame) => ({ at: frame.at, url: frameUrls.get(frame.key) ?? null })),
    })),
    assets: assets.map((asset) => ({
      ...asset,
      videoUrl: asset.storageKey ? (videoUrls.get(asset.storageKey) ?? null) : null,
    })),
    jobs,
  };
}

export type ForgeWorkspace = NonNullable<Awaited<ReturnType<typeof getForgeWorkspace>>>;

export async function listForgeProjects(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("projects")
    .select("id, title, created_at, updated_at, forge_projects(step, approved_script, output_project_id)")
    .eq("kind", "forge")
    .order("updated_at", { ascending: false })
    .limit(60);
  return (data ?? []).map((row) => {
    const forge = Array.isArray(row.forge_projects) ? row.forge_projects[0] : row.forge_projects;
    return {
      id: String(row.id),
      title: String(row.title),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      step: Number((forge as { step?: number } | null)?.step ?? 1),
      approved: !!(forge as { approved_script?: unknown } | null)?.approved_script,
      produced: !!(forge as { output_project_id?: string | null } | null)?.output_project_id,
    };
  });
}
