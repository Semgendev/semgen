import { z } from "zod";

// Automatic b-roll (Ashanti, 2026-12-06): the user adds their own photos and video clips to a
// project; Claude looks at them and at what is said, and places each one at the right moment, the
// way an editor would, with a layout that suits it. Stored in projects.broll (one JSON value): the
// media list and where they go. Times are in ms of the SOURCE video, like the captions, so the
// auto-edit's cuts never move a picture away from the words it illustrates.

export const BROLL_LAYOUTS = ["full", "card", "split"] as const;
export type BrollLayout = (typeof BROLL_LAYOUTS)[number];

export const BROLL_IMAGE_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;
export const BROLL_VIDEO_TYPES = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
} as const;
export type BrollExtension = keyof typeof BROLL_IMAGE_TYPES | keyof typeof BROLL_VIDEO_TYPES;
const EXTENSIONS = [
  ...Object.keys(BROLL_IMAGE_TYPES),
  ...Object.keys(BROLL_VIDEO_TYPES),
] as BrollExtension[];

export const MAX_BROLL_MEDIA = 12;
// the bucket's own ceiling (Supabase free plan)
export const MAX_BROLL_BYTES = 50 * 1024 * 1024;
export const MAX_BROLL_VIDEO_MS = 60_000;
// at most this many AI placements per project and per day (each is a small Claude call)
export const MAX_BROLL_RUNS_PER_DAY = 20;

// on screen: long enough to be seen, short enough to come back to the speaker
export const MIN_SHOT_MS = 1200;
export const MAX_SHOT_MS = 5000;
// the speaker is seen between two pictures, and at the very start (the hook)
export const MIN_GAP_MS = 1500;
export const FIRST_SHOT_AT_MS = 1000;

export const mediaIdSchema = z.string().regex(/^[a-z0-9]{8,32}$/);

export const brollMediaSchema = z.object({
  id: mediaIdSchema,
  kind: z.enum(["image", "video"]),
  ext: z.enum(EXTENSIONS as [BrollExtension, ...BrollExtension[]]),
  width: z.number().int().min(16).max(16_384),
  height: z.number().int().min(16).max(16_384),
  // a clip's own length
  durationMs: z.number().int().min(100).max(MAX_BROLL_VIDEO_MS).optional(),
  // the file's name, shown to the user (and to Claude, it often says what the picture is)
  name: z.string().max(120),
});
export type BrollMedia = z.infer<typeof brollMediaSchema>;

export const brollPlacementSchema = z.object({
  media: mediaIdSchema,
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  layout: z.enum(BROLL_LAYOUTS),
});
export type BrollPlacement = z.infer<typeof brollPlacementSchema>;

export const brollSchema = z.object({
  v: z.literal(1),
  media: z.array(brollMediaSchema).max(MAX_BROLL_MEDIA),
  placements: z.array(brollPlacementSchema).max(100),
  // placing: Claude is choosing · failed: it could not (asked again with the button)
  status: z.enum(["idle", "placing", "ready", "failed"]),
  // when the AI placements were asked (ISO), the last day only: the daily limit
  runs: z.array(z.string().max(40)).max(MAX_BROLL_RUNS_PER_DAY).optional(),
});
export type Broll = z.infer<typeof brollSchema>;

export const EMPTY_BROLL: Broll = { v: 1, media: [], placements: [], status: "idle" };

export function resolveBroll(value: unknown): Broll {
  const parsed = brollSchema.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_BROLL;
}

// Where the files of a project's b-roll live in the `videos` bucket.
export function brollFolder(userId: string, projectId: string): string {
  return `${userId}/${projectId}/broll`;
}
export function brollKey(userId: string, projectId: string, media: Pick<BrollMedia, "id" | "ext">) {
  return `${brollFolder(userId, projectId)}/${media.id}.${media.ext}`;
}
// small JPEG made in the browser at upload: the list, and what Claude looks at
export function brollThumbKey(userId: string, projectId: string, id: string): string {
  return `${brollFolder(userId, projectId)}/${id}.thumb.jpg`;
}

