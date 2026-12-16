"use server";

import { tasks } from "@trigger.dev/sdk";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { ElevenLabsError, listVoices, type VoiceOption } from "@/lib/elevenlabs";
import { getSound, searchSounds, type SoundResult } from "@/lib/freesound";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { classifyLink, fetchOembed } from "./links";
import { countWords, estimateSeconds } from "./pacing";
import { REWRITE_MODES } from "./prompts";
import {
  audioChoiceSchema,
  beatSchema,
  FORGE_LANGUAGES,
  forgeSettingsSchema,
  resolveScripts,
  resolveSettings,
  subtitlesSchema,
  voiceSettingsSchema,
  type ScriptVersion,
} from "./schemas";

// ClipForge server actions: every input checked here (Zod), ownership enforced by RLS or by the
// security-definer functions of supabase/migrations/20261216120000_forge.sql.

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; code: string };

const id = z.uuid();

async function signedIn() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

function codeOf(message: string, known: readonly string[]): string {
  return known.find((code) => message.includes(code)) ?? "unknown";
}

// The project must belong to the user (read through RLS)
async function ownForge(projectId: string) {
  const { supabase, user } = await signedIn();
  if (!user || !id.safeParse(projectId).success) return null;
  const { data } = await supabase
    .from("forge_projects")
    .select("project_id, settings, scripts, voice")
    .eq("project_id", projectId)
    .maybeSingle();
  return data ? { supabase, user, forge: data } : null;
}

export async function createForgeProject(name: string): Promise<ActionResult<{ projectId: string }>> {
  const parsed = z.string().trim().min(1).max(120).safeParse(name);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  const { data, error } = await supabase.rpc("create_forge_project", { p_name: parsed.data });
  if (error) return { ok: false, code: codeOf(error.message, ["daily_limit", "invalid_name"]) };
  return { ok: true, data: { projectId: z.uuid().parse(data) } };
}

export async function duplicateForgeProject(projectId: string): Promise<ActionResult<{ projectId: string }>> {
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const { data: project } = await owned.supabase.from("projects").select("title").eq("id", projectId).single();
  const created = await createForgeProject(`${String(project?.title ?? "ClipForge").slice(0, 110)} (2)`);
  if (!created.ok) return created;
  const admin = createSupabaseAdminClient();
  const { data: source } = await admin
    .from("forge_projects")
    .select("settings, analysis, scripts, approved_script, subtitles, voice, audio")
    .eq("project_id", projectId)
    .single();
  if (source) {
    await admin.from("forge_projects").update({ ...source, step: 1 }).eq("project_id", created.data.projectId);
  }
  // analysed links come along (uploaded files stay with their own project)
  const { data: references } = await admin
    .from("forge_references")
    .select("position, source, url, title, thumbnail_url, metadata, status, analysis")
    .eq("project_id", projectId)
    .neq("source", "upload");
  if (references && references.length > 0) {
    await admin.from("forge_references").insert(
      references.map((reference) => ({
        ...reference,
        project_id: created.data.projectId,
        user_id: owned.user.id,
      })),
    );
  }
  return created;
}

// ---------------------------------------------------------------------------
// References and footage
// ---------------------------------------------------------------------------

export async function addReferenceLink(projectId: string, url: string): Promise<ActionResult> {
  const link = classifyLink(z.string().max(2048).catch("").parse(url));
  if (!link) return { ok: false, code: "unsupported_link" };
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const meta = await fetchOembed(link.kind, link.url);
  const { error } = await owned.supabase.rpc("add_forge_reference", {
    p_project_id: projectId,
    p_source: link.kind,
    p_url: link.url,
    p_storage_key: null,
    p_title: meta?.title ?? null,
    p_thumbnail_url: meta?.thumbnail ?? null,
  });
  if (error) return { ok: false, code: codeOf(error.message, ["too_many_references", "invalid_url"]) };
  revalidatePath("/[locale]/forge/[id]", "page");
  return { ok: true, data: undefined };
}

