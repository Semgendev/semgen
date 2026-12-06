import { z } from "zod";

// Auto-reframe (docs/features/10-reframe.md): where the person is in the video, over time, so that a
// format of another shape (16:9 -> 9:16…) is cut around them instead of around the centre.
//
// The server looks for faces twice a second (src/trigger/track-faces.ts), then turns what it saw into
// the path of a calm virtual camera: it holds still while the person stays near the same place and
// pans smoothly when they move away. Only that path is stored (a few points), the same for every
// format; each format works out its own window from it, in the preview and in the export alike.

// A face found in one image, in fractions of the source picture (centre x / y, width, height).
export type FaceBox = { x: number; y: number; w: number; h: number; score: number };
// bands: brightness of the picture, band by band (captions/readable.ts), when it was measured
export type FaceFrame = { t: number; faces: FaceBox[]; bands?: number[] };

// One point of the camera path: at t (ms of the source video) the camera looks at (x, y).
const pointSchema = z.tuple([
  z.number().int().min(0),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);
export const faceTrackSchema = z.object({
  v: z.literal(1),
  points: z.array(pointSchema).min(1).max(20_000),
});
export type FaceTrack = z.infer<typeof faceTrackSchema>;

// Stored value -> track, or null (none yet, or a shape this code does not know).
export function resolveFaceTrack(value: unknown): FaceTrack | null {
  const parsed = faceTrackSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// How far (fraction of the picture) the person may drift before the camera follows.
const DEAD_ZONE_X = 0.06;
const DEAD_ZONE_Y = 0.08;
// a drift must last this long: a head turn or a hand passing does not move the camera
const MOVE_AFTER_MS = 700;
// softness of the camera moves: a jump of the person becomes a pan of about 4 × this
const PAN_SIGMA_MS = 600;
// a face seen in less than this share of the images is a stray detection (a poster, a reflection)
const MIN_SEEN_SHARE = 0.08;

// The person to follow in each image: the biggest clear face, but the one near where the camera was
// looking wins against a slightly bigger one (no jump between two people of the same size).
function pickSubjects(frames: FaceFrame[]): ({ t: number; x: number; y: number } | null)[] {
  let last: { x: number; y: number } | null = null;
  return frames.map((frame) => {
    let best: FaceBox | null = null;
    let bestValue = 0;
    for (const face of frame.faces) {
      const near = last ? Math.exp(-((face.x - last.x) ** 2 + (face.y - last.y) ** 2) / 0.02) : 0;
      const value = face.h * face.score * (1 + 1.5 * near);
      if (value > bestValue) {
        best = face;
        bestValue = value;
      }
    }
    if (!best) return null;
    last = { x: best.x, y: best.y };
    return { t: frame.t, x: best.x, y: best.y };
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

// The camera path from the faces seen. Null when there is nobody to follow (the frame then stays
// centred).
export function buildFaceTrack(frames: FaceFrame[]): FaceTrack | null {
  const subjects = pickSubjects(frames);
  const seen = subjects.filter((s): s is NonNullable<typeof s> => s !== null);
  if (seen.length === 0 || seen.length < frames.length * MIN_SEEN_SHARE) return null;

  // a median over 5 images (about 2.5 s) drops single wrong detections
  const steady = seen.map((point, index) => {
    const around = seen.slice(Math.max(0, index - 2), index + 3);
    return { t: point.t, x: median(around.map((p) => p.x)), y: median(around.map((p) => p.y)) };
  });

  // holds: the camera stays still on the average place of the person, until they stay away from
  // it for long enough
  type Hold = { start: number; end: number; xs: number[]; ys: number[] };
  const holds: Hold[] = [];
  let hold: Hold = { start: steady[0]!.t, end: steady[0]!.t, xs: [], ys: [] };
  let awaySince: number | null = null;
  let awayFrom = 0;
  for (let index = 0; index < steady.length; index++) {
    const point = steady[index]!;
    const x = hold.xs.length ? hold.xs.reduce((a, b) => a + b) / hold.xs.length : point.x;
    const y = hold.ys.length ? hold.ys.reduce((a, b) => a + b) / hold.ys.length : point.y;
    const away = Math.abs(point.x - x) > DEAD_ZONE_X || Math.abs(point.y - y) > DEAD_ZONE_Y;
    if (!away) {
      awaySince = null;
      hold.xs.push(point.x);
      hold.ys.push(point.y);
      hold.end = point.t;
      continue;
    }
    if (awaySince === null) {
      awaySince = point.t;
      awayFrom = index;
    }
    if (point.t - awaySince >= MOVE_AFTER_MS) {
      holds.push(hold);
      const moved = steady.slice(awayFrom, index + 1);
      hold = {
        start: awaySince,
        end: point.t,
        xs: moved.map((p) => p.x),
        ys: moved.map((p) => p.y),
      };
      awaySince = null;
    }
  }
  holds.push(hold);

  // the camera aims at the average place of each hold, at every image of the video (before the
  // first face: the first place; in a gap: where it last was)
  const places = holds
    .filter((h) => h.xs.length > 0)
    .map((h) => ({
      start: h.start,
      x: h.xs.reduce((a, b) => a + b) / h.xs.length,
      y: h.ys.reduce((a, b) => a + b) / h.ys.length,
    }));
  let current = 0;
  const aims = frames.map((frame) => {
    while (current + 1 < places.length && places[current + 1]!.start <= frame.t) current++;
    return { t: frame.t, x: places[current]!.x, y: places[current]!.y };
  });

  // a gaussian blur over time turns each jump into a soft pan (and a walk into a smooth follow)
  const step = frames.length > 1 ? (frames.at(-1)!.t - frames[0]!.t) / (frames.length - 1) : 1;
  const reach = Math.max(1, Math.round((3 * PAN_SIGMA_MS) / Math.max(1, step)));
  const weights = Array.from({ length: 2 * reach + 1 }, (_, k) =>
    Math.exp(-(((k - reach) * step) ** 2) / (2 * PAN_SIGMA_MS ** 2)),
  );
  const smooth = aims.map((aim, index) => {
    let x = 0;
    let y = 0;
    let total = 0;
    for (let k = -reach; k <= reach; k++) {
      const other = aims[Math.min(aims.length - 1, Math.max(0, index + k))]!;
      const weight = weights[k + reach]!;
      x += other.x * weight;
      y += other.y * weight;
      total += weight;
    }
    return { t: aim.t, x: x / total, y: y / total };
  });

  return { v: 1, points: simplify(smooth).map((p) => [p.t, round(p.x, 4), round(p.y, 4)]) };
}

// Keeps only the points the path needs to stay within a hair of itself (Ramer-Douglas-Peucker):
// a still camera is two points, a pan a handful.
const SIMPLIFY_TOLERANCE = 0.002;
type PathPoint = { t: number; x: number; y: number };

function simplify(path: PathPoint[]): PathPoint[] {
  if (path.length <= 2) return path;
  const keep = new Array<boolean>(path.length).fill(false);
  keep[0] = true;
  keep[path.length - 1] = true;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const a = path[from]!;
    const b = path[to]!;
    let worst = -1;
    let worstGap = SIMPLIFY_TOLERANCE;
    for (let index = from + 1; index < to; index++) {
      const p = path[index]!;
      const share = (p.t - a.t) / Math.max(1, b.t - a.t);
      const gap = Math.max(
        Math.abs(p.x - (a.x + (b.x - a.x) * share)),
        Math.abs(p.y - (a.y + (b.y - a.y) * share)),
      );
      if (gap > worstGap) {
        worst = index;
        worstGap = gap;
      }
    }
    if (worst > 0) {
      keep[worst] = true;
      stack.push([from, worst], [worst, to]);
    }
  }
  return path.filter((_, index) => keep[index]);
}

// Where the camera looks at a moment of the source video.
export function trackAt(track: FaceTrack, tMs: number): { x: number; y: number } {
  const points = track.points;
  const first = points[0]!;
  if (tMs <= first[0]) return { x: first[1], y: first[2] };
  let low = 0;
  let high = points.length - 1;
  if (tMs >= points[high]![0]) return { x: points[high]![1], y: points[high]![2] };
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle]![0] <= tMs) low = middle;
    else high = middle;
  }
  const a = points[low]!;
  const b = points[high]!;
  // the path is already smooth: a straight line between its points is enough
  const p = (tMs - a[0]) / Math.max(1, b[0] - a[0]);
  return { x: a[1] + (b[1] - a[1]) * p, y: a[2] + (b[2] - a[2]) * p };
}

// The face sits a little above the middle of the frame (room for the chin, as a camera operator
// would frame it).
const FACE_HEIGHT_IN_FRAME = 0.42;

// How a source of one shape is cut to fill a frame of another shape, centred on (x, y) of the
// source: the CSS object-position of the video (in %), and where that point lands in the frame (in
// %, for the zoom of the auto-edit to grow from the face).
export function cropAround(
  look: { x: number; y: number },
  source: { width: number; height: number },
  frame: { width: number; height: number },
): { objectPosition: string; originX: number; originY: number } {
  const scale = Math.max(frame.width / source.width, frame.height / source.height);
  const shownW = frame.width / (source.width * scale);
  const shownH = frame.height / (source.height * scale);
  const axis = (at: number, shown: number, place: number) => {
    if (shown >= 0.999) return { position: 50, inFrame: at };
    const start = Math.min(1 - shown, Math.max(0, at - shown * place));
    return { position: (start / (1 - shown)) * 100, inFrame: (at - start) / shown };
  };
  const x = axis(look.x, shownW, 0.5);
  const y = axis(look.y, shownH, FACE_HEIGHT_IN_FRAME);
  return {
    objectPosition: `${x.position.toFixed(2)}% ${y.position.toFixed(2)}%`,
    originX: round(x.inFrame * 100, 2),
    originY: round(y.inFrame * 100, 2),
  };
}
