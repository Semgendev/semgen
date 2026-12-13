import type { CaptionPage } from "../captions/paginate";
import type { AnimationIn } from "../captions/style";
import { SOUND_DESIGN_ENABLED, type EditPlan, type TransitionMode, type ZoomMode } from "./plan";
import type { BrollLayout } from "../broll/plan";
import { SFX_MANIFEST } from "./sfx-manifest";
import {
  BROLL_SOUND,
  ENTRANCE_SOUND,
  meaningSound,
  pickSounds,
  type SoundId,
  type WantedSound,
} from "./sound-rules";
import { toOutput, type KeptSegment } from "./timeline";
import { blockSounds, type MotionBlock } from "../motion/blocks";

// Everything the edited video does on top of the plain video, worked out once for the whole video
// (output timeline, ms): the "shots" the zoom changes on, the punches on key words, the transitions
// on the cuts and the sounds. The video then only reads it frame by frame (pure and cheap).

export const TRANSITION_KINDS = ["punch", "flash", "blur", "whip", "glitch"] as const;
export type TransitionKind = (typeof TRANSITION_KINDS)[number];

export { SOUND_IDS, type SoundId } from "./sound-rules";

export type Shot = { start: number; end: number; index: number; afterCut: boolean };
export type TransitionEvent = { at: number; kind: TransitionKind };
// at: the moment the sound is for (its peak lands there); variant: which recording of the sound
export type SoundEvent = { at: number; sound: SoundId; volume: number; variant: number };

export type MotionPlan = {
  durationMs: number;
  zoom: ZoomMode;
  shots: Shot[];
  punches: number[];
  transitions: TransitionEvent[];
  sounds: SoundEvent[];
};

// A new framing at most this often (a sentence that starts sooner keeps the same framing).
export const MIN_SHOT_MS = 1800;
// Key words that zoom in, at most one in this time (more would feel nervous).
export const MIN_PUNCH_GAP_MS = 2500;
// A cut shorter than this is a plain jump cut (hidden by the zoom), not a transition.
export const TRANSITION_MIN_CUT_MS = 700;
export const TRANSITION_MIN_GAP_MS = 3000;
// quick: Ashanti found them too slow (2026-12-09)
export const TRANSITION_MS = 180;

const SENTENCE_END = /[.!?…。！？]$/;
const AUTO_ORDER: TransitionKind[] = ["punch", "whip", "flash", "punch", "blur", "glitch"];

// Each transition sounds like the way it moves (a flash is a camera flash).
const TRANSITION_SOUND: Record<TransitionKind, { sound: SoundId; volume: number }> = {
  punch: { sound: "hit", volume: 0.6 },
  flash: { sound: "shutter", volume: 0.7 },
  blur: { sound: "whoosh", volume: 0.45 },
  whip: { sound: "whoosh", volume: 0.7 },
  glitch: { sound: "glitch", volume: 0.6 },
};

type PageInput = Pick<CaptionPage, "start" | "end" | "words"> & { entrance?: AnimationIn };

function emphasisStart(page: PageInput): number | null {
  const word = page.words.find((w) => w.emphasis);
  return word ? word.start : null;
}

function sentenceStarts(pages: PageInput[]): number[] {
  const starts: number[] = [];
  for (let i = 1; i < pages.length; i += 1) {
    const last = pages[i - 1]!.words.at(-1)?.text.trim() ?? "";
    if (SENTENCE_END.test(last)) starts.push(pages[i]!.start);
  }
  return starts;
}

