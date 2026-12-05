"use server";

import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUserId } from "@/lib/supabase/session";

import { editPlanSchema } from "./plan";

const inputSchema = z.object({ projectId: z.uuid(), plan: editPlanSchema });

export type SetEditPlanResult =
  | { ok: true }
  | { ok: false; code: "invalid" | "unauthorized" | "not_found" | "unknown" };

// Users can only rename their projects directly (column grant), so the edit goes through the server.
// Nothing here costs money: the cuts are worked out in the browser from the words already paid for.
export async function setEditPlan(projectId: string, plan: unknown): Promise<SetEditPlanResult> {
  const parsed = inputSchema.safeParse({ projectId, plan });
  if (!parsed.success) return { ok: false, code: "invalid" };

  const supabase = await createSupabaseServerClient();
  const userId = await getSessionUserId(supabase);
  if (!userId) return { ok: false, code: "unauthorized" };

  // The `user_id` filter is the ownership check: another user's project matches no row.
  const { data, error } = await createSupabaseAdminClient()
    .from("projects")
    .update({ edit_plan: parsed.data.plan })
    .eq("id", parsed.data.projectId)
    .eq("user_id", userId)
    .select("id");
  if (error) return { ok: false, code: "unknown" };
  return data.length > 0 ? { ok: true } : { ok: false, code: "not_found" };
}
