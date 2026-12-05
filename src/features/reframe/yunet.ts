import type { FaceBox } from "./track";

// Reads the raw outputs of YuNet (OpenCV Zoo face detector, MIT, models/face_detection_yunet.onnx),
// the way OpenCV's FaceDetectorYN does: one guess per cell of three grids (8, 16 and 32 px).

export const YUNET_SIZE = 640;
export const YUNET_STRIDES = [8, 16, 32] as const;
const MIN_SCORE = 0.6;
const NMS_OVERLAP = 0.3;

export type YunetOutputs = Record<string, Float32Array>;

function overlap(a: FaceBox, b: FaceBox): number {
  const left = Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const right = Math.min(a.x + a.w / 2, b.x + b.w / 2);
  const top = Math.max(a.y - a.h / 2, b.y - b.h / 2);
  const bottom = Math.min(a.y + a.h / 2, b.y + b.h / 2);
  const inter = Math.max(0, right - left) * Math.max(0, bottom - top);
  return inter / (a.w * a.h + b.w * b.h - inter);
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

// The faces of one image. The picture was scaled to `shown` (width x height, top-left of the
// 640 x 640 input, the rest padded): boxes come back in fractions of the picture itself.
export function decodeYunet(
  outputs: YunetOutputs,
  shown: { width: number; height: number },
): FaceBox[] {
  const found: FaceBox[] = [];
  for (const stride of YUNET_STRIDES) {
    const cls = outputs[`cls_${stride}`];
    const obj = outputs[`obj_${stride}`];
    const bbox = outputs[`bbox_${stride}`];
    if (!cls || !obj || !bbox) continue;
    const cols = YUNET_SIZE / stride;
    for (let index = 0; index < cls.length; index++) {
      const score = Math.sqrt(clamp01(cls[index]!) * clamp01(obj[index]!));
      if (score < MIN_SCORE) continue;
      const row = Math.floor(index / cols);
      const col = index % cols;
      const cx = (col + bbox[index * 4]!) * stride;
      const cy = (row + bbox[index * 4 + 1]!) * stride;
      const w = Math.exp(bbox[index * 4 + 2]!) * stride;
      const h = Math.exp(bbox[index * 4 + 3]!) * stride;
      if (cx < 0 || cy < 0 || cx > shown.width || cy > shown.height) continue;
      found.push({
        x: cx / shown.width,
        y: cy / shown.height,
        w: w / shown.width,
        h: h / shown.height,
        score,
      });
    }
  }
  // the same face is guessed by several neighbouring cells: keep the surest
  found.sort((a, b) => b.score - a.score);
  const kept: FaceBox[] = [];
  for (const face of found) {
    if (kept.every((other) => overlap(face, other) < NMS_OVERLAP)) kept.push(face);
  }
  return kept;
}

// 640 x 640 BGR bytes (one image from FFmpeg) -> the model's input: planar float32, 0-255.
export function toYunetInput(bgr: Uint8Array): Float32Array {
  const pixels = YUNET_SIZE * YUNET_SIZE;
  const input = new Float32Array(3 * pixels);
  for (let index = 0; index < pixels; index++) {
    input[index] = bgr[index * 3]!;
    input[pixels + index] = bgr[index * 3 + 1]!;
    input[2 * pixels + index] = bgr[index * 3 + 2]!;
  }
  return input;
}
