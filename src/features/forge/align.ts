import type { NarrationWord } from "./schemas";

// ElevenLabs "with timestamps" returns one time per character: grouped here into words.
export function wordsFromAlignment(alignment: {
  characters: readonly string[];
  character_start_times_seconds: readonly number[];
  character_end_times_seconds: readonly number[];
}): NarrationWord[] {
  const words: NarrationWord[] = [];
  let text = "";
  let start = 0;
  let end = 0;
  const flush = () => {
    if (text.trim()) words.push({ text: text.trim(), start, end: Math.max(end, start + 0.04) });
    text = "";
  };
  alignment.characters.forEach((char, index) => {
    const charStart = alignment.character_start_times_seconds[index] ?? end;
    const charEnd = alignment.character_end_times_seconds[index] ?? charStart;
    if (/\s/.test(char)) {
      flush();
      return;
    }
    if (!text) start = charStart;
    text += char;
    end = charEnd;
  });
  flush();
  return words;
}

function normalize(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

// Custom subtitles (workflow B): the user's own text is shown, timed on the narration. Words that
// match the spoken words take their exact times (longest common subsequence); the others are spread
// evenly between their matched neighbours. The user's wording is never replaced.
export function alignCustomText(customText: string, spoken: readonly NarrationWord[]): NarrationWord[] {
  const shown = customText.split(/\s+/).filter((word) => word.length > 0);
  if (shown.length === 0 || spoken.length === 0) return [];
  const a = shown.map(normalize);
  const b = spoken.map((word) => normalize(word.text));
  const n = a.length;
  const m = b.length;
  // LCS table (texts of a short video: a few hundred words at most)
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] && a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const match = new Array<number | null>(n).fill(null);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] && a[i] === b[j]) {
      match[i] = j;
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }

  const first = spoken[0]!.start;
  const last = spoken[spoken.length - 1]!.end;
  const result: NarrationWord[] = [];
  let index = 0;
  while (index < n) {
    const at = match[index];
    if (at !== null && at !== undefined) {
      result.push({ text: shown[index]!, start: spoken[at]!.start, end: spoken[at]!.end });
      index++;
      continue;
    }
    // a run of unmatched words between two anchors
    let runEnd = index;
    while (runEnd < n && (match[runEnd] === null || match[runEnd] === undefined)) runEnd++;
    const before = result.length > 0 ? result[result.length - 1]!.end : first;
    const nextMatch = runEnd < n ? match[runEnd] : null;
    const after = nextMatch !== null && nextMatch !== undefined ? spoken[nextMatch]!.start : last;
    const span = Math.max(0.12 * (runEnd - index), after - before);
    const step = span / (runEnd - index);
    for (let k = index; k < runEnd; k++) {
      const start = before + (k - index) * step;
      result.push({ text: shown[k]!, start, end: start + step * 0.92 });
    }
    index = runEnd;
  }
  return result;
}
