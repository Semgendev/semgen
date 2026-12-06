import { z } from "zod";

import { READABLE_HALO_COLOR } from "./presets";
import type { CaptionFill, CaptionStyle, TextLook } from "./style";

// Readable on any video (Ashanti, 2026-12-06: "the red was too dark, we could not read it"). The
// server measures how bright the video is, band by band, twice a second (src/server/detect-faces.ts,
// stored in projects.scene_luma). Each caption then checks its colours against what is behind it:
// a colour that would not stand out is made lighter on a dark video, darker on a bright one, keeping
// its hue (a deep red becomes a vivid red), so the style stays recognisable. White text on a bright
// video keeps its colour and gets a stronger dark halo instead. Pure: same result in the preview
// and the export.

// Horizontal bands the picture is cut into (top to bottom), measured on its central part.
export const SCENE_BANDS = 8;
// sides of the picture left out of the measure (captions sit in the middle)
export const SCENE_SIDE_MARGIN = 0.2;

export const sceneLumaSchema = z.object({
  v: z.literal(1),
  stepMs: z.number().int().min(100).max(10_000),
  bands: z.literal(SCENE_BANDS),
  // brightness 0-255 of each band of each sample, sample after sample
  values: z.array(z.number().int().min(0).max(255)).max(200_000),
});
export type SceneLuma = z.infer<typeof sceneLumaSchema>;

export function resolveSceneLuma(value: unknown): SceneLuma | null {
  const parsed = sceneLumaSchema.safeParse(value);
  return parsed.success && parsed.data.values.length % SCENE_BANDS === 0 ? parsed.data : null;
}

// Mean brightness (0-255) of each band of one image, its central part only. image: packed pixels,
// 3 bytes each (blue, green, red when bgr), rowWidth pixels per row; the picture fills the top-left
// width x height corner.
export function bandLuma(
  image: Uint8Array,
  rowWidth: number,
  width: number,
  height: number,
  order: "bgr" | "rgb" = "bgr",
): number[] {
  const [r, b] = order === "bgr" ? [2, 0] : [0, 2];
  const x0 = Math.floor(width * SCENE_SIDE_MARGIN);
  const x1 = Math.ceil(width * (1 - SCENE_SIDE_MARGIN));
  const bands: number[] = [];
  for (let band = 0; band < SCENE_BANDS; band += 1) {
    const y0 = Math.floor((band * height) / SCENE_BANDS);
    const y1 = Math.max(y0 + 1, Math.floor(((band + 1) * height) / SCENE_BANDS));
    let sum = 0;
    let count = 0;
    // every 3rd pixel is plenty for a mean, and 9x faster
    for (let y = y0; y < y1; y += 3) {
      for (let x = x0; x < x1; x += 3) {
        const at = (y * rowWidth + x) * 3;
        sum +=
          0.2126 * (image[at + r] ?? 0) +
          0.7152 * (image[at + 1] ?? 0) +
          0.0722 * (image[at + b] ?? 0);
        count += 1;
      }
    }
    bands.push(count ? Math.round(sum / count) : 0);
  }
  return bands;
}

// The measures of the whole video, kept under the size the database accepts (a long video is
// sampled less often).
export function buildSceneLuma(samples: number[][], stepMs: number): SceneLuma | null {
  const valid = samples.filter((one) => one.length === SCENE_BANDS);
  if (valid.length === 0) return null;
  const every = Math.ceil(valid.length / 20_000);
  const kept = valid.filter((_, index) => index % every === 0);
  return { v: 1, stepMs: stepMs * every, bands: SCENE_BANDS, values: kept.flat() };
}

// When nothing was measured (older project): most videos of a person talking are rather dark
// behind the captions, so colours are checked against that.
export const DEFAULT_SCENE_LUMA = 0.24;

// How bright (0-1, as encoded) the video is behind a caption: the bands it covers (yPct is its
// centre, spanPct its height, in % of the frame), over the time it is on screen. The brightest
// moment counts more than the mean: a caption must stay readable when the scene lightens.
export function sceneLumaAt(
  scene: SceneLuma | null | undefined,
  startMs: number,
  endMs: number,
  yPct: number,
  spanPct = 14,
): number {
  if (!scene) return DEFAULT_SCENE_LUMA;
  const samples = scene.values.length / SCENE_BANDS;
  if (samples === 0) return DEFAULT_SCENE_LUMA;
  const first = Math.max(0, Math.min(samples - 1, Math.floor(startMs / scene.stepMs)));
  const last = Math.max(first, Math.min(samples - 1, Math.ceil(endMs / scene.stepMs)));
  const top = Math.max(0, Math.floor(((yPct - spanPct / 2) / 100) * SCENE_BANDS));
  const bottom = Math.min(SCENE_BANDS - 1, Math.floor(((yPct + spanPct / 2) / 100) * SCENE_BANDS));
  let sum = 0;
  let count = 0;
  let brightest = 0;
  for (let sample = first; sample <= last; sample += 1) {
    let row = 0;
    for (let band = top; band <= bottom; band += 1) {
      row += scene.values[sample * SCENE_BANDS + band] ?? 0;
    }
    const mean = row / (bottom - top + 1);
    sum += mean;
    count += 1;
    brightest = Math.max(brightest, mean);
  }
  const mean = count ? sum / count : 0;
  return (0.6 * mean + 0.4 * brightest) / 255;
}

// --- colours ---

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function rgbOf(hex: string): [number, number, number] {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
}

