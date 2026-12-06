"use server";

import { tasks } from "@trigger.dev/sdk";
import { z } from "zod";

import { languageCodeSchema } from "@/features/transcription/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { clipRequestSchema, directDownloadUrl } from "./plan";

export type RequestClipsResult =
  | { ok: true; projectId: string }
  | {
      ok: false;
      code:
        | "invalid"
        | "unsupported_link"
        | "unauthorized"
        | "already_running"
        | "daily_limit"
        | "unknown";
    };

const inputSchema = clipRequestSchema.extend({
  title: z.string().trim().min(1).max(120),
  language: languageCodeSchema.nullable(),
});

// A clipping request: checked here (link supported, numbers in range), then in Postgres (owner,
// one at a time, 5 a day), then the make-clips task does the work. Credits are only taken by the
// task, once the video's real length is known.
export async function requestClips(input: unknown): Promise<RequestClipsResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  if (!directDownloadUrl(parsed.data.url)) return { ok: false, code: "unsupported_link" };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, code: "unauthorized" };

  const { data, error } = await supabase.rpc("request_clips", {
    p_title: parsed.data.title,
    p_url: parsed.data.url,
    p_count: parsed.data.count,
    p_length_s: parsed.data.lengthS,
    p_language: parsed.data.language,
  });
  if (error) {
    if (error.message.includes("job_already_running")) return { ok: false, code: "already_running" };
    if (error.message.includes("daily_limit")) return { ok: false, code: "daily_limit" };
    return { ok: false, code: "unknown" };
  }
  const row = z
    .array(z.object({ project_id: z.uuid(), job_id: z.uuid() }))
    .min(1)
    .safeParse(data);
  if (!row.success) return { ok: false, code: "unknown" };
  const { project_id: projectId, job_id: jobId } = row.data[0]!;

  try {
    await tasks.trigger("make-clips", { jobId });
    return { ok: true, projectId };
  } catch {
    // the worker never started: release the request (no credits were taken)
    const admin = createSupabaseAdminClient();
    await admin
      .from("jobs")
      .update({ status: "failed", error_code: "queue_unavailable", finished_at: new Date().toISOString() })
      .eq("id", jobId);
    await admin.from("projects").update({ status: "failed" }).eq("id", projectId);
    return { ok: false, code: "unknown" };
  }
}
