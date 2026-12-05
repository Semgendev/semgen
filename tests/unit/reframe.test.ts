import { describe, expect, it } from "vitest";

import {
  buildFaceTrack,
  cropAround,
  resolveFaceTrack,
  trackAt,
  type FaceBox,
  type FaceFrame,
} from "@/features/reframe/track";
import { decodeYunet, toYunetInput, YUNET_SIZE } from "@/features/reframe/yunet";

const face = (x: number, y = 0.4, h = 0.2, score = 0.9): FaceBox => ({ x, y, w: h * 0.6, h, score });

// two images a second, like the analysis
function frames(seconds: number, at: (t: number) => FaceBox[]): FaceFrame[] {
  return Array.from({ length: seconds * 2 }, (_, index) => {
    const t = index * 500;
    return { t, faces: at(t) };
  });
}

describe("buildFaceTrack", () => {
  it("holds still on a person who barely moves", () => {
    const track = buildFaceTrack(frames(20, (t) => [face(0.3 + 0.01 * Math.sin(t / 700))]))!;
    expect(track.points.length).toBeLessThanOrEqual(3);
    for (const t of [0, 5000, 12000, 19500]) {
      expect(trackAt(track, t).x).toBeCloseTo(0.3, 1);
    }
  });

  it("pans smoothly to where the person went, without overshoot", () => {
    const track = buildFaceTrack(frames(20, (t) => [face(t < 10_000 ? 0.25 : 0.75)]))!;
    expect(trackAt(track, 6000).x).toBeCloseTo(0.25, 2);
    expect(trackAt(track, 16_000).x).toBeCloseTo(0.75, 2);
    let previous = trackAt(track, 0).x;
    for (let t = 0; t <= 20_000; t += 1000 / 30) {
      const x = trackAt(track, t).x;
      expect(x).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(x).toBeLessThanOrEqual(0.75 + 1e-9);
      // no jump between two images of a 30 fps video
      expect(Math.abs(x - previous)).toBeLessThan(0.015);
      previous = x;
    }
  });

  it("ignores a single wrong detection", () => {
    const track = buildFaceTrack(frames(10, (t) => [face(t === 4000 ? 0.9 : 0.4)]))!;
    expect(trackAt(track, 4000).x).toBeCloseTo(0.4, 2);
  });

  it("stays on the same person when someone of the same size is there too", () => {
    const track = buildFaceTrack(
      frames(10, (t) => [face(0.3, 0.4, 0.2), face(0.7, 0.4, t % 1000 ? 0.21 : 0.19)]),
    )!;
    const first = trackAt(track, 0).x;
    for (let t = 0; t <= 10_000; t += 500) expect(trackAt(track, t).x).toBeCloseTo(first, 2);
  });

  it("keeps the camera where it was while the face is lost", () => {
    const track = buildFaceTrack(frames(10, (t) => (t > 3000 && t < 7000 ? [] : [face(0.6)])))!;
    expect(trackAt(track, 5000).x).toBeCloseTo(0.6, 2);
  });

  it("gives nothing to follow without faces", () => {
    expect(buildFaceTrack(frames(10, () => []))).toBeNull();
    expect(buildFaceTrack(frames(30, (t) => (t === 1000 ? [face(0.5)] : [])))).toBeNull();
  });

  it("is a valid stored value", () => {
    const track = buildFaceTrack(frames(10, () => [face(0.5)]));
    expect(resolveFaceTrack(JSON.parse(JSON.stringify(track)))).toEqual(track);
    expect(resolveFaceTrack({ v: 2, points: [] })).toBeNull();
    expect(resolveFaceTrack(null)).toBeNull();
  });
});

describe("cropAround", () => {
  const wide = { width: 1920, height: 1080 };
  const tall = { width: 1080, height: 1920 };

  it("centres the face in a 9:16 frame cut from a 16:9 video", () => {
    const crop = cropAround({ x: 0.7, y: 0.4 }, wide, tall);
    // the window shows 31.6 % of the width, from 0.542 to 0.858: 0.542 / (1 - 0.316) = 79.2 %
    expect(crop.objectPosition.startsWith("79.")).toBe(true);
    expect(crop.originX).toBeCloseTo(50, 0);
  });

  it("never shows outside the picture", () => {
    expect(cropAround({ x: 0.02, y: 0.4 }, wide, tall).objectPosition.startsWith("0.00%")).toBe(true);
    expect(cropAround({ x: 0.99, y: 0.4 }, wide, tall).objectPosition.startsWith("100.00%")).toBe(
      true,
    );
  });

  it("puts the face a little above the middle when the height is cut", () => {
    const crop = cropAround({ x: 0.5, y: 0.5 }, tall, { width: 1920, height: 1080 });
    expect(crop.objectPosition.startsWith("50.00%")).toBe(true);
    expect(crop.originY).toBeCloseTo(42, 0);
  });
});

describe("decodeYunet", () => {
  it("reads one face from the 8 px grid and drops its duplicates", () => {
    const outputs: Record<string, Float32Array> = {};
    for (const stride of [8, 16, 32]) {
      const cells = (YUNET_SIZE / stride) ** 2;
      outputs[`cls_${stride}`] = new Float32Array(cells);
      outputs[`obj_${stride}`] = new Float32Array(cells);
      outputs[`bbox_${stride}`] = new Float32Array(cells * 4);
    }
    // a 64 px face centred at (320, 160) of a 640 x 360 picture, guessed by two neighbour cells
    const cols = YUNET_SIZE / 8;
    for (const [col, score] of [
      [40, 0.95],
      [39, 0.8],
    ] as const) {
      const index = 20 * cols + col;
      outputs.cls_8![index] = score;
      outputs.obj_8![index] = score;
      outputs.bbox_8!.set([320 / 8 - col, 0, Math.log(8), Math.log(8)], index * 4);
    }
    const faces = decodeYunet(outputs, { width: 640, height: 360 });
    expect(faces).toHaveLength(1);
    expect(faces[0]!.x).toBeCloseTo(0.5, 3);
    expect(faces[0]!.y).toBeCloseTo(160 / 360, 3);
    expect(faces[0]!.h).toBeCloseTo(64 / 360, 3);
    expect(faces[0]!.score).toBeCloseTo(0.95, 3);
  });

  it("turns BGR bytes into planes", () => {
    const bytes = new Uint8Array(YUNET_SIZE * YUNET_SIZE * 3);
    bytes.set([10, 20, 30, 40, 50, 60]);
    const input = toYunetInput(bytes);
    const plane = YUNET_SIZE * YUNET_SIZE;
    expect([input[0], input[1], input[plane], input[plane + 1], input[2 * plane]]).toEqual([
      10, 40, 20, 50, 30,
    ]);
  });
});
