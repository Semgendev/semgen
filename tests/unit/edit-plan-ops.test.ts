import { describe, expect, it } from "vitest";

import { buildMotionPlan } from "@/features/edit/motion-plan";
import {
  EMPTY_EDIT_PLAN,
  SOUND_DESIGN_ENABLED,
  resolveEditPlan,
  type EditPlan,
} from "@/features/edit/plan";
import {
  analyze,
  cutId,
  formatClock,
  magicEdit,
  summarize,
  toggleCut,
  toggleKind,
} from "@/features/edit/plan-ops";
import { sfxFile } from "@/features/edit/sounds";
import { SFX_MANIFEST } from "@/features/edit/sfx-manifest";
import { withTextMotion } from "@/features/edit/text-motion";
import { keptSegments } from "@/features/edit/timeline";

const say = (...items: [string, number, number][]) =>
  items.map(([text, start, end]) => ({ text, start, end }));

// a long pause after "Bonjour", a hesitation, then the end
const WORDS = say(["Bonjour.", 0, 500], ["euh", 3000, 3300], ["voilà.", 3400, 4000]);
const DURATION = 5000;

describe("analyze", () => {
  it("finds the cuts with the chosen pace, all on", () => {
    const plan = analyze(EMPTY_EDIT_PLAN, WORDS, DURATION, "normal");
    expect(plan.pace).toBe("normal");
    expect(plan.cuts.length).toBeGreaterThan(0);
    expect(plan.cuts.every((cut) => cut.on)).toBe(true);
    expect(plan.cuts.some((cut) => cut.kind === "filler")).toBe(true);
  });

  it("keeps the cuts made by hand and the cuts the user turned off", () => {
    const first = analyze(EMPTY_EDIT_PLAN, WORDS, DURATION, "normal");
    const refused = first.cuts[0]!;
    const withManual: EditPlan = {
      ...toggleCut(first, cutId(refused), false),
      cuts: [
        ...toggleCut(first, cutId(refused), false).cuts,
        { start: 4100, end: 4400, kind: "manual", confidence: 1, on: true },
      ],
    };
    const again = analyze(withManual, WORDS, DURATION, "normal");
    expect(again.cuts.find((cut) => cutId(cut) === cutId(refused))?.on).toBe(false);
    expect(again.cuts.some((cut) => cut.kind === "manual")).toBe(true);
    // sorted by time
    const starts = again.cuts.map((cut) => cut.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("remembers the analysis even when nothing has to be cut", () => {
    expect(EMPTY_EDIT_PLAN.analyzed).toBe(false);
    const fluent = say(
      ["Bonjour", 0, 400],
      ["tout", 420, 700],
      ["le", 720, 850],
      ["monde.", 870, 1300],
    );
    const plan = analyze(EMPTY_EDIT_PLAN, fluent, 1300, "normal");
    expect(plan.cuts).toEqual([]);
    expect(plan.analyzed).toBe(true);
    // old stored plans (without the field) still read
    expect(resolveEditPlan({ pace: "normal", cuts: [] }).analyzed).toBe(false);
  });

  it("the result is a valid stored plan", () => {
    const plan = analyze(EMPTY_EDIT_PLAN, WORDS, DURATION, "dynamic");
    expect(resolveEditPlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
  });
});

describe("magicEdit", () => {
  it("turns everything on, and keeps choices already made", () => {
    const plan = magicEdit(EMPTY_EDIT_PLAN, WORDS, DURATION);
    expect(plan.zoom).toBe("subtle");
    expect(plan.transitions).toBe("auto");
    // off until the sound design is redone (plan.ts SOUND_DESIGN_ENABLED)
    expect(plan.sound.on).toBe(SOUND_DESIGN_ENABLED);
    expect(plan.textMotion).toBe("varied");
    expect(plan.cuts.length).toBeGreaterThan(0);

    const chosen = magicEdit(
      { ...EMPTY_EDIT_PLAN, zoom: "dynamic", transitions: "glitch" },
      WORDS,
      DURATION,
    );
    expect(chosen.zoom).toBe("dynamic");
    expect(chosen.transitions).toBe("glitch");
  });
});

describe("toggles and summary", () => {
  it("turns a kind off and counts the time saved once", () => {
    const plan = analyze(EMPTY_EDIT_PLAN, WORDS, DURATION, "normal");
    const before = summarize(plan, DURATION);
    expect(before.savedMs).toBeGreaterThan(0);
    expect(before.outputMs + before.savedMs).toBe(DURATION);

    const off = toggleKind(plan, "silence", false);
    const after = summarize(off, DURATION);
    expect(after.byKind.silence.on).toBe(0);
    expect(after.savedMs).toBeLessThan(before.savedMs);
  });

  it("overlapping cuts are not counted twice", () => {
    const plan: EditPlan = {
      ...EMPTY_EDIT_PLAN,
      cuts: [
        { start: 1000, end: 2000, kind: "silence", confidence: 1, on: true },
        { start: 1500, end: 2500, kind: "manual", confidence: 1, on: true },
      ],
    };
    expect(summarize(plan, DURATION).savedMs).toBe(1500);
  });

  it("formats a time", () => {
    expect(formatClock(83500)).toBe("1:23.5");
    expect(formatClock(0)).toBe("0:00.0");
  });
});

describe("sounds", () => {
  it("every sound has recordings, and a whoosh or a riser peaks after its start", () => {
    for (const files of Object.values(SFX_MANIFEST)) expect(files.length).toBeGreaterThan(0);
    expect(SFX_MANIFEST.swell.every((file) => file.leadMs > 0)).toBe(true);
    expect(SFX_MANIFEST.hit.every((file) => file.leadMs === 0)).toBe(true);
    // any variant number gives a file
    expect(sfxFile("pop", 7).file).toMatch(/^pop-\d\.mp3$/);
    expect(sfxFile("pop", -1).file).toMatch(/^pop-\d\.mp3$/);
  });

  it.skipIf(!SOUND_DESIGN_ENABLED)("the recordings of a sound take turns", () => {
    const pages = [0, 1000, 2000, 3000].map((start) => ({
      start,
      end: start + 800,
      words: [{ text: "mot", start, end: start + 800, emphasis: false }],
      entrance: "typewriter" as const,
    }));
    const motion = buildMotionPlan({
      plan: { zoom: "off", transitions: "off", sound: { on: true, volume: 1 } },
      segments: keptSegments([], 4000),
      pages: pages as never,
    });
    const pops = motion.sounds.filter((sound) => sound.sound === "type");
    expect(pops.length).toBe(3);
    for (let i = 1; i < pops.length; i += 1) {
      expect(pops[i]!.variant).not.toBe(pops[i - 1]!.variant);
    }
  });

  it("no sound when the sound design is off", () => {
    const motion = buildMotionPlan({
      plan: { zoom: "dynamic", transitions: "auto", sound: { on: false, volume: 1 } },
      segments: keptSegments([{ start: 1000, end: 2000 }], 4000),
      pages: [],
    });
    expect(motion.sounds).toEqual([]);
  });
});

describe("withTextMotion", () => {
  it("varies the entrance within the style's family, never adds motion to a still style", () => {
    const pop = { animation: { in: "pop" as const } };
    expect(withTextMotion(pop as never, "varied")).toMatchObject({
      animation: { variants: expect.arrayContaining(["pop", "slam"]) },
    });
    expect(withTextMotion(pop as never, "style")).toBe(pop);
    const still = { animation: { in: "none" as const } };
    expect(withTextMotion(still as never, "varied")).toBe(still);
  });
});

describe("sound design switched off", () => {
  it("plays no sound even when a stored plan asked for it", () => {
    if (SOUND_DESIGN_ENABLED) return;
    const motion = buildMotionPlan({
      plan: { zoom: "dynamic", transitions: "auto", sound: { on: true, volume: 1 } },
      segments: keptSegments([], 10_000),
      pages: [],
    });
    expect(motion.sounds).toEqual([]);
  });
});
