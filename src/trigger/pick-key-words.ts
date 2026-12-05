import { logger, task } from "@trigger.dev/sdk";
import { z } from "zod";

import {
  applyKeyWords,
  hasKeyWords,
  KEY_WORDS_MODEL,
  KEY_WORDS_SYSTEM,
  keyWordBatches,
  keyWordsUserPrompt,
  parseKeyWords,
} from "@/features/captions/key-words";
import { transcriptWordSchema } from "@/features/transcription/types";
import { AnthropicError, complete } from "@/lib/anthropic";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ transcriptId: z.uuid() });

const transcriptSchema = z.object({
  words: z.array(transcriptWordSchema),
  updated_at: z.string(),
});

const BATCH_ATTEMPTS = 2;

async function keysOfBatch(
  words: z.infer<typeof transcriptWordSchema>[],
  batch: { from: number; to: number },
): Promise<number[]> {
  const user = keyWordsUserPrompt(words, batch);
  for (let attempt = 1; attempt <= BATCH_ATTEMPTS; attempt++) {
    try {
      const { text, truncated } = await complete({
        system: KEY_WORDS_SYSTEM,
        user,
        maxTokens: 1_500,
        model: KEY_WORDS_MODEL,
      });
      const keys = truncated ? null : parseKeyWords(text, batch);
      if (keys) return keys;
      logger.warn("Unusable key words answer", { attempt, truncated });
    } catch (error) {
      if (error instanceof AnthropicError && !error.retryable) throw error;
      logger.warn("Key words request failed", { attempt, error: String(error) });
    }
    await new Promise((resolve) => setTimeout(resolve, 1_500 * attempt));
  }
  // this part keeps the old rules (longest meaningful word)
  return [];
}

// Marks the key words of a transcript (original or translation) with Claude Haiku. Started after a
// transcription, after a translation, or by the studio for an older transcript. Free for the user.
export const pickKeyWords = task({
  id: "pick-key-words",
  maxDuration: 60 * 10,
  retry: { maxAttempts: 2 },
  run: async (payload: unknown) => {
    const { transcriptId } = payloadSchema.parse(payload);
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase
      .from("transcripts")
      .select("words, updated_at")
      .eq("id", transcriptId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { skipped: "not_found" };
    const transcript = transcriptSchema.parse(data);
    if (hasKeyWords(transcript.words)) return { skipped: "done" };

    const keys: number[] = [];
    for (const batch of keyWordBatches(transcript.words)) {
      keys.push(...(await keysOfBatch(transcript.words, batch)));
    }

    // nothing usable came back: leave the transcript unmarked, the studio can ask again later
    if (keys.length === 0) return { skipped: "no_keys" };

    // Only if nobody edited the transcript meanwhile: never overwrite a correction by the user (the
    // studio asks again for a transcript without marks).
    const { data: saved, error: saveError } = await supabase
      .from("transcripts")
      .update({ words: applyKeyWords(transcript.words, keys) })
      .eq("id", transcriptId)
      .eq("updated_at", transcript.updated_at)
      .select("id");
    if (saveError) throw saveError;
    logger.info("Key words", { words: transcript.words.length, keys: keys.length });
    return { keys: keys.length, saved: saved.length > 0 };
  },
});