export function brollKindOf(ext: string): "image" | "video" | null {
  const lower = ext.toLowerCase();
  if (lower in BROLL_IMAGE_TYPES) return "image";
  if (lower in BROLL_VIDEO_TYPES) return "video";
  return null;
}

export function brollContentType(ext: BrollExtension): string {
  return ext in BROLL_IMAGE_TYPES
    ? BROLL_IMAGE_TYPES[ext as keyof typeof BROLL_IMAGE_TYPES]
    : BROLL_VIDEO_TYPES[ext as keyof typeof BROLL_VIDEO_TYPES];
}

// The real type of a file, from its first bytes (the name and the browser's word are not trusted).
export function sniffBrollType(bytes: Uint8Array): "image" | "video" | null {
  const at = (index: number) => bytes[index] ?? -1;
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...Array.from(bytes.subarray(from, to)));
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image";
  if (at(0) === 0x89 && ascii(1, 4) === "PNG") return "image";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image";
  if (ascii(4, 8) === "ftyp") return "video";
  if (at(0) === 0x1a && at(1) === 0x45 && at(2) === 0xdf && at(3) === 0xa3) return "video";
  return null;
}

// --- placements ---

// Clean placements: known media, inside the video, not too short or too long, never overlapping,
// with the speaker seen in between. The first ones win.
export function sanitizePlacements(
  placements: readonly BrollPlacement[],
  media: readonly BrollMedia[],
  durationMs: number,
): BrollPlacement[] {
  const byId = new Map(media.map((one) => [one.id, one]));
  const sorted = placements
    .filter((one) => byId.has(one.media))
    .map((one) => ({ ...one }))
    .sort((a, b) => a.start - b.start);
  const kept: BrollPlacement[] = [];
  for (const one of sorted) {
    const item = byId.get(one.media);
    if (!item) continue;
    const last = kept[kept.length - 1];
    // too close to the previous one: it waits until the speaker has been seen a moment
    const start = Math.max(
      FIRST_SHOT_AT_MS,
      Math.round(one.start),
      last ? last.end + MIN_GAP_MS : 0,
    );
    const longest = Math.min(
      MAX_SHOT_MS,
      item.kind === "video" && item.durationMs ? item.durationMs : MAX_SHOT_MS,
    );
    // a shot pushed later still lasts long enough to be seen
    const end = Math.min(
      durationMs > 0 ? durationMs : Infinity,
      start + longest,
      Math.max(Math.round(one.end), start + MIN_SHOT_MS),
    );
    if (end - start < Math.min(MIN_SHOT_MS, longest)) continue;
    kept.push({ ...one, start, end });
  }
  return kept;
}

// The placement on screen at a moment of the source video, if any.
export function placementAt(
  placements: readonly BrollPlacement[],
  sourceMs: number,
): BrollPlacement | null {
  return placements.find((one) => sourceMs >= one.start && sourceMs < one.end) ?? null;
}

// A new placement added by hand at a moment (the user's own choice of picture and moment).
export function placeByHand(
  placements: readonly BrollPlacement[],
  media: BrollMedia,
  atMs: number,
  layout: BrollLayout,
): BrollPlacement[] {
  const length =
    media.kind === "video" && media.durationMs ? Math.min(MAX_SHOT_MS, media.durationMs) : 3000;
  const added: BrollPlacement = {
    media: media.id,
    start: Math.round(atMs),
    end: Math.round(atMs + length),
    layout,
  };
  // what overlaps the new one gives way
  return [
    ...placements.filter((one) => one.end <= added.start || one.start >= added.end),
    added,
  ].sort((a, b) => a.start - b.start);
}

// --- Claude ---

export const BROLL_MODEL = "claude-haiku-5-5";