export function buildMotionPlan({
  plan,
  segments,
  pages,
  broll = [],
  blocks = [],
}: {
  plan: Pick<EditPlan, "zoom" | "transitions" | "sound">;
  segments: KeptSegment[];
  // the captions, in the time of the source video (as the caption engine makes them)
  pages: PageInput[];
  // the b-roll shown (source time): each one sounds like what it shows
  broll?: { start: number; layout: BrollLayout }[];
  // the motion design blocks shown (source time): each one sounds like what it shows
  blocks?: readonly MotionBlock[];
}): MotionPlan {
  const last = segments.at(-1);
  const durationMs = last ? last.outStart + (last.srcEnd - last.srcStart) : 0;

  // Shots: a cut always starts one (the zoom change hides the jump); a new sentence starts one when
  // the last change is far enough.
  const boundaries: { at: number; afterCut: boolean }[] = [{ at: 0, afterCut: false }];
  const cutStarts = segments.slice(1).map((s) => s.outStart);
  const sentence = sentenceStarts(pages).map((ms) => toOutput(segments, ms));
  const candidates = [
    ...cutStarts.map((at) => ({ at, afterCut: true })),
    ...sentence.map((at) => ({ at, afterCut: false })),
  ].sort((a, b) => a.at - b.at || Number(b.afterCut) - Number(a.afterCut));
  for (const candidate of candidates) {
    const previous = boundaries.at(-1)!;
    if (candidate.at <= previous.at) continue;
    if (candidate.afterCut || candidate.at - previous.at >= MIN_SHOT_MS) {
      // the end of the video is too close for a new sentence shot
      if (!candidate.afterCut && durationMs - candidate.at < MIN_SHOT_MS / 2) continue;
      boundaries.push(candidate);
    }
  }
  const shots: Shot[] = boundaries.map((b, index) => ({
    start: b.at,
    end: boundaries[index + 1]?.at ?? durationMs,
    index,
    afterCut: b.afterCut,
  }));

  // Punches on key words (output time), spaced out.
  const punches: number[] = [];
  if (plan.zoom !== "off") {
    for (const page of pages) {
      const at = emphasisStart(page);
      if (at === null) continue;
      const out = toOutput(segments, at);
      if (out >= durationMs) continue;
      const previous = punches.at(-1);
      if (previous === undefined || out - previous >= MIN_PUNCH_GAP_MS) punches.push(out);
    }
  }

  // Transitions on the bigger cuts, spaced out.
  const transitions: TransitionEvent[] = [];
  if (plan.transitions !== "off") {
    let order = 0;
    for (let k = 1; k < segments.length; k += 1) {
      const removed = segments[k]!.srcStart - segments[k - 1]!.srcEnd;
      const at = segments[k]!.outStart;
      const previous = transitions.at(-1);
      if (removed < TRANSITION_MIN_CUT_MS) continue;
      if (previous && at - previous.at < TRANSITION_MIN_GAP_MS) continue;
      transitions.push({ at, kind: transitionKind(plan.transitions, order) });
      order += 1;
    }
  }

  // Sounds, only where they mean something (sound-rules.ts): transitions, b-roll, key words that
  // mean a sound, captions typed letter by letter. Never one per caption or per cut.
  const sounds: SoundEvent[] = [];
  if (SOUND_DESIGN_ENABLED && plan.sound.on) {
    const volume = plan.sound.volume;
    const kept = (srcMs: number) => segments.some((seg) => srcMs >= seg.srcStart && srcMs < seg.srcEnd);
    const wanted: WantedSound[] = [
      ...transitions.map((t) => ({
        at: t.at,
        sound: TRANSITION_SOUND[t.kind].sound,
        volume: TRANSITION_SOUND[t.kind].volume * volume,
        reason: "transition" as const,
      })),
      ...broll
        .filter((b) => kept(b.start))
        .map((b) => ({
          at: toOutput(segments, b.start),
          sound: BROLL_SOUND[b.layout],
          volume: 0.6 * volume,
          reason: "broll" as const,
        })),
      ...pages.flatMap((page) =>
        page.words.flatMap((word) => {
          const sound = word.emphasis && kept(word.start) ? meaningSound(word.text) : null;
          return sound
            ? [{ at: toOutput(segments, word.start), sound, volume: 0.5 * volume, reason: "meaning" as const }]
            : [];
        }),
      ),
      ...pages.flatMap((page) => {
        const sound = page.entrance ? ENTRANCE_SOUND[page.entrance] : undefined;
        return sound && kept(page.start)
          ? [{ at: toOutput(segments, page.start), sound, volume: 0.3 * volume, reason: "entrance" as const }]
          : [];
      }),
      ...blockSounds(blocks, segments, volume),
    ];
    for (const sound of pickSounds(wanted, durationMs)) {
      sounds.push({ at: sound.at, sound: sound.sound, volume: sound.volume, variant: 0 });
    }
    sounds.sort((a, b) => a.at - b.at);
    // the recordings of a sound take turns, so that the same one is never heard twice in a row
    const turns: Partial<Record<SoundId, number>> = {};
    for (const sound of sounds) {
      const turn = turns[sound.sound] ?? 0;
      sound.variant = turn % SFX_MANIFEST[sound.sound].length;
      turns[sound.sound] = turn + 1;
    }
  }

  return { durationMs, zoom: plan.zoom, shots, punches, transitions, sounds };
}

