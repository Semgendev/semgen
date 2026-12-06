import { spawn } from "node:child_process";
import { join } from "node:path";

import * as ort from "onnxruntime-node";

import type { FaceFrame } from "@/features/reframe/track";
import { bandLuma } from "@/features/captions/readable";
import { decodeYunet, toYunetInput, YUNET_SIZE } from "@/features/reframe/yunet";

// Looks for faces in a video, a few times a second: FFmpeg decodes it and hands over small 640 x 640
// images (the picture scaled down, padded at the right / bottom), YuNet finds the faces in each.
// Server only (Trigger.dev): the model runs on the CPU, about 30 ms per image.

export const FACE_SAMPLES_PER_SECOND = 2;
const FRAME_BYTES = YUNET_SIZE * YUNET_SIZE * 3;

// shipped with the task (trigger.config.ts, additionalFiles)
export const YUNET_MODEL_PATH = join(process.cwd(), "models", "face_detection_yunet_2023mar.onnx");

// Size of the picture inside the 640 x 640 image, as FFmpeg scales it (even sizes).
export function shownSize(source: { width: number; height: number }): {
  width: number;
  height: number;
} {
  const scale = YUNET_SIZE / Math.max(source.width, source.height);
  const even = (value: number) => Math.max(2, Math.floor((value * scale) / 2) * 2);
  return { width: even(source.width), height: even(source.height) };
}

export async function detectFaces(
  videoUrl: string,
  source: { width: number; height: number },
  options: {
    ffmpegPath?: string;
    modelPath?: string;
    onProgress?: (seconds: number) => void;
  } = {},
): Promise<FaceFrame[]> {
  const session = await ort.InferenceSession.create(options.modelPath ?? YUNET_MODEL_PATH, {
    intraOpNumThreads: 1,
  });
  const shown = shownSize(source);
  const child = spawn(options.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoUrl,
    "-an",
    "-vf",
    `fps=${FACE_SAMPLES_PER_SECOND},scale=${shown.width}:${shown.height},pad=${YUNET_SIZE}:${YUNET_SIZE}:0:0`,
    "-pix_fmt",
    "bgr24",
    "-f",
    "rawvideo",
    "pipe:1",
  ]);
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => (stderr = (stderr + chunk.toString()).slice(-2000)));
  const exited = new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });

  const frames: FaceFrame[] = [];
  let pending: Buffer = Buffer.alloc(0);
  for await (const chunk of child.stdout as AsyncIterable<Buffer>) {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    while (pending.length >= FRAME_BYTES) {
      const image = pending.subarray(0, FRAME_BYTES);
      pending = pending.subarray(FRAME_BYTES);
      const input = new ort.Tensor("float32", toYunetInput(image), [1, 3, YUNET_SIZE, YUNET_SIZE]);
      const result = await session.run({ input });
      const outputs: Record<string, Float32Array> = {};
      for (const [name, tensor] of Object.entries(result)) {
        if (tensor.data instanceof Float32Array) outputs[name] = tensor.data;
      }
      const t = Math.round((frames.length / FACE_SAMPLES_PER_SECOND) * 1000);
      frames.push({
        t,
        faces: decodeYunet(outputs, shown),
        // how bright the picture is, band by band: the captions keep readable colours on it
        bands: bandLuma(image, YUNET_SIZE, shown.width, shown.height),
      });
      if (frames.length % 20 === 0) options.onProgress?.(t / 1000);
    }
  }
  const code = await exited;
  await session.release();
  if (code !== 0) throw new Error(`ffmpeg_failed: ${stderr}`);
  return frames;
}
