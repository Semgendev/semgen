import { z } from "zod";

import { sentencesOf, type Sentence } from "../broll/plan";

// Clipping (Ashanti, 2026-12-06): a link to a long video → the best moments as short clips, each
// one an ordinary project with its captions ready (then auto-edit, reframe, b-roll, export as usual).
// Stored on the request project in projects.clipping. Times in ms of the long video.

export const CLIP_LENGTHS = [15, 30, 45, 60, 90] as const;
export const MAX_CLIPS = 10;
// the long video: at most 2 hours, 4 GB (the task's disk)
export const MAX_SOURCE_SECONDS = 2 * 60 * 60;
export const MAX_SOURCE_BYTES = 4 * 1024 * 1024 * 1024;
// Claude: Sonnet, the moments are the whole value of the feature
export const CLIPS_MODEL = "claude-sonnet-5-5";

export const clipRequestSchema = z.object({
  url: z.url().max(2048),
  count: z.number().int().min(1).max(MAX_CLIPS),
  lengthS: z
    .number()
    .int()
    .refine((value) => (CLIP_LENGTHS as readonly number[]).includes(value)),
});

export const CLIP_STEPS = [
  "queued",
  "downloading",
  "transcribing",
  "choosing",
  "cutting",
  "ready",
  "failed",
] as const;
export type ClipStep = (typeof CLIP_STEPS)[number];

export const madeClipSchema = z.object({
  projectId: z.uuid(),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  title: z.string().max(120),
  // 1–10, how strong the moment is (Claude's opinion)
  score: z.number().min(0).max(10),
});
export type MadeClip = z.infer<typeof madeClipSchema>;

export const clippingSchema = z.object({
  v: z.literal(1),
  url: z.string().max(2048),
  count: z.number().int().min(1).max(MAX_CLIPS),
  lengthS: z.number().int().min(15).max(90),
  step: z.enum(CLIP_STEPS),
  clips: z.array(madeClipSchema).max(MAX_CLIPS),
  // the long video's length, once known
  durationS: z.number().optional(),
});
export type Clipping = z.infer<typeof clippingSchema>;

