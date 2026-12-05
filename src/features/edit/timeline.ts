import type { TranscriptWord } from "../transcription/types";

// The auto-edit removes parts of the source video. What is left is a list of kept segments, played
// one after the other: the "output" timeline. Every time here is in milliseconds.

export type TimeRange = { start: number; end: number };

// A kept part of the source video and where it starts in the edited video.
export type KeptSegment = { srcStart: number; srcEnd: number; outStart: number };

// Shorter kept pieces are dropped: a flash of a few frames between two cuts looks like a glitch.
export const MIN_KEPT_MS = 120;

// Sorted, merged ranges inside [0, duration] (overlapping or touching cuts become one).
export function mergeRanges(ranges: TimeRange[], durationMs: number): TimeRange[] {
  const sorted = ranges
    .map((r) => ({ start: Math.max(0, r.start), end: Math.min(durationMs, r.end) }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  const merged: TimeRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

// The parts of the video that are played, given the parts that are cut.
export function keptSegments(cuts: TimeRange[], durationMs: number): KeptSegment[] {
  const segments: KeptSegment[] = [];
  let cursor = 0;
  let out = 0;
  const push = (start: number, end: number) => {
    if (end - start < MIN_KEPT_MS) return;
    segments.push({ srcStart: start, srcEnd: end, outStart: out });
    out += end - start;
  };
  for (const cut of mergeRanges(cuts, durationMs)) {
    push(cursor, cut.start);
    cursor = cut.end;
  }
  push(cursor, durationMs);
  // never an empty video: everything cut means nothing is cut
  return segments.length > 0 ? segments : [{ srcStart: 0, srcEnd: durationMs, outStart: 0 }];
}

export function outputDuration(segments: KeptSegment[]): number {
  const last = segments.at(-1);
  return last ? last.outStart + (last.srcEnd - last.srcStart) : 0;
}

// Is the whole video kept (no cut at all)?
export function isUncut(segments: KeptSegment[], durationMs: number): boolean {
  return segments.length === 1 && segments[0]!.srcStart === 0 && segments[0]!.srcEnd >= durationMs;
}

// Index of the segment holding this source time, or of the next one when the time was cut.
function segmentAtSource(segments: KeptSegment[], srcMs: number): number {
  let low = 0;
  let high = segments.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (segments[mid]!.srcEnd <= srcMs) low = mid + 1;
    else high = mid;
  }
  return low;
}

// Where a moment of the source video is in the edited video. A cut moment goes to the start of what
// comes next (or the very end when nothing comes next).
export function toOutput(segments: KeptSegment[], srcMs: number): number {
  if (segments.length === 0) return srcMs;
  const index = segmentAtSource(segments, srcMs);
  const segment = segments[index]!;
  if (srcMs >= segment.srcEnd) return outputDuration(segments);
  return segment.outStart + Math.max(0, srcMs - segment.srcStart);
}

// Index of the segment playing at this moment of the edited video.
export function segmentAtOutput(segments: KeptSegment[], outMs: number): number {
  let low = 0;
  let high = segments.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (segments[mid]!.outStart <= outMs) low = mid;
    else high = mid - 1;
  }
  return low;
}

// Which moment of the source video is shown at this moment of the edited video.
export function toSource(segments: KeptSegment[], outMs: number): number {
  if (segments.length === 0) return outMs;
  const segment = segments[segmentAtOutput(segments, outMs)]!;
  return Math.min(segment.srcEnd, segment.srcStart + Math.max(0, outMs - segment.outStart));
}

// The words as they are heard in the edited video: a word whose middle was cut is gone, the others
// are moved to their new time (and kept inside their segment).
export function remapWords<W extends Pick<TranscriptWord, "start" | "end">>(
  words: W[],
  segments: KeptSegment[],
): W[] {
  if (segments.length === 0) return words;
  const result: W[] = [];
  for (const word of words) {
    const middle = (word.start + word.end) / 2;
    const index = segmentAtSource(segments, middle);
    const segment = segments[index]!;
    if (middle < segment.srcStart || middle >= segment.srcEnd) continue;
    const start = Math.max(word.start, segment.srcStart);
    const end = Math.min(Math.max(word.end, start), segment.srcEnd);
    result.push({
      ...word,
      start: Math.round(segment.outStart + start - segment.srcStart),
      end: Math.round(segment.outStart + end - segment.srcStart),
    });
  }
  return result;
}
