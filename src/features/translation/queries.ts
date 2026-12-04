import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { transcriptWordSchema } from "../transcription/types";
import {
  JOB_COLUMNS,
  transcriptionJobSchema,
  type TranscriptionJob,
} from "../transcription/queries";

const translationSchema = z.object({
  id: z.uuid(),
  language: z.string(),
  words: z.array(transcriptWordSchema),
});

export type Translation = z.infer<typeof translationSchema>;

// The project's translated tracks (RLS: only the owner's rows come back).
export async function getTranslationTracks(
  supabase: SupabaseClient,
  projectId: string,
): Promise<Translation[]> {
  const { data, error } = await supabase
    .from("transcripts")
    .select("id, language, words")
    .eq("project_id", projectId)
    .eq("is_original", false)
    .order("language");
  if (error) throw error;
  return z.array(translationSchema).parse(data);
}

export async function getLatestTranslationJob(
  supabase: SupabaseClient,
  projectId: string,
): Promise<TranscriptionJob | null> {
  const { data, error } = await supabase
    .from("jobs")
    .select(JOB_COLUMNS)
    .eq("project_id", projectId)
    .eq("type", "translate")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? transcriptionJobSchema.parse(data) : null;
}
