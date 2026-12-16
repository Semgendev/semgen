import { describe, expect, it } from "vitest";

import { alignCustomText, wordsFromAlignment } from "@/features/forge/align";
import { canProduce, complianceChecklist } from "@/features/forge/compliance";
import { evenShots, joinArgs, mixArgs, repairShots, shotArgs, shotStarts } from "@/features/forge/edit";
import { describeEnergy, parseEnergy, parseShowinfoTimes, parseSilences, sampleTimes } from "@/features/forge/frames";
import { classifyLink } from "@/features/forge/links";
import { countWords, estimateSeconds, layoutNarration, staleBeats, textHash, wordBudget } from "@/features/forge/pacing";
import { extractJson } from "@/features/forge/prompts";
import { resolveScripts, resolveSettings, type Beat, type Narration, type Shot } from "@/features/forge/schemas";
import { withFallback } from "@/i18n/request";
import { classifyLicense } from "@/lib/freesound";

const beat = (id: string, text: string): Beat => ({ id, purpose: "progression", text, visual: "" });
const shot = (fields: Partial<Shot>): Shot => ({
  assetId: "a",
  in: 0,
  out: 2,
  duration: 2,
  zoom: "none",
  transition: "cut",
  sfx: null,
  reason: "",
  ...fields,
});

describe("forge pacing", () => {
  it("counts only real words", () => {
    expect(countWords("Bonjour — à tous , 42 fois !")).toBe(5);
  });

  it("gives a word budget that fits the duration and language", () => {
    const en = wordBudget(45, "en");
    const de = wordBudget(45, "de");
    expect(en.target).toBeGreaterThan(90);
    expect(en.target).toBeLessThan(120);
    expect(de.target).toBeLessThan(en.target);
    expect(en.min).toBeLessThan(en.target);
    expect(en.max).toBeGreaterThan(en.target);
    // a slower voice means fewer words, never a sped-up voice
    expect(wordBudget(45, "en", 0.9).target).toBeLessThan(en.target);
  });

  it("estimates seconds close to the budget it came from", () => {
    const budget = wordBudget(30, "fr");
    const text = Array.from({ length: budget.target }, () => "mot").join(" ");
    const seconds = estimateSeconds([beat("b1", text), beat("b2", "fin"), beat("b3", "là"), beat("b4", "ok")], "fr");
    expect(Math.abs(seconds - 30)).toBeLessThan(3);
  });

  it("hashes text ignoring spacing and detects stale beats", () => {
    expect(textHash(" Un  test ")).toBe(textHash("Un test"));
    expect(textHash("Un test")).not.toBe(textHash("Un autre test"));
    const narration: Narration = {
      scriptVersionId: "v1",
      voiceId: "voice",
      gapMs: 200,
      totalMs: 0,
      sections: [{ beatId: "b1", textHash: textHash("Un"), key: "k", durationMs: 1000, words: [] }],
    };
    expect(staleBeats([beat("b1", "Un"), beat("b2", "Deux")], narration, "voice")).toEqual(["b2"]);
    expect(staleBeats([beat("b1", "Un")], narration, "other")).toEqual(["b1"]);
    expect(staleBeats([beat("b1", "Changé")], narration, "voice")).toEqual(["b1"]);
  });

  it("lays out narration sections with gaps and absolute word times", () => {
    const layout = layoutNarration({
      gapMs: 200,
      sections: [
        { beatId: "b1", textHash: "", key: "", durationMs: 1000, words: [{ text: "a", start: 0.1, end: 0.4 }] },
        { beatId: "b2", textHash: "", key: "", durationMs: 2000, words: [{ text: "b", start: 0.5, end: 0.9 }] },
      ],
    });
    expect(layout.offsetsMs).toEqual([0, 1200]);
    expect(layout.totalMs).toBe(3200);
    expect(layout.words[1]).toEqual({ text: "b", start: 1.7, end: 2.1 });
    expect(layout.beatSpans[1]).toEqual({ beatId: "b2", start: 1.2, end: 3.2 });
  });
});

describe("forge alignment", () => {
  it("groups ElevenLabs characters into timed words", () => {
    const words = wordsFromAlignment({
      characters: ["H", "i", " ", "y", "o", "u", "!"],
      character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
      character_end_times_seconds: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7],
    });
    expect(words).toEqual([
      { text: "Hi", start: 0, end: 0.2 },
      { text: "you!", start: 0.3, end: 0.7 },
    ]);
  });

  it("times the user's own text on the spoken words without changing it", () => {
    const spoken = [
      { text: "The", start: 0, end: 0.2 },
      { text: "room", start: 0.2, end: 0.5 },
      { text: "was", start: 0.5, end: 0.7 },
      { text: "filthy.", start: 0.7, end: 1.2 },
    ];
    const shown = alignCustomText("The room was REALLY filthy!", spoken);
    expect(shown.map((word) => word.text)).toEqual(["The", "room", "was", "REALLY", "filthy!"]);
    expect(shown[1]).toEqual({ text: "room", start: 0.2, end: 0.5 });
    expect(shown[3]!.start).toBeGreaterThanOrEqual(0.7);
    expect(shown[3]!.start).toBeLessThanOrEqual(shown[4]!.start);
    expect(alignCustomText("", spoken)).toEqual([]);
  });
});

