"use server";

import { tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { languageCodeSchema } from "../transcription/types";
import { MAX_TARGET_LANGUAGES } from "./logic";

const inputSchema = z.object({
  projectId: z.uuid(),
  languages: z.array(languageCodeSchema).min(1).max(MAX_TARGET_LANGUAGES),
});

export type StartTranslationResult =
  | { ok: true; jobId: string }
  | {
      ok: false;
      code:
        | "invalid"
        | "unauthorized"
        | "no_transcript"
        | "same_language"
        | "already_running"
        | "limit"
        | "unknown";
    };

export async function startTranslation(
  projectId: string,
  languages: string[],
): Promise<StartTranslationResult> {
  const parsed = inputSchema.safeParse({ projectId, languages });
  if (!parsed.success) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, code: "unauthorized" };

  // Runs as the user: ownership, languages and "one job at a time" are enforced in Postgres.
  const { data: jobId, error } = await supabase.rpc("request_translation", {
    p_project_id: parsed.data.projectId,
    p_languages: parsed.data.languages,
  });
  if (error) {
    const message = error.message;
    if (message.includes("job_already_running")) return { ok: false, code: "already_running" };
    if (message.includes("no_transcript")) return { ok: false, code: "no_transcript" };
    if (message.includes("same_language")) return { ok: false, code: "same_language" };
    if (message.includes("translate_limit")) return { ok: false, code: "limit" };
    if (message.includes("invalid_languages")) return { ok: false, code: "invalid" };
    return { ok: false, code: "unknown" };
  }
  const job = z.uuid().parse(jobId);

  try {
    await tasks.trigger("translate-project", { jobId: job });
    return { ok: true, jobId: job };
  } catch {
    // The worker never started: release the job so the user can try again (no credits were taken).
    await createSupabaseAdminClient()
      .from("jobs")
      .update({
        status: "failed",
        error_code: "queue_unavailable",
        finished_at: new Date().toISOString(),
      })
      .eq("id", job);
    return { ok: false, code: "unknown" };
  }
}
