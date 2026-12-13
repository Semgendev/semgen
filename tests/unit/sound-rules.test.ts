import { describe, expect, it } from "vitest";

import { buildMotionPlan } from "@/features/edit/motion-plan";
import { SFX_MANIFEST } from "@/features/edit/sfx-manifest";
import { BROLL_SOUND, SOUND_IDS, meaningSound, pickSounds } from "@/features/edit/sound-rules";
import { keptSegments } from "@/features/edit/timeline";

describe("sound rules", () => {
  it("every sound id has recordings", () => {
    for (const id of SOUND_IDS) expect(SFX_MANIFEST[id].length).toBeGreaterThan(0);
  });

  it("a key word gets the sound of what it means, in several languages", () => {
    expect(meaningSound("argent")).toBe("cash");
    expect(meaningSound("factures,")).toBe("cash");
    expect(meaningSound("Money!")).toBe("cash");
    expect(meaningSound("5000$")).toBe("cash");
    expect(meaningSound("jours")).toBe("clock");
    expect(meaningSound("time")).toBe("clock");
    expect(meaningSound("peur")).toBe("heartbeat");
    expect(meaningSound("Photo")).toBe("shutter");
    expect(meaningSound("idée")).toBe("ding");
    expect(meaningSound("écrire")).toBe("type");
    expect(meaningSound("jamais")).toBe("boom");
  });

  it("ordinary or ambiguous words stay silent", () => {
    for (const word of ["bonjour", "maison", "mai", "sat", "gun", "sir", "tag", "over", "parce", "", "..."]) {
      expect(meaningSound(word)).toBeNull();
    }
  });

  it("keeps the most meaningful sounds, never too close, about 10 a minute at most", () => {
    const wanted = Array.from({ length: 60 }, (_, i) => ({
      at: i * 1000,
      sound: "pop" as const,
      volume: 1,
      reason: i % 10 === 0 ? ("transition" as const) : ("entrance" as const),
    }));
    const kept = pickSounds(wanted, 60_000);
    expect(kept.length).toBe(10);
    // every transition survived
    expect(kept.filter((s) => s.reason === "transition").length).toBe(6);
    const close = pickSounds(
      [
        { at: 1000, sound: "type", volume: 1, reason: "entrance" },
        { at: 1100, sound: "whoosh", volume: 1, reason: "transition" },
      ],
      10_000,
    );
    expect(close.map((s) => s.sound)).toEqual(["whoosh"]);
  });

  it("no sound on a caption that just fades in, one on a b-roll and on a key word", () => {
    const motion = buildMotionPlan({
      plan: { zoom: "off", transitions: "off", sound: { on: true, volume: 1 } },
      segments: keptSegments([], 10_000),
      pages: [
        { start: 0, end: 900, entrance: "fade", words: [{ text: "Bonjour", start: 0, end: 900, emphasis: false }] },
        { start: 3000, end: 4000, entrance: "fade", words: [{ text: "argent", start: 3000, end: 4000, emphasis: true }] },
      ] as never,
      broll: [{ start: 6000, layout: "card" }],
    });
    expect(motion.sounds.map((s) => s.sound)).toEqual(["cash", "shutter"]);
    expect(BROLL_SOUND.editorial).toBe("paper");
  });
});
