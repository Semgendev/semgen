"use server";

import { tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUserId } from "@/lib/supabase/session";

import { isValidDraft, MAX_WORDS } from "./edit";
import {
  languageCodeSchema,
  transcriptSegmentSchema,
  transcriptWordSchema,
  type TranscriptSegment,
  type TranscriptWord,
} from "./types";

// The user's own track: the original (language null) or the translation into that language.
function ownTrack(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  projectId: string,
  language: string | null,
) {
  const query = supabase.from("transcripts").select("id").eq("project_id", projectId);
  return (
    language === null
      ? query.eq("is_original", true)
      : query.eq("is_original", false).eq("language", language)
  ).maybeSingle();
}

const saveSchema = z.object({
  projectId: z.uuid(),
  // null: the original transcript; a code: that translation of it
  language: languageCodeSchema.nullable(),
  words: z.array(transcriptWordSchema).min(1).max(MAX_WORDS),
  segments: z.array(transcriptSegmentSchema).min(1).max(MAX_WORDS),
});

export type SaveTranscriptResult =
  { ok: true } | { ok: false; code: "invalid" | "unauthorized" | "not_found" | "unknown" };

// Users can only read transcripts (RLS), so edits go through the server, which checks ownership first.
export async function saveTranscript(
  projectId: string,
  words: unknown,
  segments: unknown,
  language: string | null = null,
): Promise<SaveTranscriptResult> {
  const parsed = saveSchema.safeParse({ projectId, words, segments, language });
  if (!parsed.success || !isValidDraft(parsed.data)) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false, code: "unauthorized" };

  // Read as the user: RLS returns the row only if it belongs to them.
  const { data: owned, error: readError } = await ownTrack(
    supabase,
    parsed.data.projectId,
    parsed.data.language,
  );
  if (readError) return { ok: false, code: "unknown" };
  if (!owned) return { ok: false, code: "not_found" };

  const admin = createSupabaseAdminClient();
  const text = parsed.data.words.map((word) => word.text).join(" ");

  // The first save keeps the provider's text aside; later saves never touch that copy. The
  // "is_edited" filter makes two saves racing on the first edit safe (the loser reads again).
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: row, error: rowError } = await admin
      .from("transcripts")
      .select("words, segments, is_edited")
      .eq("id", owned.id)
      .eq("user_id", userId)
      .single();
    if (rowError) return { ok: false, code: "unknown" };

    const { data: updated, error } = await admin
      .from("transcripts")
      .update({
        words: parsed.data.words,
        segments: parsed.data.segments,
        text,
        ...(row.is_edited
          ? {}
          : { original_words: row.words, original_segments: row.segments, is_edited: true }),
      })
      .eq("id", owned.id)
      .eq("user_id", userId)
      .eq("is_edited", row.is_edited)
      .select("id");
    if (error) return { ok: false, code: "unknown" };
    if (updated.length > 0) return { ok: true };
  }
  return { ok: false, code: "unknown" };
}

export type RevertTranscriptResult =
  | { ok: true; words: TranscriptWord[]; segments: TranscriptSegment[] }
  | { ok: false; code: "invalid" | "unauthorized" | "not_found" | "nothing_to_revert" | "unknown" };

// Puts the provider's original text back (the user's corrections are dropped, after a confirmation in the UI).
export async function revertTranscript(
  projectId: string,
  language: string | null = null,
): Promise<RevertTranscriptResult> {
  const parsedId = z.uuid().safeParse(projectId);
  const parsedLanguage = languageCodeSchema.nullable().safeParse(language);
  if (!parsedId.success || !parsedLanguage.success) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false, code: "unauthorized" };

  const { data: owned, error: readError } = await ownTrack(
    supabase,
    parsedId.data,
    parsedLanguage.data,
  );
  if (readError) return { ok: false, code: "unknown" };
  if (!owned) return { ok: false, code: "not_found" };

  const admin = createSupabaseAdminClient();
  const { data: row, error: rowError } = await admin
    .from("transcripts")
    .select("original_words, original_segments, is_edited")
    .eq("id", owned.id)
    .eq("user_id", userId)
    .single();
  if (rowError) return { ok: false, code: "unknown" };
  if (!row.is_edited) return { ok: false, code: "nothing_to_revert" };

  const original = z
    .object({
      words: z.array(transcriptWordSchema).min(1),
      segments: z.array(transcriptSegmentSchema).min(1),
    })
    .safeParse({ words: row.original_words, segments: row.original_segments });
  if (!original.success) return { ok: false, code: "unknown" };

  const { error } = await admin
    .from("transcripts")
    .update({
      words: original.data.words,
      segments: original.data.segments,
      text: original.data.words.map((word) => word.text).join(" "),
      original_words: null,
      original_segments: null,
      is_edited: false,
    })
    .eq("id", owned.id)
    .eq("user_id", userId);
  if (error) return { ok: false, code: "unknown" };
  return { ok: true, words: original.data.words, segments: original.data.segments };
}