export async function registerUpload(
  projectId: string,
  storageKey: string,
  title: string,
  role: "reference" | "asset",
): Promise<ActionResult> {
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const key = z.string().max(400).safeParse(storageKey);
  if (!key.success) return { ok: false, code: "invalid" };
  const name = z.string().max(300).catch("video").parse(title);
  const { error } =
    role === "reference"
      ? await owned.supabase.rpc("add_forge_reference", {
          p_project_id: projectId,
          p_source: "upload",
          p_url: null,
          p_storage_key: key.data,
          p_title: name,
          p_thumbnail_url: null,
        })
      : await owned.supabase.rpc("add_forge_upload_asset", {
          p_project_id: projectId,
          p_storage_key: key.data,
          p_title: name,
        });
  if (error) {
    return { ok: false, code: codeOf(error.message, ["too_many_references", "too_many_assets", "upload_not_found"]) };
  }
  return { ok: true, data: undefined };
}

export async function removeReference(referenceId: string): Promise<ActionResult> {
  if (!id.safeParse(referenceId).success) return { ok: false, code: "invalid" };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  const { data } = await supabase.from("forge_references").delete().eq("id", referenceId).select("storage_key").maybeSingle();
  if (data?.storage_key) await supabase.storage.from("videos").remove([String(data.storage_key)]);
  return { ok: true, data: undefined };
}