// relative luminance (WCAG) of "#RRGGBB"
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// relative luminance of a grey of this encoded brightness (0-1)
function greyLuminance(encoded: number): number {
  return linear(Math.max(0, Math.min(1, encoded)) * 255);
}

export function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? ((g - b) / d + (g < b ? 6 : 0)) / 6
      : max === g
        ? ((b - r) / d + 2) / 6
        : ((r - g) / d + 4) / 6;
  return [h, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const part = (t0: number) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    const v =
      t < 1 / 6
        ? p + (q - p) * 6 * t
        : t < 1 / 2
          ? q
          : t < 2 / 3
            ? p + (q - p) * (2 / 3 - t) * 6
            : p;
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${part(h + 1 / 3)}${part(h)}${part(h - 1 / 3)}`.toUpperCase();
}

// Lightest a coloured text is taken (HSL): a deep red becomes a vivid red, never a pink.
const MAX_TINT_LIGHTNESS = 0.58;

// Big caption text: WCAG asks 3:1 for large text.
export const MIN_CONTRAST = 3;

// The colour, made readable on a background of this brightness (0-1): lighter on a dark video,
// darker on a bright one, same hue. null = it cannot be fixed by its lightness without losing what
// it is (white or a pale tint on a bright video): a halo is needed instead.
export function readableColor(hex: string, backgroundLuma: number): string | null {
  const color = hex.slice(0, 7);
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return hex;
  const alpha = hex.slice(7);
  const back = greyLuminance(backgroundLuma);
  if (contrast(luminance(color), back) >= MIN_CONTRAST) return hex;
  const [h, s, l] = toHsl(color);
  const lighten = back < 0.18;
  // a neutral or pale colour on a bright video: darkening it would turn white into grey
  if (!lighten && (s < 0.25 || l > 0.8)) return null;
  // a colour stays a colour: past this lightness a red would turn pink, it then gets a halo too
  const ceiling = s < 0.25 ? 0.95 : Math.max(l, MAX_TINT_LIGHTNESS);
  let candidate = color;
  for (let step = 1; step <= 40; step += 1) {
    const next = lighten ? Math.min(ceiling, l + step * 0.0125) : Math.max(0.08, l - step * 0.0125);
    // a vivid colour stays vivid as it lightens
    candidate = fromHsl(h, lighten ? Math.min(1, s + step * 0.01) : s, next);
    if (contrast(luminance(candidate), back) >= MIN_CONTRAST) return candidate + alpha;
  }
  return lighten ? candidate + alpha : null;
}

function readableFill(fill: CaptionFill, backgroundLuma: number): CaptionFill | null {
  if (fill.type !== "solid") return fill;
  const color = readableColor(fill.color, backgroundLuma);
  return color === null ? null : color === fill.color ? fill : { ...fill, color };
}

// A soft dark halo around a corrected colour.
const SOFT_HALO = { color: READABLE_HALO_COLOR, blurEm: 0.3, offsetYEm: 0.02 };
// A strong dark halo, for light text on a bright video.
const HALO = { color: READABLE_HALO_COLOR, blurEm: 0.4, offsetYEm: 0.03 };

function readableLook(look: TextLook, backgroundLuma: number): TextLook {
  // the text sits on its own box (band, pill, marker): the box is what it is read against
  if (look.box && !look.box.drawMs) return look;
  if (look.liquid) return look;
  const fill = readableFill(look.fill, backgroundLuma);
  if (fill === look.fill) return look;
  const halo = look.shadow && look.shadow.blurEm >= HALO.blurEm ? look.shadow : HALO;
  if (fill === null) return { ...look, shadow: halo };
  // lightened as far as it may go and still short: a dark halo makes up the rest
  const color = fill.type === "solid" ? fill.color.slice(0, 7) : null;
  const short =
    color !== null && contrast(luminance(color), greyLuminance(backgroundLuma)) < MIN_CONTRAST;
  if (short) return { ...look, fill, shadow: halo };
  // a corrected colour always gets at least a soft halo: parts of the scene (hair, a hand) can be
  // brighter than the band's mean
  return { ...look, fill, shadow: look.shadow ?? SOFT_HALO };
}

function readablePartial(
  over: Partial<TextLook>,
  base: TextLook,
  backgroundLuma: number,
): Partial<TextLook> {
  if (!over.fill && !over.box && !over.shadow) return over;
  const merged = readableLook({ ...base, ...over }, backgroundLuma);
  return merged.fill === over.fill && merged.shadow === over.shadow
    ? over
    : { ...over, fill: merged.fill, shadow: merged.shadow };
}

// The style with every colour that would not stand out on this background made readable.
export function readableStyle(style: CaptionStyle, backgroundLuma: number): CaptionStyle {
  if (style.blend) return style;
  const base = readableLook(style.base, backgroundLuma);
  const emphasis = readableLook(style.emphasis, backgroundLuma);
  const closing = style.closing ? readableLook(style.closing, backgroundLuma) : undefined;
  const emphasisFills = style.emphasisFills?.map(
    (fill) => readableFill(fill, backgroundLuma) ?? fill,
  );
  const rows = style.rows && {
    band: readablePartial(style.rows.band, style.emphasis, backgroundLuma),
    serif: readablePartial(style.rows.serif, style.base, backgroundLuma),
    bold: readablePartial(style.rows.bold, style.emphasis, backgroundLuma),
  };
  return { ...style, base, emphasis, closing, emphasisFills, rows };
}
