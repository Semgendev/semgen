import { describe, expect, it } from "vitest";

import {
  brollUserPrompt,
  parseBrollAnswer,
  placeByHand,
  placementAt,
  resolveBroll,
  sanitizePlacements,
  sentencesOf,
  sniffBrollType,
  type BrollMedia,
} from "@/features/broll/plan";

const photo: BrollMedia = {
  id: "photo0001",
  kind: "image",
  ext: "jpg",
  width: 1200,
  height: 800,
  name: "tour.jpg",
};
const clip: BrollMedia = {
  id: "clip00001",
  kind: "video",
  ext: "mp4",
  width: 1080,
  height: 1920,
  durationMs: 2000,
  name: "plage.mp4",
};

const words = [
  { text: "Bonjour", start: 0, end: 400 },
  { text: "à", start: 450, end: 500 },
  { text: "tous.", start: 520, end: 900 },
  { text: "Hier", start: 1800, end: 2100 },
  { text: "je", start: 2150, end: 2250 },
  { text: "suis", start: 2300, end: 2500 },
  { text: "allé", start: 2550, end: 2800 },
  { text: "à", start: 2850, end: 2900 },
  { text: "la", start: 2950, end: 3000 },
  { text: "tour", start: 3050, end: 3400 },
  { text: "Eiffel.", start: 3450, end: 4000 },
  { text: "Puis", start: 5200, end: 5500 },
  { text: "la", start: 5550, end: 5600 },
  { text: "plage", start: 5650, end: 6200 },
  { text: "magnifique.", start: 6250, end: 7600 },
];

describe("b-roll", () => {
  it("cuts the transcript into sentences with their times", () => {
    const sentences = sentencesOf(words);
    expect(sentences).toHaveLength(3);
    expect(sentences[1]).toEqual({
      start: 1800,
      end: 4000,
      text: "Hier je suis allé à la tour Eiffel.",
    });
  });

  it("reads Claude's answer into placements on the sentences", () => {
    const sentences = sentencesOf(words);
    const answer =
      'Voici: {"placements":[{"media":0,"sentence":1,"layout":"card"},{"media":1,"sentence":2,"layout":"oops"},{"media":7,"sentence":0,"layout":"full"}]}';
    const placed = parseBrollAnswer(answer, sentences, [photo, clip]);
    expect(placed).toHaveLength(2);
    expect(placed?.[0]).toMatchObject({ media: "photo0001", layout: "card" });
    expect(placed?.[0]?.start).toBeGreaterThanOrEqual(1800);
    expect(placed?.[1]?.layout).toBe("full");
    expect(parseBrollAnswer("no json", sentences, [photo])).toBeNull();
    expect(brollUserPrompt(sentences, [photo, clip])).toContain('file "plage.mp4"');
  });

  it("keeps placements apart, inside the video, after the hook, a clip no longer than itself", () => {
    const kept = sanitizePlacements(
      [
        { media: "photo0001", start: 0, end: 3000, layout: "full" },
        { media: "clip00001", start: 3500, end: 9000, layout: "split" },
        { media: "photo0001", start: 4000, end: 6000, layout: "card" },
        { media: "unknown01", start: 8000, end: 9000, layout: "full" },
      ],
      [photo, clip],
      7000,
    );
    expect(kept).toEqual([
      { media: "photo0001", start: 1000, end: 3000, layout: "full" },
      { media: "clip00001", start: 4500, end: 6500, layout: "split" },
    ]);
    expect(placementAt(kept, 5000)?.media).toBe("clip00001");
    expect(placementAt(kept, 4000)).toBeNull();
  });

  it("adds one by hand, the overlapping ones give way", () => {
    const placements = placeByHand(
      [{ media: "clip00001", start: 4000, end: 6000, layout: "full" }],
      photo,
      5000,
      "card",
    );
    expect(placements).toEqual([{ media: "photo0001", start: 5000, end: 8000, layout: "card" }]);
  });

  it("knows a file from its first bytes, whatever its name says", () => {
    expect(sniffBrollType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image");
    expect(sniffBrollType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("image");
    expect(sniffBrollType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image");
    expect(sniffBrollType(new TextEncoder().encode("\0\0\0\x18ftypmp42"))).toBe("video");
    expect(sniffBrollType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe("video");
    expect(sniffBrollType(new TextEncoder().encode("<html><script>"))).toBeNull();
  });

  it("falls back on an empty b-roll for anything unknown", () => {
    expect(resolveBroll({ v: 2 }).media).toEqual([]);
    expect(resolveBroll(null).status).toBe("idle");
  });
});
