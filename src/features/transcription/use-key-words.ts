"use client";

import { useEffect, useRef } from "react";

import { hasKeyWords } from "@/features/captions/key-words";

import { getKeyWords, startKeyWords } from "./actions";
import type { TranscriptWord } from "./types";

const POLL_MS = 4_000;
const MAX_POLLS = 30;

// A track without key words (older transcript, or the AI is still reading a new one): asks for them
// once, then waits for them and hands them over. Checks every 4 s for 2 minutes at most.
export function useKeyWords(
  projectId: string,
  language: string | null,
  initialWords: TranscriptWord[],
  onKeys: (keys: number[], count: number) => void,
) {
  const callback = useRef(onKeys);
  useEffect(() => {
    callback.current = onKeys;
  }, [onKeys]);
  const needed = initialWords.length > 0 && !hasKeyWords(initialWords);

  useEffect(() => {
    if (!needed) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const poll = async () => {
      if (stopped) return;
      const found = await getKeyWords(projectId, language).catch(() => null);
      if (stopped) return;
      if (found) {
        callback.current(found.keys, found.count);
        return;
      }
      polls += 1;
      if (polls < MAX_POLLS) timer = setTimeout(poll, POLL_MS);
    };
    void startKeyWords(projectId, language)
      .catch(() => ({ ok: false }))
      .then((started) => {
        if (started.ok) timer = setTimeout(poll, POLL_MS);
      });
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [needed, projectId, language]);
}