function transitionKind(mode: TransitionMode, order: number): TransitionKind {
  if (mode === "off" || mode === "auto") return AUTO_ORDER[order % AUTO_ORDER.length]!;
  return mode;
}

// ---------------------------------------------------------------------------------------------
// Frame by frame

const ZOOM = {
  off: { alternate: 0, push: 0, punch: 0 },
  subtle: { alternate: 0.06, push: 0.035, punch: 0.045 },
  dynamic: { alternate: 0.12, push: 0.06, punch: 0.1 },
} as const;
// the slow push-in reaches its full amount over this time (a longer shot just keeps going slower)
const PUSH_MS = 6000;
const PUNCH_IN_MS = 110;
const PUNCH_HOLD_MS = 350;
const PUNCH_OUT_MS = 420;
export const MAX_ZOOM = 1.35;

const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function shotAt(shots: Shot[], t: number): Shot | undefined {
  let low = 0;
  let high = shots.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (shots[mid]!.start <= t) low = mid;
    else high = mid - 1;
  }
  return shots[low];
}

function punchAmount(punches: number[], t: number): number {
  let amount = 0;
  for (const at of punches) {
    if (at - PUNCH_IN_MS > t) break;
    const since = t - (at - PUNCH_IN_MS);
    if (since < PUNCH_IN_MS) amount = Math.max(amount, easeOut(since / PUNCH_IN_MS));
    else if (since < PUNCH_IN_MS + PUNCH_HOLD_MS) amount = 1;
    else if (since < PUNCH_IN_MS + PUNCH_HOLD_MS + PUNCH_OUT_MS) {
      amount = Math.max(
        amount,
        1 - easeInOut((since - PUNCH_IN_MS - PUNCH_HOLD_MS) / PUNCH_OUT_MS),
      );
    }
  }
  return amount;
}

// How much the video is enlarged at this moment (1 = as it is).
export function zoomAt(motion: MotionPlan, t: number): number {
  if (motion.zoom === "off") return 1;
  const amounts = ZOOM[motion.zoom];
  const shot = shotAt(motion.shots, t);
  if (!shot) return 1;
  const alternate = shot.index % 2 === 1 ? 1 + amounts.alternate : 1;
  const push = 1 + amounts.push * easeInOut(clamp01((t - shot.start) / PUSH_MS));
  const punch = 1 + amounts.punch * punchAmount(motion.punches, t);
  return Math.min(MAX_ZOOM, alternate * push * punch);
}

export type TransitionLook = {
  scale: number;
  blurPx: number;
  // in % of the frame width
  shiftX: number;
  // white light over the frame, 0 to 1
  flash: number;
  // 0 to 1: colour split and jitter
  glitch: number;
};

const NO_TRANSITION: TransitionLook = { scale: 1, blurPx: 0, shiftX: 0, flash: 0, glitch: 0 };

// Pseudo-random from a number (same frame = same value, in the preview and in the export).
function noise(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// What the transition around a cut does at this moment.
export function transitionAt(motion: MotionPlan, t: number): TransitionLook {
  const half = TRANSITION_MS / 2;
  const event = motion.transitions.find((e) => Math.abs(t - e.at) < half);
  if (!event) return NO_TRANSITION;
  const phase = (t - event.at) / half; // -1 .. 1, the cut at 0
  const strength = easeOut(1 - Math.abs(phase));
  switch (event.kind) {
    case "punch":
      return { ...NO_TRANSITION, scale: 1 + 0.16 * strength, blurPx: 2 * strength };
    case "flash":
      return { ...NO_TRANSITION, flash: 0.85 * strength, scale: 1 + 0.03 * strength };
    case "blur":
      return { ...NO_TRANSITION, blurPx: 16 * strength, scale: 1 + 0.05 * strength };
    case "whip":
      // leaves to the left, the next shot comes in from the right
      return {
        ...NO_TRANSITION,
        shiftX: (phase < 0 ? -1 : 1) * 14 * strength,
        blurPx: 10 * strength,
      };
    case "glitch": {
      const jitter = noise(Math.round(t / 33)) - 0.5;
      return { ...NO_TRANSITION, glitch: strength, shiftX: jitter * 5 * strength };
    }
  }
}
