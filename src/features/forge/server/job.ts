import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AnthropicError, complete, type CompletionRequest } from "@/lib/anthropic";

import { extractJson } from "../prompts";

// The life of a ClipForge job inside a Trigger.dev task (server only).

export class ForgeJobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const claimedSchema = z.object({
  id: z.uuid(),
  project_id: z.uuid(),
  user_id: z.uuid(),
  options: z.record(z.string(), z.unknown()).catch({}),
});
export type ClaimedJob = z.infer<typeof claimedSchema>;

// A second run of the same job does nothing (queued → running only once).
export async function claimJob(
  supabase: SupabaseClient,
  jobId: string,
): Promise<ClaimedJob | null> {
  const { data } = await supabase
    .from("jobs")
    .update({ status: "running", started_at: new Date().toISOString(), progress: 2 })
    .eq("id", jobId)
    .eq("status", "queued")
    .select("id, project_id, user_id, options")
    .maybeSingle();
  return data ? claimedSchema.parse(data) : null;
}

export function jobUpdater(supabase: SupabaseClient, jobId: string) {
  return async (fields: Record<string, unknown>) => {
    await supabase.from("jobs").update(fields).eq("id", jobId);
  };
}

export async function finishJob(supabase: SupabaseClient, jobId: string) {
  await supabase
    .from("jobs")
    .update({ status: "succeeded", progress: 100, finished_at: new Date().toISOString() })
    .eq("id", jobId);
}

// Fails the job; credits taken by it come back.
export async function failJob(
  supabase: SupabaseClient,
  jobId: string,
  code: string,
  creditsReserved: number,
) {
  if (creditsReserved > 0) {
    await supabase.rpc("refund_credits", { p_job_id: jobId });
  }
  await supabase
    .from("jobs")
    .update({
      status: "failed",
      error_code: code.slice(0, 64),
      finished_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

// Timeout or crash: the task's own catch never ran. Fail the job (credits back) unless it ended.
export async function failDeadJob(payload: unknown) {
  const jobId = (payload as { jobId?: unknown } | null)?.jobId;
  if (typeof jobId !== "string") return;
  const supabase = createSupabaseAdminClient();
  const { data: job } = await supabase
    .from("jobs")
    .select("status, credits_reserved")
    .eq("id", jobId)
    .maybeSingle();
  if (!job || (job.status !== "queued" && job.status !== "running")) return;
  await failJob(supabase, jobId, "crashed", Number(job.credits_reserved ?? 0));
}

export async function creditBalance(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("credit_ledger")
    .select("delta")
    .eq("user_id", userId);
  if (error) throw new ForgeJobError("unknown");
  return (data ?? []).reduce((sum, row) => sum + Number(row.delta), 0);
}

export async function reserve(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  amount: number,
) {
  if (amount <= 0) return 0;
  const { error } = await supabase.rpc("reserve_credits", {
    p_user_id: userId,
    p_job_id: jobId,
    p_amount: amount,
  });
  if (error) {
    throw new ForgeJobError(
      error.message.includes("insufficient_credits") ? "insufficient_credits" : "unknown",
    );
  }
  return amount;
}

// Claude answering with JSON that must match a schema: one retry with the error shown to it.
export async function completeJson<T>(
  request: CompletionRequest,
  schema: z.ZodType<T>,
  attempts = 2,
): Promise<T> {
  let last: unknown = null;
  let user = request.user;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const answer = await complete({ ...request, user });
      const parsed = schema.safeParse(extractJson(answer.text));
      if (parsed.success) return parsed.data;
      last = parsed.error;
      user = `${request.user}\n\nYour previous answer did not match the required JSON shape (${parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}). Answer again with valid JSON only.`;
    } catch (caught) {
      last = caught;
      if (caught instanceof AnthropicError && !caught.retryable) break;
      await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
    }
  }
  throw last instanceof AnthropicError
    ? new ForgeJobError("ai_unavailable")
    : new ForgeJobError("ai_bad_answer");
}

export function newId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
