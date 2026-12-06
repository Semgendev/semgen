// Helpers for MODNet (portrait matting, Apache-2.0, models/modnet.onnx): it finds the person in an image
// and returns a soft mask (1 = person, 0 = background). Used by the cutout task, so the captions can pass
// BEHIND the person. Pure functions: no model here, they shape the data going in and coming out.

// MODNet needs sides that are multiples of 32
const STEP = 32;

// The size the model sees for a video frame: the short side close to `shortSide`, the shape kept,
// both sides rounded to a multiple of 32 (measured on a CPU: 224 x 384 ≈ 180 ms with 2 threads).
export function modnetSize(
  source: { width: number; height: number },
  shortSide = 224,
): { width: number; height: number } {
  const scale = shortSide / Math.min(source.width, source.height);
  const round = (value: number) => Math.max(STEP, Math.round((value * scale) / STEP) * STEP);
  return { width: round(source.width), height: round(source.height) };
}

// RGB bytes (FFmpeg rgb24, row after row) → the model input [1, 3, H, W], values in -1..1.
export function toModnetInput(rgb: Uint8Array, width: number, height: number): Float32Array {
  const pixels = width * height;
  if (rgb.length < pixels * 3) throw new Error("frame_too_small");
  const input = new Float32Array(pixels * 3);
  for (let index = 0; index < pixels; index++) {
    input[index] = rgb[index * 3]! / 127.5 - 1;
    input[pixels + index] = rgb[index * 3 + 1]! / 127.5 - 1;
    input[2 * pixels + index] = rgb[index * 3 + 2]! / 127.5 - 1;
  }
  return input;
}

// The model output (0..1 per pixel) → grey bytes, the alpha FFmpeg merges with the picture.
export function toMaskBytes(matte: Float32Array): Uint8Array {
  const bytes = new Uint8Array(matte.length);
  for (let index = 0; index < matte.length; index++) {
    bytes[index] = Math.round(Math.min(1, Math.max(0, matte[index]!)) * 255);
  }
  return bytes;
}

// A mask between two computed ones (the model runs on fewer frames than the video has): a simple
// blend, `at` 0 = first mask, 1 = second. Hides the steps without running the model on every frame.
export function blendMasks(first: Uint8Array, second: Uint8Array, at: number): Uint8Array {
  if (first.length !== second.length) throw new Error("mask_size_mismatch");
  const weight = Math.min(1, Math.max(0, at));
  const out = new Uint8Array(first.length);
  for (let index = 0; index < first.length; index++) {
    out[index] = Math.round(first[index]! * (1 - weight) + second[index]! * weight);
  }
  return out;
}