describe("forge frames", () => {
  it("keeps the first and last moments, scene changes, and fills the gaps", () => {
    const times = sampleTimes(60, [12.3, 12.5, 30], 10);
    expect(times[0]).toBeCloseTo(0.1);
    expect(times[times.length - 1]).toBeCloseTo(59.85);
    expect(times.some((t) => Math.abs(t - 12.55) < 0.01)).toBe(true);
    expect(times.length).toBeLessThanOrEqual(10);
    expect(times.length).toBeGreaterThanOrEqual(8);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("follows a long shot without cuts from start to end", () => {
    const times = sampleTimes(40, [], 8);
    expect(times.length).toBe(8);
    const gaps = times.slice(1).map((t, i) => t - times[i]!);
    expect(Math.max(...gaps)).toBeLessThan(12);
  });

  it("reads FFmpeg's output", () => {
    expect(parseShowinfoTimes("n:0 pts:1 pts_time:1.5 x\nn:1 pts_time:4.25")).toEqual([1.5, 4.25]);
    expect(parseSilences("silence_start: 1.2\nfoo\nsilence_end: 2.5 | silence_duration: 1.3")).toEqual([{ start: 1.2, end: 2.5 }]);
    const energy = parseEnergy("lavfi.astats.Overall.RMS_level=-60\nlavfi.astats.Overall.RMS_level=-inf\nlavfi.astats.Overall.RMS_level=-6");
    expect(energy).toEqual([0, 0, 0.9]);
    expect(describeEnergy([0.9, 0.9, 0.1], 2)).toBe("0-2s high, 2-3s silent");
  });
});

describe("forge compliance", () => {
  const base = {
    scriptApproved: true,
    narrationReady: true,
    assets: [{ kind: "video", rights: "owned" as const, storageKey: "u/p/asset-1.mp4" }],
    referenceKeys: ["u/p/ref-1.mp4"],
    musicRights: "licensed" as const,
  };

  it("lets a clean project through", () => {
    expect(canProduce(complianceChecklist(base))).toBe(true);
  });

  it("blocks unclear rights, reference footage, missing footage and an unapproved script", () => {
    expect(canProduce(complianceChecklist({ ...base, assets: [{ kind: "video", rights: "uncertain", storageKey: null }] }))).toBe(false);
    expect(canProduce(complianceChecklist({ ...base, assets: [{ kind: "video", rights: "owned", storageKey: "u/p/ref-1.mp4" }] }))).toBe(false);
    expect(canProduce(complianceChecklist({ ...base, assets: [] }))).toBe(false);
    expect(canProduce(complianceChecklist({ ...base, scriptApproved: false }))).toBe(false);
    expect(canProduce(complianceChecklist({ ...base, musicRights: "reference_only" }))).toBe(false);
    expect(canProduce(complianceChecklist({ ...base, musicRights: null }))).toBe(true);
  });
});

describe("forge edit", () => {
  const assets = [
    { id: "a", durationS: 10 },
    { id: "b", durationS: 4 },
  ];

  it("keeps shots inside their clips and ends exactly on the narration", () => {
    const shots = repairShots(
      [shot({ assetId: "a", in: 9, out: 14, duration: 3, transition: "fade" }), shot({ assetId: "b", in: 0, out: 1, duration: 4 }), shot({ assetId: "zzz" })],
      assets,
      8,
    );
    expect(shots).toHaveLength(2);
    expect(shots[0]!.transition).toBe("cut");
    for (const one of shots) {
      const asset = assets.find((a) => a.id === one.assetId)!;
      expect(one.out).toBeLessThanOrEqual(asset.durationS);
      const speed = (one.out - one.in) / one.duration;
      expect(speed).toBeGreaterThanOrEqual(0.249);
      expect(speed).toBeLessThanOrEqual(2.51);
    }
    expect(shots.reduce((sum, one) => sum + one.duration, 0)).toBeCloseTo(8, 2);
  });

  it("drops extra shots when the plan is longer than the narration", () => {
    const shots = repairShots([shot({ duration: 3 }), shot({ duration: 3 }), shot({ duration: 3 })], assets, 4);
    expect(shots.reduce((sum, one) => sum + one.duration, 0)).toBeCloseTo(4, 2);
  });

  it("cuts evenly on the beats when the AI plan is unusable", () => {
    const shots = evenShots(assets, [{ start: 0, end: 5 }, { start: 5.2, end: 9 }], 9.6);
    expect(shots.length).toBeGreaterThanOrEqual(3);
    expect(shots.reduce((sum, one) => sum + one.duration, 0)).toBeCloseTo(9.6, 2);
    expect(shotStarts(shots)[0]).toBe(0);
  });

  it("builds FFmpeg commands for a shot, the join and the mix", () => {
    const one = shotArgs({ source: "in.mp4", output: "out.mp4", shot: shot({ zoom: "in", transition: "flash" }), extraS: 0.3, width: 1080, height: 1920 });
    expect(one).toContain("in.mp4");
    expect(one.join(" ")).toContain("zoompan");
    expect(one.join(" ")).toContain("color=white");
    expect(one[one.indexOf("-frames:v") + 1]).toBe(String(Math.round(2.3 * 30)));

    const joined = joinArgs({ clips: ["1.mp4", "2.mp4", "3.mp4"], shots: [shot({}), shot({ transition: "fade" }), shot({})], output: "j.mp4" });
    const graph = joined[joined.indexOf("-filter_complex") + 1]!;
    expect(graph).toContain("xfade=transition=fade:duration=0.3:offset=2.000");
    expect(graph).toContain("concat=n=2");

    const mix = mixArgs({
      video: "v.mp4",
      narration: [{ file: "n1.mp3", offsetMs: 0 }, { file: "n2.mp3", offsetMs: 1500 }],
      music: { file: "m.mp3", volume: 0.2, ducking: true },
      sfx: [{ file: "s.mp3", atS: 2 }],
      sfxVolume: 0.5,
      voiceVolume: 1,
      totalS: 10,
      output: "o.mp4",
    });
    const mixGraph = mix[mix.indexOf("-filter_complex") + 1]!;
    expect(mixGraph).toContain("adelay=1500|1500");
    expect(mixGraph).toContain("sidechaincompress");
    expect(mixGraph).toContain("adelay=2000|2000");
    expect(mix).toContain("copy");
  });
});

describe("forge links and licences", () => {
  it("recognises YouTube and TikTok links only", () => {
    expect(classifyLink("https://youtu.be/abc123")?.kind).toBe("youtube");
    expect(classifyLink("https://www.youtube.com/watch?v=abc123&t=3")?.url).toBe("https://www.youtube.com/watch?v=abc123");
    expect(classifyLink("https://youtube.com/shorts/AbCdEf12")?.url).toBe("https://www.youtube.com/shorts/AbCdEf12");
    expect(classifyLink("https://www.tiktok.com/@user/video/123")?.kind).toBe("tiktok");
    expect(classifyLink("https://vm.tiktok.com/ZMabc/")?.kind).toBe("tiktok");
    expect(classifyLink("https://example.com/video.mp4")).toBeNull();
    expect(classifyLink("javascript:alert(1)")).toBeNull();
  });

  it("only accepts licences that allow commercial videos", () => {
    expect(classifyLicense("http://creativecommons.org/publicdomain/zero/1.0/")?.code).toBe("cc0");
    expect(classifyLicense("https://creativecommons.org/licenses/by/4.0/")?.code).toBe("cc-by");
    expect(classifyLicense("http://creativecommons.org/licenses/by-nc/3.0/")).toBeNull();
    expect(classifyLicense("http://creativecommons.org/licenses/sampling+/1.0/")).toBeNull();
  });
});

describe("forge schemas and helpers", () => {
  it("reads Claude's JSON even inside a code fence", () => {
    expect(extractJson('Sure:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json")).toThrow();
  });

  it("falls back to defaults and drops broken script versions", () => {
    expect(resolveSettings({ durationS: 9999 }).durationS).toBe(45);
    expect(resolveSettings({ language: "de", durationS: 30 })).toMatchObject({ language: "de", durationS: 30 });
    const versions = resolveScripts([
      { id: "v1", createdAt: "x", origin: "draft", beats: [beat("b1", "ok")], wordCount: 1, estimatedS: 1 },
      { id: "broken" },
    ]);
    expect(versions.map((version) => version.id)).toEqual(["v1"]);
  });

  it("fills missing texts of a language from English", () => {
    expect(withFallback({ a: { b: "x" } }, { a: { b: "y", c: "z" }, d: "w" })).toEqual({ a: { b: "x", c: "z" }, d: "w" });
  });
});

describe("curated voices", () => {
  it("offers ten voices per narration language, half men and half women, each with a free sample", async () => {
    const { curatedVoices, CURATED_VOICES } = await import("@/features/forge/voices");
    for (const language of ["fr", "en", "de"]) {
      const voices = curatedVoices(language);
      expect(voices).toHaveLength(10);
      expect(voices.filter((voice) => voice.gender === "female")).toHaveLength(5);
      expect(voices.every((voice) => voice.previewUrl.startsWith("https://"))).toBe(true);
    }
    expect(new Set(CURATED_VOICES.map((voice) => voice.id)).size).toBe(CURATED_VOICES.length);
  });
});