export type Sentence = { start: number; end: number; text: string };

// The transcript cut into short phrases (a full stop, a question, a pause), with their times.
export function sentencesOf(
  words: readonly { text: string; start: number; end: number }[],
): Sentence[] {
  const sentences: Sentence[] = [];
  let current: { start: number; end: number; words: string[] } | null = null;
  for (const word of words) {
    const pause = current ? word.start - current.end : 0;
    if (current && (pause > 700 || current.words.length >= 14)) {
      sentences.push({ start: current.start, end: current.end, text: current.words.join(" ") });
      current = null;
    }
    current ??= { start: word.start, end: word.end, words: [] };
    current.words.push(word.text);
    current.end = word.end;
    if (/[.!?…]$/.test(word.text)) {
      sentences.push({ start: current.start, end: current.end, text: current.words.join(" ") });
      current = null;
    }
  }
  if (current)
    sentences.push({ start: current.start, end: current.end, text: current.words.join(" ") });
  return sentences;
}

export const BROLL_SYSTEM = `You are a senior short-form video editor. A person talks to the camera. The user gave you their own photos and video clips (b-roll), shown as numbered images. Decide where each one goes, so that it illustrates exactly what is being said at that moment, like a professional editor.

Rules:
- Each media is used once (twice only if it clearly fits two different moments). A media that fits nothing may be skipped.
- Never cover the first sentence (the hook shows the speaker). Keep the speaker on screen most of the time: at most one b-roll every ~6 seconds.
- Pick the sentence where the thing in the picture is named or described.
- layout: "full" = the media fills the screen (landscapes, places, products, action, screen recordings); "card" = a framed photo card over the speaker (portraits, people, documents, archive photos, screenshots, logos); "split" = the media in the top half, the speaker below (a vertical clip, or when the speaker's reaction matters).

Answer with JSON only, no prose: {"placements":[{"media":<media number>,"sentence":<sentence number>,"layout":"full"|"card"|"split"}]}`;

export function brollUserPrompt(
  sentences: readonly Sentence[],
  media: readonly BrollMedia[],
): string {
  const lines = sentences.map(
    (one, index) =>
      `[${index}] ${(one.start / 1000).toFixed(1)}s-${(one.end / 1000).toFixed(1)}s: ${one.text}`,
  );
  const list = media.map(
    (one, index) =>
      `media ${index}: ${one.kind}${one.kind === "video" && one.durationMs ? ` (${(one.durationMs / 1000).toFixed(1)}s)` : ""}, ${one.width}x${one.height}, file "${one.name}"`,
  );
  return `The images above are the media, in this order:\n${list.join("\n")}\n\nWhat is said, sentence by sentence:\n${lines.join("\n")}`;
}

const answerSchema = z.object({
  placements: z
    .array(
      z.object({
        media: z.number().int().min(0),
        sentence: z.number().int().min(0),
        layout: z.enum(BROLL_LAYOUTS).catch("full"),
      }),
    )
    .max(100),
});

// Claude's answer → placements on the sentences it chose (null = not usable).
export function parseBrollAnswer(
  text: string,
  sentences: readonly Sentence[],
  media: readonly BrollMedia[],
): BrollPlacement[] | null {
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
  const placements: BrollPlacement[] = [];
  for (const one of parsed.data.placements) {
    const item = media[one.media];
    const sentence = sentences[one.sentence];
    if (!item || !sentence) continue;
    // starts a little after the sentence does (the word is heard, then seen)
    const start = sentence.start + Math.min(300, (sentence.end - sentence.start) / 4);
    const end = Math.max(
      start + MIN_SHOT_MS + 300,
      Math.min(sentence.end + 200, start + MAX_SHOT_MS),
    );
    placements.push({
      media: item.id,
      start: Math.round(start),
      end: Math.round(end),
      layout: one.layout,
    });
  }
  return placements;
}
