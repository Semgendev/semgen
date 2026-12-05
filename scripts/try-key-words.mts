// Manual check of the AI key words on the last DEV transcripts (prints them in capitals).
// Run: npx tsx --env-file=.env.local scripts/try-key-words.mts
import { createClient } from "@supabase/supabase-js";

import {
  KEY_WORDS_MODEL,
  KEY_WORDS_SYSTEM,
  keyWordBatches,
  keyWordsUserPrompt,
  parseKeyWords,
} from "../src/features/captions/key-words";
import { complete } from "../src/lib/anthropic";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("missing env");
const supabase = createClient(url, secret, { auth: { persistSession: false } });
const { data } = await supabase
  .from("transcripts")
  .select("language, words")
  .eq("is_original", true)
  .order("created_at", { ascending: false })
  .limit(3);

for (const transcript of data ?? []) {
  const words = transcript.words as { text: string }[];
  const batch = keyWordBatches(words)[0];
  if (!batch) continue;
  const started = Date.now();
  const { text } = await complete({
    system: KEY_WORDS_SYSTEM,
    user: keyWordsUserPrompt(words, batch),
    maxTokens: 1500,
    model: KEY_WORDS_MODEL,
  });
  const keys = new Set(parseKeyWords(text, batch) ?? []);
  console.log(
    `\n[${transcript.language}] ${words.length} words, ${keys.size} keys, ${Date.now() - started} ms`,
  );
  console.log(
    words
      .slice(0, 120)
      .map((word, index) => (keys.has(index) ? word.text.toUpperCase() : word.text))
      .join(" "),
  );
}
