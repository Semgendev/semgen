import { proposeCuts, type AutoCutKind, type Pace } from "./detect";
import { SOUND_DESIGN_ENABLED, planSegments, type EditCut, type EditPlan } from "./plan";
import { outputDuration } from "./timeline";
import type { TranscriptWord } from "../transcription/types";

// What the "Edit" tab does to the plan: pure, so that it is tested on its own.

type WordTiming = Pick<TranscriptWord, "text" | "start" | "end">;

// Finds the cuts again with this pace. The cuts made by hand stay; an automatic cut that was turned
// off stays off when it is found again (the user said no to it).
export function analyze(
  plan: EditPlan,
  words: WordTiming[],
  durationMs: number,
  pace: Pace,
): EditPlan {
  const refused = new Set(plan.cuts.filter((cut) => !cut.on && cut.kind !== "manual").map(cutId));
  const manual = plan.cuts.filter((cut) => cut.kind === "manual");
  const found: EditCut[] = proposeCuts(words, durationMs, pace).map((cut) => ({
    start: Math.round(cut.start),
    end: Math.round(cut.end),
    kind: cut.kind,
    confidence: cut.confidence,
    on: !refused.has(cutId(cut)),
  }));
  const cuts = [...found, ...manual].sort((a, b) => a.start - b.start);
  return { ...plan, pace, cuts, analyzed: true };
}

// The one-click edit: cuts, gentle zoom, transitions, sound design and varied text motion.
export function magicEdit(plan: EditPlan, words: WordTiming[], durationMs: number): EditPlan {
  const analyzed = analyze(plan, words, durationMs, plan.pace);
  return {
    ...analyzed,
    zoom: plan.zoom === "off" ? "subtle" : plan.zoom,
    transitions: plan.transitions === "off" ? "auto" : plan.transitions,
    sound: { on: SOUND_DESIGN_ENABLED, volume: plan.sound.volume },
    textMotion: "varied",
  };
}

export function cutId(cut: { start: number; end: number; kind: string }): string {
  return `${cut.kind}:${Math.round(cut.start)}-${Math.round(cut.end)}`;
}

export function toggleCut(plan: EditPlan, id: string, on: boolean): EditPlan {
  return {
    ...plan,
    cuts: plan.cuts.map((cut) => (cutId(cut) === id ? { ...cut, on } : cut)),
  };
}

export function toggleKind(plan: EditPlan, kind: EditCut["kind"], on: boolean): EditPlan {
  return {
    ...plan,
    cuts: plan.cuts.map((cut) => (cut.kind === kind ? { ...cut, on } : cut)),
  };
}

export type CutSummary = {
  // cuts that are on / found, per kind
  byKind: Record<AutoCutKind | "manual", { on: number; total: number }>;
  on: number;
  savedMs: number;
  outputMs: number;
};

export function summarize(plan: EditPlan, durationMs: number): CutSummary {
  const byKind: CutSummary["byKind"] = {
    silence: { on: 0, total: 0 },
    filler: { on: 0, total: 0 },
    stutter: { on: 0, total: 0 },
    retake: { on: 0, total: 0 },
    manual: { on: 0, total: 0 },
  };
  for (const cut of plan.cuts) {
    byKind[cut.kind].total += 1;
    if (cut.on) byKind[cut.kind].on += 1;
  }
  // overlapping cuts count once
  const outputMs = outputDuration(planSegments(plan, durationMs));
  return {
    byKind,
    on: plan.cuts.filter((cut) => cut.on).length,
    savedMs: Math.max(0, durationMs - outputMs),
    outputMs,
  };
}

// 83500 → "1:23.5"
export function formatClock(ms: number): string {
  const tenths = Math.max(0, Math.round(ms / 100));
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}