export async function removeAsset(assetId: string): Promise<ActionResult> {
  if (!id.safeParse(assetId).success) return { ok: false, code: "invalid" };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  const { data } = await supabase
    .from("forge_assets")
    .delete()
    .eq("id", assetId)
    .select("storage_key, origin")
    .maybeSingle();
  if (data?.storage_key && data.origin === "upload") {
    await supabase.storage.from("videos").remove([String(data.storage_key)]);
  }
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Choices saved by the user
// ---------------------------------------------------------------------------

async function updateForge(projectId: string, fields: Record<string, unknown>): Promise<ActionResult> {
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const { error } = await owned.supabase.from("forge_projects").update(fields).eq("project_id", projectId);
  return error ? { ok: false, code: "unknown" } : { ok: true, data: undefined };
}

export async function saveSettings(projectId: string, settings: unknown): Promise<ActionResult> {
  const parsed = forgeSettingsSchema.safeParse(settings);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return updateForge(projectId, { settings: parsed.data });
}

export async function saveStep(projectId: string, step: number): Promise<ActionResult> {
  const parsed = z.number().int().min(1).max(9).safeParse(step);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return updateForge(projectId, { step: parsed.data });
}

export async function saveSubtitles(projectId: string, subtitles: unknown): Promise<ActionResult> {
  const parsed = subtitlesSchema.safeParse(subtitles);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return updateForge(projectId, { subtitles: parsed.data });
}

export async function saveVoice(projectId: string, voice: unknown): Promise<ActionResult> {
  const parsed = voiceSettingsSchema.safeParse(voice);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return updateForge(projectId, { voice: parsed.data });
}

export async function saveAudio(projectId: string, audio: unknown): Promise<ActionResult> {
  const parsed = audioChoiceSchema.safeParse(audio);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return updateForge(projectId, { audio: parsed.data });
}

// The user's hand edits become a new version (the AI's versions are never overwritten).
export async function saveScriptEdit(
  projectId: string,
  baseVersionId: string,
  beats: unknown,
): Promise<ActionResult<{ versionId: string }>> {
  const parsed = z.array(beatSchema).min(1).max(40).safeParse(beats);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const versions = resolveScripts(owned.forge.scripts);
  const base = versions.find((version) => version.id === baseVersionId);
  const settings = resolveSettings(owned.forge.settings);
  const voice = voiceSettingsSchema.parse(owned.forge.voice ?? {});
  const version: ScriptVersion = {
    id: `v${Date.now().toString(36)}e`,
    createdAt: new Date().toISOString(),
    origin: "edit",
    title: base?.title ?? "",
    hookAlternatives: base?.hookAlternatives ?? [],
    beats: parsed.data,
    wordCount: parsed.data.reduce((sum, beat) => sum + countWords(beat.text), 0),
    estimatedS: estimateSeconds(parsed.data, settings.language, voice.speed),
    evaluation: null,
  };
  await createSupabaseAdminClient()
    .from("forge_projects")
    .update({ scripts: [version, ...versions].slice(0, 20) })
    .eq("project_id", projectId);
  return { ok: true, data: { versionId: version.id } };
}

export async function approveScript(projectId: string, versionId: string): Promise<ActionResult> {
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const version = resolveScripts(owned.forge.scripts).find((one) => one.id === versionId);
  if (!version) return { ok: false, code: "not_found" };
  return updateForge(projectId, {
    approved_script: { versionId: version.id, approvedAt: new Date().toISOString(), beats: version.beats },
  });
}

export async function unapproveScript(projectId: string): Promise<ActionResult> {
  return updateForge(projectId, { approved_script: null });
}

// ---------------------------------------------------------------------------
// Background jobs
// ---------------------------------------------------------------------------

const JOB_TASKS = {
  forge_analyze: "forge-analyze",
  forge_script: "forge-script",
  forge_voice: "forge-voice",
  forge_produce: "forge-produce",
} as const;

const jobOptionsSchemas = {
  forge_analyze: z.object({}),
  forge_script: z.object({
    mode: z.enum(["draft", "custom", "grade", ...REWRITE_MODES]),
    baseVersionId: z.string().max(40).optional(),
    note: z.string().max(1500).optional(),
    customText: z.string().max(8000).optional(),
    explainIn: z.enum(["French", "English"]).optional(),
  }),
  forge_voice: z.object({ beatIds: z.array(z.string().max(40)).max(40).optional() }),
  forge_produce: z.object({}),
} as const;

export async function startForgeJob(
  projectId: string,
  type: keyof typeof JOB_TASKS,
  options: unknown = {},
): Promise<ActionResult<{ jobId: string }>> {
  if (!(type in JOB_TASKS)) return { ok: false, code: "invalid" };
  const parsed = jobOptionsSchemas[type].safeParse(options);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  const { data, error } = await supabase.rpc("request_forge_job", {
    p_project_id: projectId,
    p_type: type,
    p_options: parsed.data,
  });
  if (error) return { ok: false, code: codeOf(error.message, ["job_already_running", "daily_limit", "project_not_found"]) };
  const jobId = z.uuid().parse(data);
  try {
    await tasks.trigger(JOB_TASKS[type], { jobId });
    return { ok: true, data: { jobId } };
  } catch {
    await createSupabaseAdminClient()
      .from("jobs")
      .update({ status: "failed", error_code: "queue_unavailable", finished_at: new Date().toISOString() })
      .eq("id", jobId);
    return { ok: false, code: "queue_unavailable" };
  }
}

// ---------------------------------------------------------------------------
// Voices and sounds (the provider keys stay on the server)
// ---------------------------------------------------------------------------

export async function fetchVoices(language: string): Promise<ActionResult<VoiceOption[]>> {
  const parsed = z.enum(FORGE_LANGUAGES).safeParse(language);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  try {
    return { ok: true, data: await listVoices(parsed.data) };
  } catch (caught) {
    return { ok: false, code: caught instanceof ElevenLabsError && caught.status === 401 ? "voice_auth" : "voice_unavailable" };
  }
}

export async function findSounds(query: string, kind: "music" | "sfx"): Promise<ActionResult<SoundResult[]>> {
  const parsed = z.object({ query: z.string().trim().min(1).max(120), kind: z.enum(["music", "sfx"]) }).safeParse({ query, kind });
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { user } = await signedIn();
  if (!user) return { ok: false, code: "unauthorized" };
  try {
    return { ok: true, data: await searchSounds(parsed.data) };
  } catch {
    return { ok: false, code: "sounds_unavailable" };
  }
}

// A Freesound track as the project's music: its licence is checked again on the server.
export async function chooseMusic(projectId: string, soundId: number): Promise<ActionResult<{ assetId: string }>> {
  const owned = await ownForge(projectId);
  if (!owned) return { ok: false, code: "not_found" };
  const sound = await getSound(soundId);
  if (!sound) return { ok: false, code: "license_refused" };
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("forge_assets")
    .insert({
      project_id: projectId,
      user_id: owned.user.id,
      kind: "music",
      origin: "library",
      rights: sound.license.rights,
      license: sound.license.label,
      attribution: `"${sound.title}" by ${sound.author} — ${sound.pageUrl} (${sound.license.url})`.slice(0, 500),
      title: sound.title,
      url: sound.previewUrl,
      metadata: { durationS: sound.durationS, freesoundId: sound.id, licenseUrl: sound.license.url },
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, code: "unknown" };
  const assetId = z.uuid().parse(data.id);
  const { data: current } = await owned.supabase.from("forge_projects").select("audio").eq("project_id", projectId).single();
  const audio = audioChoiceSchema.parse(current?.audio ?? {});
  await updateForge(projectId, { audio: { ...audio, musicAssetId: assetId } });
  return { ok: true, data: { assetId } };
}