const inputSchema = z.object({
  projectId: z.uuid(),
  language: languageCodeSchema.nullable(),
});

export type StartTranscriptionResult =
  | { ok: true; jobId: string }
  | {
      ok: false;
      code: "invalid" | "unauthorized" | "not_ready" | "already_running" | "unknown";
    };

export async function startTranscription(
  projectId: string,
  language: string | null,
): Promise<StartTranscriptionResult> {
  const parsed = inputSchema.safeParse({ projectId, language });
  if (!parsed.success) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, code: "unauthorized" };

  // Runs as the user: ownership, project state and "one job at a time" are enforced in Postgres.
  const { data: jobId, error } = await supabase.rpc("request_transcription", {
    p_project_id: parsed.data.projectId,
    p_language: parsed.data.language,
  });
  if (error) {
    if (error.message.includes("job_already_running"))
      return { ok: false, code: "already_running" };
    if (error.message.includes("project_not_ready")) return { ok: false, code: "not_ready" };
    return { ok: false, code: "unknown" };
  }
  const job = z.uuid().parse(jobId);

  try {
    await tasks.trigger("transcribe-project", { jobId: job });
    // The 1080p working copy the export will read; best effort, the export works without it.
    await tasks
      .trigger("create-working-copy", { projectId: parsed.data.projectId })
      .catch(() => undefined);
    // Where the person is, for the formats of another shape (auto-reframe); best effort too.
    await tasks.trigger("track-faces", { projectId: parsed.data.projectId }).catch(() => undefined);
    return { ok: true, jobId: job };
  } catch (cause) {
    // The worker never started: release the job so the user can try again (no credits were taken).
    const admin = createSupabaseAdminClient();
    await admin
      .from("jobs")
      .update({
        status: "failed",
        error_code: `queue_unavailable:${queueErrorDetail(cause)}`,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job);
    await admin.from("projects").update({ status: "uploaded" }).eq("id", parsed.data.projectId);
    return { ok: false, code: "unknown" };
  }
}

// Short, secret-free reason the queue refused the job: HTTP status (401 = wrong key) or error name.
function queueErrorDetail(cause: unknown): string {
  if (typeof cause === "object" && cause !== null && "status" in cause) {
    const status = (cause as { status: unknown }).status;
    if (typeof status === "number") return String(status);
  }
  const name = cause instanceof Error ? cause.name : "error";
  return name.replace(/[^a-z0-9_]/gi, "").slice(0, 30) || "error";
}

const keyWordsInputSchema = z.object({
  projectId: z.uuid(),
  language: languageCodeSchema.nullable(),
});

// Asks the AI for the key words of a track that has none yet (older transcripts, or a first try
// that failed). Free; the same version of a track is only sent once in 10 minutes, whatever the
// number of clicks or open tabs.
export async function startKeyWords(
  projectId: string,
  language: string | null,
): Promise<{ ok: boolean }> {
  const parsed = keyWordsInputSchema.safeParse({ projectId, language });
  if (!parsed.success) return { ok: false };
  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false };

  // RLS: only the user's own track is found
  const { data, error } = await supabase
    .from("transcripts")
    .select("id, updated_at")
    .eq("project_id", parsed.data.projectId)
    .match(
      parsed.data.language === null
        ? { is_original: true }
        : { is_original: false, language: parsed.data.language },
    )
    .maybeSingle();
  if (error || !data) return { ok: false };

  try {
    await tasks.trigger(
      "pick-key-words",
      { transcriptId: data.id },
      { idempotencyKey: `key-words-${data.id}-${data.updated_at}`, idempotencyKeyTTL: "10m" },
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// The key words of a track once the AI has marked them (indices in the words), or null while it
// has not. `count` = number of words, so the page only applies them to the same text.
export async function getKeyWords(
  projectId: string,
  language: string | null,
): Promise<{ keys: number[]; count: number } | null> {
  const parsed = keyWordsInputSchema.safeParse({ projectId, language });
  if (!parsed.success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await ownTrack(supabase, parsed.data.projectId, parsed.data.language);
  if (error || !data) return null;
  const { data: row } = await supabase
    .from("transcripts")
    .select("words")
    .eq("id", data.id)
    .maybeSingle();
  const words = z.array(transcriptWordSchema).safeParse(row?.words);
  if (!words.success || !words.data.some((word) => word.key !== undefined)) return null;
  const keys: number[] = [];
  words.data.forEach((word, index) => {
    if (word.key) keys.push(index);
  });
  return { keys, count: words.data.length };
}