export function resolveClipping(value: unknown): Clipping | null {
  const parsed = clippingSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// --- the link ---

// Only these hosts are ever downloaded from (no request to anything else: SSRF). Every redirect is
// checked against the same list.
const ALLOWED_HOSTS = [
  "drive.google.com",
  "docs.google.com",
  "drive.usercontent.google.com",
  "www.dropbox.com",
  "dropbox.com",
  "dl.dropboxusercontent.com",
  "dl.dropbox.com",
];
const ALLOWED_SUFFIXES = [".googleusercontent.com", ".dropboxusercontent.com"];

export function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_HOSTS.includes(host) || ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export type LinkSource = "drive" | "dropbox" | "youtube";

// The link the user pasted → the address that gives the file itself, or null (not supported).
export function directDownloadUrl(raw: string): { url: string; source: LinkSource } | null {
  let link: URL;
  try {
    link = new URL(raw.trim());
  } catch {
    return null;
  }
  if (link.protocol !== "https:" || link.username || link.password || link.port) return null;
  const host = link.hostname.toLowerCase();
  // YouTube: only the video id is kept, the address is rebuilt (yt-dlp never sees what was pasted)
  if (["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"].includes(host)) {
    const id =
      host === "youtu.be"
        ? link.pathname.slice(1).split("/")[0]
        : link.pathname === "/watch"
          ? link.searchParams.get("v")
          : /^\/(shorts|live|embed)\/([\w-]{11})/.exec(link.pathname)?.[2];
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    return { url: `https://www.youtube.com/watch?v=${id}`, source: "youtube" };
  }
  if (host === "drive.google.com" || host === "docs.google.com") {
    // /file/d/<id>/view, /open?id=<id>, /uc?id=<id>
    const id = /\/file\/d\/([\w-]{10,})/.exec(link.pathname)?.[1] ?? link.searchParams.get("id");
    if (!id || !/^[\w-]{10,}$/.test(id)) return null;
    return {
      url: `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
      source: "drive",
    };
  }
  if (host === "www.dropbox.com" || host === "dropbox.com") {
    if (!/^\/(s|scl\/fi)\//.test(link.pathname)) return null;
    link.searchParams.delete("dl");
    link.searchParams.set("dl", "1");
    link.hostname = "www.dropbox.com";
    return { url: link.toString(), source: "dropbox" };
  }
  return null;
}

// --- the moments ---

export const CLIPS_SYSTEM = `You are a senior short-form video editor. From the transcript of a long video, pick the moments that make the best vertical clips (TikTok, Reels, Shorts).

A good clip:
- starts on a strong hook: a bold claim, a question, a surprising fact, an emotion; never mid-thought, never on "and", "so", "but";
- stands alone: a viewer who has not seen the rest understands it;
- ends on a payoff: the answer, the punchline, the lesson; never cut in the middle of an idea;
- is about the requested length (it may be up to 25% shorter or longer to stay whole).

Pick distinct moments that do not overlap. Rank them, the best first. Give each a short catchy title (max 60 characters) in the language of the video, and a score from 1 to 10.

Answer with JSON only, no prose: {"clips":[{"from":<first sentence number>,"to":<last sentence number>,"title":"...","score":<1-10>}]}`;

export function clipsUserPrompt(
  sentences: readonly Sentence[],
  count: number,
  lengthS: number,
): string {
  const lines = sentences.map(
    (one, index) =>
      `[${index}] ${(one.start / 1000).toFixed(1)}s-${(one.end / 1000).toFixed(1)}s: ${one.text}`,
  );
  return `Pick the ${count} best clips of about ${lengthS} seconds each.\n\nTranscript, sentence by sentence:\n${lines.join("\n")}`;
}

const answerSchema = z.object({
  clips: z
    .array(
      z.object({
        from: z.number().int().min(0),
        to: z.number().int().min(0),
        title: z.string().max(200).catch(""),
        score: z.number().min(0).max(10).catch(5),
      }),
    )
    .max(50),
});

export type ClipMoment = { start: number; end: number; title: string; score: number };

// a clip starts a hair before its first word and breathes a little after its last one
// Price of clipping (Ashanti's decision, 2026-12-10): the whole video is analysed, but only the
// chosen clips are paid, with the usual rule: 1 credit per started minute of each clip.
export function clipsCost(moments: readonly { start: number; end: number }[]): number {
  return moments.reduce(
    (sum, moment) => sum + Math.max(1, Math.ceil((moment.end - moment.start) / 60_000)),
    0,
  );
}

// checked before the (paid) transcription: at least 1 credit per clip asked
export function clipsMinimumCost(count: number): number {
  return Math.max(1, count);
}

export const CLIP_LEAD_MS = 150;
export const CLIP_TAIL_MS = 400;

// Claude's answer → moments on whole sentences, about the asked length, never overlapping, the
// best first (null = not usable).
export function parseClipsAnswer(
  text: string,
  sentences: readonly Sentence[],
  count: number,
  lengthS: number,
  durationMs: number,
): ClipMoment[] | null {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return null;
  const shortest = lengthS * 1000 * 0.5;
  const longest = lengthS * 1000 * 1.35;
  const kept: ClipMoment[] = [];
  for (const one of parsed.data.clips) {
    if (kept.length >= count) break;
    const from = Math.min(one.from, one.to);
    let to = Math.max(one.from, one.to);
    if (!sentences[from] || !sentences[to]) continue;
    // too long: drop sentences at the end until it fits
    while (to > from && sentences[to]!.end - sentences[from]!.start > longest) to--;
    // too short: add the next sentences while it stays under the limit
    while (
      sentences[to + 1] &&
      sentences[to]!.end - sentences[from]!.start < lengthS * 1000 * 0.75 &&
      sentences[to + 1]!.end - sentences[from]!.start <= longest
    )
      to++;
    const start = Math.max(0, sentences[from]!.start - CLIP_LEAD_MS);
    const end = Math.min(durationMs > 0 ? durationMs : Infinity, sentences[to]!.end + CLIP_TAIL_MS);
    if (end - start < shortest || end - start > longest + CLIP_LEAD_MS + CLIP_TAIL_MS) continue;
    if (kept.some((other) => start < other.end && end > other.start)) continue;
    kept.push({
      start: Math.round(start),
      end: Math.round(end),
      title: one.title.trim().slice(0, 60),
      score: one.score,
    });
  }
  return kept;
}

// When Claude cannot answer: even slices of whole sentences, so the user still gets clips.
export function evenMoments(
  sentences: readonly Sentence[],
  count: number,
  lengthS: number,
): ClipMoment[] {
  const moments: ClipMoment[] = [];
  let at = 0;
  while (moments.length < count && at < sentences.length) {
    const first = sentences[at]!;
    let to = at;
    while (sentences[to + 1] && sentences[to + 1]!.end - first.start <= lengthS * 1000) to++;
    const last = sentences[to]!;
    if (last.end - first.start >= lengthS * 500) {
      moments.push({
        start: Math.max(0, first.start - CLIP_LEAD_MS),
        end: last.end + CLIP_TAIL_MS,
        title: "",
        score: 0,
      });
    }
    at = to + 1;
  }
  return moments;
}

type TimedWord = { text: string; start: number; end: number };

// The words of a moment, with times from the clip's own start (its transcript).
export function wordsOfMoment<W extends TimedWord>(
  words: readonly W[],
  moment: Pick<ClipMoment, "start" | "end">,
): W[] {
  return words
    .filter((word) => word.start >= moment.start && word.end <= moment.end)
    .map((word) => ({
      ...word,
      start: word.start - moment.start,
      end: word.end - moment.start,
    }));
}

export { sentencesOf };
