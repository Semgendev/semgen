import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { fontFamily } from "../../captions/fonts";
import { SFX_MANIFEST } from "../../edit/sfx-manifest";
import type { SoundId } from "../../edit/sound-rules";
import { FR_WORDS } from "../fr-demo-words";

import * as C from "./motion-colors";

// Motion design demo v3 (2026-12-13), same French speaker as v2 (CC BY clip, MODNet cut-out).
// Built from the structure study of 40 reference videos + 40 Pinterest pins
// (capture/etude-structure/SYNTHESE-*.md, capture/etude-pinterest/RAPPORT.md). One idea per scene,
// one technique per idea, a visual event every 1.5–2.5 s, and every sound placed for its MEANING:
//  hook punch-in + stamp (B5, W1-2) · chat bubbles (B9) · excuse list crossed out then "tidied"
//  away (A9, P rangement) · white flash + B&W + hand-drawn ellipse (B8, P8) · frame shrink + RGB
//  glitch (W2-4) · iOS reminder notification (B9) · light leak into a paper page (D5) · flying
//  calendar with speed lines · speaker shrinks into a card while editorial type writes beside it
//  (W2-7, D1 duo serif + condensed) · days panel · word roulette (P3) · red stamps · wake-up flash ·
//  black + glowing red word (W1-10, D9) · end card with a painted strike-through to-do list (D10).
// Captions: block always centred, words grey → white as they are said (W2-1), key word in a serif
// italic ember pill (A2/B2 three-level hierarchy).

export const FR_DEMO_V3_ID = "FrDemoV3";
export const FR_DEMO_V3_DURATION_S = 46.4;

const FPS = 30;
const f = (s: number) => Math.round(s * FPS);
const asset = (name: string) => staticFile(`_dev/motion/${name}`);
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN = Easing.bezier(0.7, 0, 0.84, 0);

const SANS = fontFamily({ font: "inter-tight", weight: 800, italic: false });
const SANS_MID = fontFamily({ font: "inter-tight", weight: 600, italic: false });
const SERIF = fontFamily({ font: "instrument", weight: 400, italic: true });
const DISPLAY = fontFamily({ font: "anton", weight: 400, italic: false });
const HAND = fontFamily({ font: "caveat", weight: 700, italic: false });
const MARKER = fontFamily({ font: "permanent-marker", weight: 400, italic: false });

function ramp(frame: number, from: number, frames: number, easing = OUT): number {
  return interpolate(frame, [from, from + frames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });
}
const within = (t: number, [a, b]: [number, number]) => t >= a && t < b;

// ---------------------------------------------------------------------------------------------
// Timeline of the "big" states (seconds)
const BW: [number, number][] = [
  [11.9, 14.5],
  [40.42, 42.84],
];
const BLUR_PANEL: [number, number] = [31.15, 35.95];
const ROULETTE: [number, number] = [35.95, 37.86];
const PAGE: [number, number] = [17.55, 23.35];
const CARD_MODE: [number, number] = [26.05, 31.2];
const BLACK: [number, number] = [42.84, 43.66];
const END: [number, number] = [43.66, FR_DEMO_V3_DURATION_S];
// captions are hidden where the screen already writes the words
const NO_CAPTIONS: [number, number][] = [
  PAGE,
  CARD_MODE,
  ROULETTE,
  BLACK,
  END,
  [11.9, 13.15],
  [37.86, 38.7],
];

// Camera: jump cuts between 3 framings (100 / 118 / 135 %), never the same twice in a row (W2-10),
// a slow push inside each shot, 4-frame punches on stamps, a 12-frame opening punch (B10).
type Shot = { at: number; scale: number; punch?: boolean };
const SHOTS: Shot[] = [
  { at: 0, scale: 1.12, punch: true },
  { at: 2.2, scale: 1.0 },
  { at: 4.6, scale: 1.18 },
  { at: 8.78, scale: 1.0 },
  { at: 11.26, scale: 1.35 },
  { at: 11.96, scale: 1.0, punch: true },
  { at: 13.15, scale: 1.0 },
  { at: 14.54, scale: 1.18 },
  { at: 23.4, scale: 1.12 },
  { at: 31.15, scale: 1.0 },
  { at: 35.95, scale: 1.18 },
  { at: 37.88, scale: 1.0, punch: true },
  { at: 38.24, scale: 1.06, punch: true },
  { at: 38.7, scale: 1.0 },
  { at: 40.42, scale: 1.35 },
  { at: 41.5, scale: 1.18 },
];

function cameraAt(frame: number) {
  const t = frame / FPS;
  let index = 0;
  for (let i = 0; i < SHOTS.length; i += 1) if (SHOTS[i]!.at <= t) index = i;
  const shot = SHOTS[index]!;
  const next = SHOTS[index + 1]?.at ?? FR_DEMO_V3_DURATION_S;
  const push = 0.04 * ((t - shot.at) / Math.max(1, next - shot.at));
  const since = frame - f(shot.at);
  const overshoot = shot.punch
    ? index === 0
      ? interpolate(since, [0, 12], [0.1, 0], { extrapolateRight: "clamp", easing: OUT })
      : interpolate(since, [0, 2, 6], [0.07, 0.03, 0], { extrapolateRight: "clamp" })
    : 0;
  const bw = BW.some((range) => within(t, range));
  const band = (range: [number, number], inF = 8, outF = 6) =>
    interpolate(
      frame,
      [f(range[0]), f(range[0]) + inF, f(range[1]) - outF, f(range[1])],
      [0, 1, 1, 0],
      {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      },
    );
  const panel = band(BLUR_PANEL);
  const roulette = band(ROULETTE, 6, 4);
  return {
    scale: shot.scale + push + overshoot,
    bw,
    blur: 26 * panel + 16 * roulette,
    dim: 1 - 0.42 * panel - 0.5 * roulette,
  };
}

// Where the whole picture sits: full frame, the "repeat" shrink (13.15 s), the card beside the
// editorial text (26 s), the end card (43.7 s).
function frameBox(
  frame: number,
  fps: number,
): { scale: number; x: number; y: number; radius: number } {
  const t = frame / FPS;
  // repeat: shrink twice
  const r1 = ramp(frame, f(13.15), 5);
  const r2 = ramp(frame, f(14.02), 5);
  const rBack = frame >= f(14.5) ? 1 : 0;
  let scale = 1 - (0.12 * r1 + 0.1 * r2) * (1 - rBack);
  let x = 0;
  let y = 0;
  // card mode: the speaker becomes a rounded card on the left (spring), comes back full screen
  if (t >= CARD_MODE[0] - 0.05 && t < CARD_MODE[1] + 0.4) {
    const enter = spring({
      frame: frame - f(CARD_MODE[0]),
      fps,
      config: { damping: 16, stiffness: 120 },
    });
    const leave = spring({
      frame: frame - f(CARD_MODE[1]),
      fps,
      config: { damping: 18, stiffness: 140 },
    });
    const p = enter * (1 - leave);
    scale = 1 - 0.5 * p;
    x = 0;
    y = -0.2 * p;
  }
  // end card: the picture shrinks on a dark warm background (D10)
  if (t >= END[0]) {
    const p = spring({ frame: frame - f(END[0]), fps, config: { damping: 15, stiffness: 110 } });
    scale = 1 - 0.46 * p;
    y = -0.17 * p;
  }
  return { scale, x, y, radius: scale < 0.995 ? 44 : 0 };
}

function Speaker({ behind }: { behind: ReactNode }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const cam = cameraAt(frame);
  const box = frameBox(frame, fps);
  const filter = [
    cam.bw ? "grayscale(1) contrast(1.2) brightness(1.02)" : "saturate(1.08) contrast(1.05)",
    cam.blur > 0.1 ? `blur(${cam.blur.toFixed(1)}px)` : "",
    cam.dim < 0.999 ? `brightness(${cam.dim.toFixed(3)})` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const layer: CSSProperties = {
    transform: `scale(${cam.scale.toFixed(4)})`,
    transformOrigin: "50% 38%",
    filter,
  };
  return (
    <AbsoluteFill
      style={{
        transform: `translate(${(box.x * width).toFixed(1)}px, ${(box.y * height).toFixed(1)}px) scale(${box.scale.toFixed(4)})`,
        borderRadius: box.radius,
        overflow: "hidden",
        boxShadow: box.scale < 0.995 ? C.CARD_SHADOW : undefined,
      }}
    >
      <AbsoluteFill style={layer}>
        <OffthreadVideo src={asset("fr-speaker.mp4")} />
      </AbsoluteFill>
      {behind}
      <AbsoluteFill style={layer}>
        <OffthreadVideo src={asset("fr-speaker-cutout.webm")} transparent muted />
      </AbsoluteFill>
      {cam.bw ? <AbsoluteFill style={{ background: C.VIGNETTE }} /> : null}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------------------------------------
// Captions (W2-1 + A2): centred block, words ghost → white as they are said, no jump; the key word
// is a serif italic in an ember pill that wipes open, 1.16× bigger.

type Block = { from: number; to: number; key?: [number, number] };
const BLOCKS: Block[] = [
  { from: 0, to: 3, key: [1, 1] },
  { from: 4, to: 7 },
  { from: 8, to: 13, key: [13, 13] },
  { from: 14, to: 19, key: [19, 19] },
  { from: 20, to: 24, key: [24, 24] },
  { from: 25, to: 30 },
  { from: 31, to: 38, key: [34, 34] },
  { from: 39, to: 42 },
  { from: 45, to: 52, key: [51, 52] },
  { from: 53, to: 57, key: [54, 55] },
  { from: 74, to: 81, key: [81, 81] },
  { from: 99, to: 104, key: [103, 104] },
  { from: 105, to: 108 },
  { from: 109, to: 114, key: [114, 114] },
  { from: 122, to: 128, key: [127, 128] },
  { from: 129, to: 133, key: [133, 133] },
  { from: 134, to: 136, key: [135, 136] },
];

type Token = { text: string; start: number; key: boolean };

function blockTokens(block: Block): Token[] {
  const tokens: Token[] = [];
  for (let i = block.from; i <= block.to; i += 1) {
    const word = FR_WORDS[i]!;
    const key = block.key ? i >= block.key[0] && i <= block.key[1] : false;
    const last = tokens.at(-1);
    if (last && /^\d+$/.test(last.text) && /^000/.test(word.w)) {
      last.text = `${last.text} ${word.w}`;
      continue;
    }
    tokens.push({ text: key ? word.w.replace(/[,.]$/, "") : word.w, start: word.s, key });
  }
  return tokens;
}

function blockLines(tokens: Token[], maxChars = 17): Token[][] {
  const lines: Token[][] = [[]];
  let length = 0;
  for (const token of tokens) {
    const line = lines.at(-1)!;
    if (line.length > 0 && length + token.text.length + 1 > maxChars) {
      lines.push([token]);
      length = token.text.length;
    } else {
      line.push(token);
      length += token.text.length + (line.length > 1 ? 1 : 0);
    }
  }
  return lines;
}

function blockSpan(index: number): [number, number] {
  const block = BLOCKS[index]!;
  const start = FR_WORDS[block.from]!.s - 0.12;
  const nextStart = BLOCKS[index + 1]
    ? FR_WORDS[BLOCKS[index + 1]!.from]!.s - 0.12
    : FR_DEMO_V3_DURATION_S;
  return [start, Math.min(nextStart, FR_WORDS[block.to]!.e + 0.6)];
}

function CaptionWord({
  token,
  size,
  blockStart,
}: {
  token: Token;
  size: number;
  blockStart: number;
}) {
  const frame = useCurrentFrame();
  const at = f(token.start - 0.03);
  // the whole block appears at once in ghost (read ahead), each word lights up when said
  const lit = ramp(frame, at, 5);
  const appear = ramp(frame, f(blockStart), 5);
  const base: CSSProperties = {
    display: "inline-block",
    margin: "0 0.12em",
    opacity: appear,
    filter: appear < 0.999 ? `blur(${((1 - appear) * 6).toFixed(2)}px)` : undefined,
  };
  if (!token.key) {
    return (
      <span
        style={{
          ...base,
          fontFamily: SANS,
          color: lit > 0.5 ? C.WHITE : C.CAPTION_GHOST,
          textShadow: lit > 0.5 ? C.CAPTION_SHADOW : undefined,
        }}
      >
        {token.text}
      </span>
    );
  }
  const wipe = ramp(frame, at - 2, 6);
  const pop = interpolate(frame, [at, at + 3, at + 8], [1, 1.08, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <span
      style={{
        ...base,
        position: "relative",
        padding: "0 0.26em",
        fontSize: size * 1.16,
        transform: `scale(${pop.toFixed(4)})`,
      }}
    >
      <span
        style={{
          position: "absolute",
          inset: "0.06em 0 0.02em 0",
          borderRadius: "0.24em",
          background: C.EMBER_PILL,
          boxShadow: C.EMBER_PILL_GLOW,
          clipPath: `inset(0 ${((1 - wipe) * 100).toFixed(2)}% 0 0 round 0.24em)`,
        }}
      />
      <span
        style={{
          position: "relative",
          fontFamily: SERIF,
          color: lit > 0.3 ? C.WHITE : C.CAPTION_GHOST,
          letterSpacing: "-0.01em",
        }}
      >
        {token.text}
      </span>
    </span>
  );
}

function Captions() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / FPS;
  if (NO_CAPTIONS.some((range) => within(t, range))) return null;
  const index = BLOCKS.findIndex((_, i) => within(t, blockSpan(i)));
  if (index < 0) return null;
  const [start, end] = blockSpan(index);
  const out = ramp(frame, f(end) - 4, 4, IN);
  const size = Math.round(width * 0.074);
  const lines = blockLines(blockTokens(BLOCKS[index]!));
  const stagger = lines.length > 1 ? 0.42 : 0;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: C.BOTTOM_SHADE, top: "52%", opacity: 1 - out }} />
      <div
        style={{
          position: "absolute",
          top: height * 0.7,
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          fontSize: size,
          lineHeight: 1.12,
          letterSpacing: "-0.02em",
          opacity: 1 - out,
          filter: out > 0.001 ? `blur(${(out * 8).toFixed(2)}px)` : undefined,
        }}
      >
        {lines.map((line, i) => {
          const shift =
            lines.length === 1 ? 0 : interpolate(i, [0, lines.length - 1], [-stagger, stagger]);
          return (
            <div
              key={i}
              style={{ whiteSpace: "nowrap", transform: `translateX(${shift.toFixed(3)}em)` }}
            >
              {line.map((token, j) => (
                <CaptionWord key={j} token={token} size={size} blockStart={start} />
              ))}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------------------------------------
// Behind the head

function TitleBehind({
  text,
  at,
  end,
  top,
  size,
  fill = "ink",
  slam = false,
}: {
  text: string;
  at: number;
  end: number;
  top: number;
  size: number;
  fill?: "ink" | "ember" | "white" | "red";
  slam?: boolean;
}) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const start = f(at);
  if (frame < start - 1 || frame > f(end)) return null;
  const p = ramp(frame, start, slam ? 4 : 10);
  const out = ramp(frame, f(end) - 6, 6, IN);
  const fit = Math.min(size, 0.92 / (text.length * 0.47));
  const scale = slam ? interpolate(p, [0, 1], [1.7, 1]) : interpolate(p, [0, 1], [1.14, 1]);
  const drift = (frame - start) * 0.0006; // micro parallax (B1)
  const color: CSSProperties =
    fill === "ember"
      ? {
          backgroundImage: C.EMBER_TEXT_FILL,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }
      : fill === "white"
        ? { color: C.WHITE }
        : fill === "red"
          ? { color: C.STAMP_RED }
          : { color: C.TITLE_INK };
  return (
    <div
      style={{
        position: "absolute",
        top: height * top,
        left: 0,
        right: 0,
        textAlign: "center",
        fontFamily: DISPLAY,
        fontSize: width * fit,
        lineHeight: 0.92,
        textTransform: "uppercase",
        letterSpacing: `${(0.06 * (1 - p) - 0.005).toFixed(3)}em`,
        transform: `scale(${(scale + drift).toFixed(4)})`,
        opacity: (slam ? Math.min(1, p * 2) : p) * (1 - out),
        clipPath: slam
          ? undefined
          : `inset(0 ${((1 - p) * 50).toFixed(2)}% 0 ${((1 - p) * 50).toFixed(2)}%)`,
        filter: out > 0 ? `blur(${(out * 10).toFixed(1)}px)` : undefined,
        ...color,
      }}
    >
      {text}
    </div>
  );
}

// hand-drawn ellipse around a word (P8): the stroke traces in 14 frames, slightly open
function HandEllipse({
  at,
  end,
  cx,
  cy,
  w,
  h,
}: {
  at: number;
  end: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (frame < f(at) || frame > f(end)) return null;
  const p = ramp(frame, f(at), 14, Easing.inOut(Easing.cubic));
  const out = ramp(frame, f(end) - 5, 5, IN);
  return (
    <svg
      width={width}
      height={height}
      style={{ position: "absolute", inset: 0, opacity: 1 - out }}
      viewBox={`0 0 ${width} ${height}`}
    >
      <path
        d={`M ${cx - w * 0.42} ${cy - h * 0.38} C ${cx - w * 0.1} ${cy - h * 0.62}, ${cx + w * 0.55} ${cy - h * 0.55}, ${cx + w * 0.52} ${cy - h * 0.02} C ${cx + w * 0.5} ${cy + h * 0.5}, ${cx - w * 0.25} ${cy + h * 0.62}, ${cx - w * 0.5} ${cy + h * 0.2} C ${cx - w * 0.6} ${cy - h * 0.05}, ${cx - w * 0.5} ${cy - h * 0.4}, ${cx - w * 0.2} ${cy - h * 0.5}`}
        fill="none"
        stroke={C.EMBER}
        strokeWidth={16}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - p}
        style={{ filter: `drop-shadow(${C.EMBER_PILL_GLOW.split(",")[0]})` }}
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------
// Scenes in front of the person

// 0.0 s — hook: red stamp "REPORTÉ" slammed on the picture, rotated −8° → −5° (B5)
function HookStamp() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const start = f(0.6);
  if (frame < start || frame > f(2.25)) return null;
  const p = ramp(frame, start, 5);
  const out = ramp(frame, f(2.1), 5, IN);
  const scale = interpolate(p, [0, 1], [1.6, 1]);
  const rotate = interpolate(p, [0, 1], [-11, -6]);
  return (
    <div
      style={{
        position: "absolute",
        left: width * 0.5,
        top: height * 0.585,
        transform: `translate(-50%, -50%) rotate(${rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
        opacity: Math.min(1, p * 2) * (1 - out),
        border: `12px solid ${C.STAMP_RED}`,
        borderRadius: 22,
        padding: "8px 34px 0",
        fontFamily: DISPLAY,
        fontSize: width * 0.16,
        lineHeight: 1.05,
        color: C.STAMP_RED,
        letterSpacing: "0.02em",
        textShadow: C.STAMP_RED_GLOW,
        boxShadow: C.STAMP_RED_GLOW,
        mixBlendMode: "screen",
      }}
    >
      REPORTÉ
    </div>
  );
}

// 2.2 s — "patati, patata": chat bubbles pop in turn, a typing bubble, then they fly away (B9)
function Bubbles() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (frame < f(2.15) || frame > f(4.75)) return null;
  const leave = ramp(frame, f(4.5), 7, IN);
  const bubble = (at: number, text: string, side: "left" | "right", y: number) => {
    const s = spring({
      frame: frame - f(at),
      fps,
      config: { damping: 12, stiffness: 220, mass: 0.6 },
    });
    if (frame < f(at)) return null;
    return (
      <div
        key={text}
        style={{
          position: "absolute",
          top: height * y,
          [side]: width * 0.08,
          transform: `scale(${(s * (1 - leave * 0.3)).toFixed(4)}) translateY(${(-leave * 160).toFixed(1)}px)`,
          transformOrigin: side === "left" ? "0% 100%" : "100% 100%",
          opacity: 1 - leave,
          padding: "26px 40px",
          borderRadius: 48,
          [side === "left" ? "borderBottomLeftRadius" : "borderBottomRightRadius"]: 10,
          background: side === "left" ? C.GLASS_FILL : C.EMBER_PILL,
          color: side === "left" ? C.TITLE_INK : C.WHITE,
          fontFamily: SANS,
          fontSize: width * 0.06,
          boxShadow: C.GLASS_DROP,
        }}
      >
        {text}
      </div>
    );
  };
  const dotsAt = f(3.35);
  const dots =
    frame >= dotsAt ? (
      <div
        style={{
          position: "absolute",
          top: height * 0.36,
          left: width * 0.08,
          display: "flex",
          gap: 14,
          padding: "30px 38px",
          borderRadius: 48,
          background: C.GLASS_FILL,
          boxShadow: C.GLASS_DROP,
          transform: `scale(${spring({ frame: frame - dotsAt, fps, config: { damping: 14, stiffness: 200 } }).toFixed(4)})`,
          transformOrigin: "0% 100%",
          opacity: 1 - leave,
        }}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              width: 22,
              height: 22,
              borderRadius: 99,
              backgroundColor: C.TITLE_INK,
              opacity: 0.3 + 0.7 * Math.max(0, Math.sin((frame - dotsAt) / 3 - i * 0.9)),
            }}
          />
        ))}
      </div>
    ) : null;
  return (
    <AbsoluteFill>
      {bubble(2.22, "patati…", "left", 0.14)}
      {bubble(2.8, "patata…", "right", 0.25)}
      {dots}
    </AbsoluteFill>
  );
}

// 5.2 s — the excuse list: each excuse is a glass pill that pops, then gets a red ✗ (A9); on
// "il y a toujours quelque chose" the whole list tips 90° and slides away as decor (P "rangement").
const EXCUSES = [
  { at: 5.24, icon: "microbe_3d.png", label: "Le Covid" },
  { at: 6.34, icon: "house_3d.png", label: "Le confinement" },
  { at: 7.42, icon: "chart_decreasing_3d.png", label: "La crise" },
  { at: 8.08, icon: "", label: "Si…" },
  { at: 8.54, icon: "", label: "Ça…" },
];
function ExcuseList() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (frame < f(4.95) || frame > f(10.1)) return null;
  const head = ramp(frame, f(4.95), 8);
  const tidy = spring({ frame: frame - f(8.88), fps, config: { damping: 16, stiffness: 110 } });
  const gone = ramp(frame, f(9.7), 8, IN);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: height * 0.04,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transformOrigin: "50% 30%",
        transform: `translateX(${(-tidy * width * 0.42 - gone * width * 0.4).toFixed(1)}px) rotate(${(tidy * -90).toFixed(2)}deg) scale(${(1 - tidy * 0.45).toFixed(3)})`,
        opacity: 1 - gone,
        filter: tidy > 0.01 ? `blur(${(tidy * 3).toFixed(1)}px)` : undefined,
      }}
    >
      <div
        style={{
          fontFamily: HAND,
          fontSize: width * 0.075,
          color: C.WHITE,
          textShadow: C.CAPTION_SHADOW,
          opacity: head,
          transform: `translateY(${((1 - head) * 20).toFixed(1)}px) rotate(-3deg)`,
          marginBottom: 14,
        }}
      >
        Mes excuses :
      </div>
      {EXCUSES.map((item) => {
        const start = f(item.at - 0.04);
        if (frame < start) return null;
        const s = spring({
          frame: frame - start,
          fps,
          config: { damping: 12, stiffness: 190, mass: 0.7 },
        });
        const cross = ramp(frame, start + 7, 5);
        return (
          <div
            key={item.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              marginBottom: 14,
              padding: "12px 26px 12px 14px",
              width: "fit-content",
              borderRadius: 999,
              background: C.GLASS_FILL,
              boxShadow: C.GLASS_DROP,
              transform: `translateX(${((1 - s) * -80).toFixed(1)}px) scale(${(0.7 + 0.3 * s).toFixed(3)})`,
              opacity: Math.min(1, s * 1.6),
              position: "relative",
            }}
          >
            {item.icon ? (
              <Img
                src={asset(item.icon)}
                style={{ width: 70, height: 70, filter: C.OBJECT_SHADOW }}
              />
            ) : (
              <span
                style={{
                  width: 70,
                  height: 70,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: SANS,
                  fontSize: 52,
                  color: C.EMBER_DEEP,
                }}
              >
                ?
              </span>
            )}
            <span
              style={{
                fontFamily: SANS,
                fontSize: 50,
                color: C.TITLE_INK,
                letterSpacing: "-0.02em",
              }}
            >
              {item.label}
            </span>
            {/* the red cross, drawn in two strokes */}
            <svg width={64} height={64} viewBox="0 0 64 64" style={{ marginLeft: 6 }}>
              {["M10 10 L54 54", "M54 10 L10 54"].map((d, i) => (
                <path
                  key={d}
                  d={d}
                  stroke={C.STAMP_RED}
                  strokeWidth={11}
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - Math.min(1, Math.max(0, cross * 2 - i))}
                />
              ))}
            </svg>
          </div>
        );
      })}
    </div>
  );
}

// white flash: 0 → 100 → 0 in 3 / 2 / 3 frames, the cut hidden at the peak (B8)
function Flash({
  at,
  color = C.FLASH_WHITE,
  peak = 1,
}: {
  at: number;
  color?: string;
  peak?: number;
}) {
  const frame = useCurrentFrame();
  const c = f(at);
  if (frame < c - 3 || frame > c + 5) return null;
  const v = interpolate(frame, [c - 3, c, c + 2, c + 5], [0, peak, peak, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return <AbsoluteFill style={{ backgroundColor: color, opacity: v }} />;
}

// RGB glitch of 2 frames + horizontal slices (W2-4) on the repeated "n'importe quoi"
function Glitch({ at }: { at: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = f(at);
  if (frame < c || frame > c + 3) return null;
  const k = frame - c;
  return (
    <AbsoluteFill style={{ mixBlendMode: "screen" }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: height * ((i * 0.17 + k * 0.07) % 1),
            height: height * 0.035,
            transform: `translateX(${((i % 2 ? 1 : -1) * (24 + k * 12)).toFixed(0)}px)`,
            background: i % 2 ? C.GLITCH_CYAN : C.GLITCH_RED,
            opacity: 0.55,
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow: `inset ${12 + k * 6}px 0 0 ${C.GLITCH_RED}, inset -${12 + k * 6}px 0 0 ${C.GLITCH_CYAN}`,
          width,
        }}
      />
    </AbsoluteFill>
  );
}

// 15.1 s — "n'oublie pas une chose": an iOS-like reminder drops from the top (B9 notification)
function Reminder() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(15.12);
  if (frame < start || frame > f(17.5)) return null;
  const s = spring({
    frame: frame - start,
    fps,
    config: { damping: 14, stiffness: 160, mass: 0.8 },
  });
  const leave = ramp(frame, f(17.22), 7, IN);
  const typed = "N'oublie pas une chose.";
  const chars = Math.round(
    interpolate(frame, [f(15.3), f(16.75)], [0, typed.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  return (
    <div
      style={{
        position: "absolute",
        left: width * 0.05,
        right: width * 0.05,
        top: height * 0.045,
        transform: `translateY(${((1 - s) * -height * 0.2 - leave * height * 0.2).toFixed(1)}px)`,
        padding: "30px 34px",
        borderRadius: 46,
        background: C.NOTIF_FILL,
        border: `2px solid ${C.NOTIF_EDGE}`,
        boxShadow: C.CARD_SHADOW,
        backdropFilter: "blur(20px)",
        display: "flex",
        gap: 26,
        alignItems: "center",
      }}
    >
      <div
        style={{
          width: 104,
          height: 104,
          borderRadius: 28,
          background: C.EMBER_PILL,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Img src={asset("alarm_clock_3d.png")} style={{ width: 76, height: 76 }} />
      </div>
      <div style={{ flex: 1 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: SANS_MID,
            fontSize: 34,
            color: C.NOTIF_TEXT_SOFT,
          }}
        >
          <span>RAPPEL</span>
          <span>maintenant</span>
        </div>
        <div
          style={{
            fontFamily: SANS,
            fontSize: 52,
            color: C.WHITE,
            letterSpacing: "-0.02em",
            marginTop: 4,
          }}
        >
          {typed.slice(0, chars)}
          <span style={{ opacity: frame % 16 < 8 ? 1 : 0, color: C.EMBER }}>|</span>
        </div>
      </div>
    </div>
  );
}

// 17.4 s — light leak (screen blend, 8 frames) that opens the paper page (D5)
function LightLeak({ at }: { at: number }) {
  const frame = useCurrentFrame();
  const c = f(at);
  if (frame < c - 6 || frame > c + 8) return null;
  const v = interpolate(frame, [c - 6, c, c + 8], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill
      style={{
        background: C.LIGHT_LEAK,
        opacity: v,
        mixBlendMode: "screen",
        transform: `translateX(${((frame - c) * 14).toFixed(0)}px)`,
      }}
    />
  );
}

function rolling(frame: number, from: number, to: number, start: number, frames: number): number {
  return Math.round(
    interpolate(ramp(frame, start, frames, Easing.out(Easing.cubic)), [0, 1], [from, to]),
  );
}
const spaced = (n: number) => n.toLocaleString("fr-FR").replace(/ | |,/g, " ");

// 17.55 s — the page "30 000 jours": a field of days filling in a wave, the figure rolls (v2, kept)
function PageDays() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const [a, b] = PAGE;
  if (frame < f(a) - 1 || frame > f(b) + 1) return null;
  const enter = ramp(frame, f(a), 9);
  const leave = ramp(frame, f(b) - 7, 7, IN);
  const value = rolling(frame, 0, 30000, f(20.05), 16);
  const pulse = interpolate(frame, [f(21.9), f(21.9) + 4, f(21.9) + 12], [1, 1.07, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const underline = ramp(frame, f(22.18), 10);
  const label = ["Dans", "la", "vie,", "on", "a", "à", "peu", "près"];
  const labelWords = FR_WORDS.slice(58, 66);
  const cols = 26;
  const rows = 34;
  const fill = interpolate(frame, [f(18.0), f(20.6)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.PAPER_BG,
        clipPath: `inset(${((1 - enter) * 100).toFixed(2)}% 0 0 0 round ${((1 - enter) * 60).toFixed(1)}px)`,
        transform: `translateY(${(-leave * height * 0.25).toFixed(1)}px)`,
        opacity: 1 - leave,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "6% 7%",
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gap: 10,
          alignContent: "space-between",
        }}
      >
        {Array.from({ length: cols * rows }, (_, i) => {
          const wave = (i % cols) / cols / 3 + Math.floor(i / cols) / rows;
          const on = fill * 1.4 - wave;
          return (
            <span
              key={i}
              style={{
                width: 12,
                height: 12,
                borderRadius: 99,
                justifySelf: "center",
                backgroundColor: on > 0 ? C.EMBER_AMBER : C.PAPER_DOT,
                opacity: on > 0 ? Math.min(0.55, on * 2) : 1,
              }}
            />
          );
        })}
      </div>
      <AbsoluteFill
        style={{ justifyContent: "center", alignItems: "center", flexDirection: "column" }}
      >
        <div
          style={{
            fontFamily: SANS_MID,
            fontSize: width * 0.056,
            color: C.PAPER_INK_SOFT,
            marginBottom: 10,
            display: "flex",
            gap: "0.28em",
            justifyContent: "center",
          }}
        >
          {label.map((word, i) => {
            const p = ramp(frame, f(labelWords[i]!.s - 0.04), 7);
            return (
              <span
                key={i}
                style={{
                  opacity: p,
                  transform: `translateY(${((1 - p) * 0.4).toFixed(3)}em)`,
                  filter: `blur(${((1 - p) * 6).toFixed(1)}px)`,
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
        <div
          style={{
            fontFamily: DISPLAY,
            fontSize: width * 0.34,
            lineHeight: 1,
            letterSpacing: "-0.01em",
            backgroundImage: C.EMBER_TEXT_FILL,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            transform: `scale(${pulse.toFixed(4)})`,
            opacity: ramp(frame, f(19.95), 4),
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {spaced(value)}
        </div>
        <svg width={width * 0.62} height={40} viewBox="0 0 620 40" style={{ marginTop: -6 }}>
          <path
            d="M10 28 C 160 6, 420 6, 610 22"
            fill="none"
            stroke={C.EMBER}
            strokeWidth={12}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - underline}
          />
        </svg>
        <div
          style={{
            fontFamily: SERIF,
            fontSize: width * 0.15,
            color: C.PAPER_INK,
            lineHeight: 1,
            marginTop: 6,
            opacity: ramp(frame, f(20.55), 6),
            transform: `translateY(${((1 - ramp(frame, f(20.55), 8)) * 30).toFixed(1)}px)`,
          }}
        >
          jours
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// 23.5 s — "ça passait très très vite": a calendar whose date runs faster and faster, speed lines,
// then it flies away with a trail
function FlyingCalendar() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(23.5);
  const flyAt = f(25.05);
  if (frame < start - 1 || frame > flyAt + 10) return null;
  const s = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 160 } });
  const k = Math.max(0, frame - start);
  const day = (Math.floor((k * k) / 9) % 31) + 1;
  const fly = ramp(frame, flyAt, 9, IN);
  const months = [
    "JANV",
    "FÉVR",
    "MARS",
    "AVR",
    "MAI",
    "JUIN",
    "JUIL",
    "AOÛT",
    "SEPT",
    "OCT",
    "NOV",
    "DÉC",
  ];
  const month = months[Math.floor((k * k) / 280) % 12]!;
  const speed = Math.min(1, k / 40);
  const card = (ghost: number) => (
    <div
      key={ghost}
      style={{
        position: "absolute",
        left: width * 0.5,
        top: height * 0.17,
        width: 300,
        borderRadius: 36,
        overflow: "hidden",
        background: C.GLASS_FILL,
        border: `2px solid ${C.GLASS_EDGE}`,
        boxShadow: C.GLASS_DROP,
        transform: `translate(-50%, -50%) translateX(${(-fly * width * 1.1 + ghost * fly * 70).toFixed(1)}px) scale(${(0.6 + 0.4 * s).toFixed(4)}) rotate(${(fly * -12).toFixed(1)}deg)`,
        opacity: (ghost === 0 ? 1 : 0.28 / ghost) * Math.min(1, s * 1.5),
        textAlign: "center",
      }}
    >
      <div
        style={{
          background: C.EMBER_PILL,
          color: C.WHITE,
          fontFamily: SANS,
          fontSize: 50,
          padding: "10px 0",
        }}
      >
        {month}
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 190, lineHeight: 1.1, color: C.TITLE_INK }}>
        {day}
      </div>
    </div>
  );
  return (
    <AbsoluteFill>
      {/* speed lines, more and longer as time accelerates */}
      {Array.from({ length: 14 }, (_, i) => {
        const y = ((i * 137) % 100) / 100;
        const x = (((frame * (18 + i * 3) + i * 211) % (width * 1.6)) - width * 0.3) / width;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: height * (0.04 + y * 0.32),
              left: width * (1 - x),
              width: width * (0.12 + speed * 0.3),
              height: 4,
              borderRadius: 4,
              background: C.SPEED_LINE,
              opacity: speed * 0.6 * (1 - fly),
            }}
          />
        );
      })}
      {fly > 0 ? [3, 2, 1, 0].map(card) : card(0)}
    </AbsoluteFill>
  );
}

// 26.05 s — card mode: the speaker is a card on the left, a paper page with editorial type on the
// right (D1: condensed + serif on the same line, the key word huge), a light bulb pops on "penser".
function CardPage() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const [a, b] = CARD_MODE;
  if (frame < f(a) - 1 || frame > f(b) + 12) return null;
  const enter = ramp(frame, f(a), 10);
  const leave = ramp(frame, f(b), 10, IN);
  const word = (i: number) => ramp(frame, f(FR_WORDS[i]!.s - 0.05), 6);
  const line = (indices: number[], style: CSSProperties) => (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: "0 0.25em",
        ...style,
      }}
    >
      {indices.map((i) => {
        const p = word(i);
        return (
          <span
            key={i}
            style={{
              opacity: 0.18 + 0.82 * p,
              filter: `blur(${((1 - p) * 5).toFixed(1)}px)`,
              transform: `translateY(${((1 - p) * 0.25).toFixed(3)}em)`,
              display: "inline-block",
            }}
          >
            {FR_WORDS[i]!.w.replace(/[,.]$/, "")}
          </span>
        );
      })}
    </div>
  );
  const bulb = spring({
    frame: frame - f(28.14),
    fps,
    config: { damping: 9, stiffness: 180, mass: 0.7 },
  });
  const glow = frame >= f(28.14) ? 0.5 + 0.5 * Math.sin((frame - f(28.14)) / 6) : 0;
  const second = ramp(frame, f(29.7), 8);
  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.PAPER_BG,
        backgroundImage: `linear-gradient(${C.PAPER_GRID} 2px, transparent 2px), linear-gradient(90deg, ${C.PAPER_GRID} 2px, transparent 2px)`,
        backgroundSize: "72px 72px",
        opacity: enter * (1 - leave),
      }}
    >
      <div
        style={{
          position: "absolute",
          left: width * 0.06,
          right: width * 0.06,
          top: height * 0.585,
          color: C.PAPER_INK,
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontFamily: HAND,
            fontSize: width * 0.07,
            color: C.EMBER_DEEP,
            transform: "rotate(-3deg)",
            marginBottom: 6,
            opacity: ramp(frame, f(26.2), 8),
          }}
        >
          à un moment donné…
        </div>
        <div
          style={{
            opacity: 1 - second,
            filter: second > 0.01 ? `blur(${(second * 8).toFixed(1)}px)` : undefined,
          }}
        >
          {line([87, 88, 89], {
            fontFamily: SANS_MID,
            fontSize: width * 0.075,
            lineHeight: 1.1,
            color: C.PAPER_INK_SOFT,
          })}
          <div
            style={{
              fontFamily: SERIF,
              fontSize: width * 0.24,
              lineHeight: 0.9,
              color: C.EMBER_DEEP,
              opacity: word(90),
              transform: `scale(${(0.85 + 0.15 * word(90)).toFixed(3)})`,
            }}
          >
            penser
          </div>
          {line([91, 92], {
            fontFamily: DISPLAY,
            fontSize: width * 0.13,
            lineHeight: 1,
            textTransform: "uppercase",
          })}
        </div>
        <div
          style={{
            position: "absolute",
            top: height * 0.07,
            left: 0,
            right: 0,
            opacity: second,
            transform: `translateY(${((1 - second) * 30).toFixed(1)}px)`,
          }}
        >
          {line([93, 94, 95, 96, 97, 98], {
            fontFamily: SANS,
            fontSize: width * 0.075,
            lineHeight: 1.12,
            letterSpacing: "-0.02em",
          })}
        </div>
      </div>
      <Img
        src={asset("light_bulb_3d.png")}
        style={{
          position: "absolute",
          left: width * 0.84,
          top: height * 0.09,
          width: 200,
          height: 200,
          transform: `translate(-50%, -50%) scale(${bulb.toFixed(4)}) rotate(${((1 - bulb) * -30).toFixed(1)}deg)`,
          filter: `${C.OBJECT_SHADOW} drop-shadow(0 0 ${(20 + glow * 30).toFixed(0)}px ${C.EMBER_AMBER})`,
        }}
      />
    </AbsoluteFill>
  );
}

// 31.15 s — "chaque jour… perdue": the days panel over the blurred video (v2, kept)
function DaysPanel() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const [a, b] = BLUR_PANEL;
  if (frame < f(a) - 1 || frame > f(b)) return null;
  const s = spring({ frame: frame - f(a), fps, config: { damping: 15, stiffness: 150 } });
  const leave = ramp(frame, f(b) - 6, 6, IN);
  const cols = 7;
  const count = 35;
  const lit = interpolate(frame, [f(31.34), f(31.34) + 22], [0, count], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lost = interpolate(frame, [f(33.84), f(35.5)], [0, count], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const special = 17;
  const specialP = ramp(frame, f(32.16), 9);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: height * 0.13,
          width: width * 0.8,
          padding: 44,
          borderRadius: 48,
          background: C.GLASS_DARK_FILL,
          border: `2px solid ${C.GLASS_DARK_EDGE}`,
          boxShadow: C.CARD_SHADOW,
          transform: `translateY(${((1 - s) * 120).toFixed(1)}px) scale(${(0.92 + 0.08 * s - leave * 0.06).toFixed(4)})`,
          opacity: Math.min(1, s * 1.4) * (1 - leave),
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 18,
            marginBottom: 30,
          }}
        >
          <Img
            src={asset("hourglass_not_done_3d.png")}
            style={{
              width: 88,
              height: 88,
              transform: `rotate(${(ramp(frame, f(33.84), 10) * 180).toFixed(1)}deg)`,
            }}
          />
          <span
            style={{ fontFamily: SANS, fontSize: 58, color: C.WHITE, letterSpacing: "-0.02em" }}
          >
            {lost > 0.5 ? "chaque jour qui passe" : "chaque jour compte"}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 18 }}>
          {Array.from({ length: count }, (_, i) => {
            const on = lit - i;
            const gone = lost - i;
            const isSpecial = i === special;
            const pop = isSpecial ? specialP : 0;
            return (
              <div
                key={i}
                style={{
                  aspectRatio: "1",
                  borderRadius: 18,
                  backgroundColor: gone > 0 ? C.DAY_LOST : on > 0 ? C.DAY_ON : C.DAY_OFF,
                  transform: `scale(${(on > 0 ? Math.min(1, 0.6 + on * 0.4) : 0.85) * (1 + pop * 0.28)})`,
                  boxShadow:
                    isSpecial && pop > 0 && gone <= 0
                      ? `0 0 0 ${Math.round(pop * 8)}px ${C.EMBER_AMBER}`
                      : undefined,
                  opacity: gone > 0 ? 0.7 : 1,
                }}
              />
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
}

// 35.95 s — "donc à un moment donné": a word roulette of the "later"s (P3): the list slides one
// notch per step (spring), the active line sharp and white, the others smaller, blurred, tilted.
const LATER = ["demain", "lundi", "après les vacances", "l'an prochain", "un jour…"];
const LATER_AT = [36.02, 36.36, 36.7, 37.1, 37.46];
function Roulette() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const [a, b] = ROULETTE;
  if (frame < f(a) || frame > f(b)) return null;
  const enter = ramp(frame, f(a), 6);
  const leave = ramp(frame, f(b) - 4, 4, IN);
  let pos = 0;
  LATER_AT.forEach((at, i) => {
    if (i === 0) return;
    pos += spring({
      frame: frame - f(at),
      fps,
      config: { damping: 22, stiffness: 180, mass: 0.8 },
    });
  });
  const lineH = width * 0.13;
  return (
    <AbsoluteFill style={{ opacity: enter * (1 - leave) }}>
      {[-1, 1].map((side) => (
        <div
          key={side}
          style={{
            position: "absolute",
            left: width * 0.14,
            right: width * 0.14,
            top: height * 0.44 + side * lineH * 0.55,
            height: 5,
            borderRadius: 5,
            background: C.EMBER,
            boxShadow: C.EMBER_PILL_GLOW,
          }}
        />
      ))}
      {LATER.map((text, i) => {
        const d = i - pos;
        const ad = Math.abs(d);
        return (
          <div
            key={text}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              textAlign: "center",
              top: height * 0.44 + d * lineH,
              transform: `translateY(-50%) scale(${(1 - 0.08 * ad).toFixed(3)})`,
              transformOrigin: "50% 50%",
              fontFamily: ad < 0.5 ? SERIF : SANS,
              fontSize: width * (ad < 0.5 ? 0.11 : 0.085),
              color: C.WHITE,
              whiteSpace: "nowrap",
              opacity: Math.max(0.15, 1 - 0.32 * ad),
              filter: `blur(${Math.min(6, 2.4 * ad).toFixed(1)}px)`,
              textShadow: C.CAPTION_SHADOW,
            }}
          >
            {text}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

// 37.88 s — "reporté, reporté": red stamps in front, tilted, one after the other (B5)
function Stamp({
  at,
  end,
  x,
  y,
  rotate,
}: {
  at: number;
  end: number;
  x: number;
  y: number;
  rotate: number;
}) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (frame < f(at) || frame > f(end)) return null;
  const p = ramp(frame, f(at), 4);
  return (
    <div
      style={{
        position: "absolute",
        left: width * x,
        top: height * y,
        transform: `translate(-50%, -50%) rotate(${rotate}deg) scale(${interpolate(p, [0, 1], [1.8, 1]).toFixed(3)})`,
        opacity: Math.min(1, p * 2),
        border: `10px solid ${C.STAMP_RED}`,
        borderRadius: 18,
        padding: "6px 26px 0",
        fontFamily: DISPLAY,
        fontSize: width * 0.11,
        color: C.STAMP_RED,
        textShadow: C.STAMP_RED_GLOW,
        boxShadow: C.STAMP_RED_GLOW,
      }}
    >
      REPORTÉ
    </div>
  );
}

function Pop3D({
  at,
  leaveAt,
  x,
  y,
  size,
  icon,
  ring = false,
}: {
  at: number;
  leaveAt: number;
  x: number;
  y: number;
  size: number;
  icon: string;
  ring?: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(at);
  if (frame < start - 1 || frame > f(leaveAt) + 8) return null;
  const s = spring({
    frame: frame - start,
    fps,
    config: { damping: 9, stiffness: 190, mass: 0.7 },
  });
  const leave = ramp(frame, f(leaveAt), 7, IN);
  const wiggle = ring
    ? Math.sin((frame - start) * 1.9) * 9 * Math.max(0, 1 - (frame - start) / 30)
    : 0;
  return (
    <Img
      src={asset(icon)}
      style={{
        position: "absolute",
        left: width * x,
        top: height * y,
        width: size,
        height: size,
        transform: `translate(-50%, -50%) scale(${(s * (1 - leave * 0.4)).toFixed(4)}) rotate(${wiggle.toFixed(2)}deg)`,
        opacity: 1 - leave,
        filter: C.OBJECT_SHADOW,
      }}
    />
  );
}

function AgeBehind() {
  const frame = useCurrentFrame();
  const age = rolling(frame, 30, 80, f(39.7), 14);
  return (
    <TitleBehind text={`${age} ans`} at={39.6} end={40.42} top={0.05} size={0.3} fill="ember" />
  );
}

// 42.84 s — "c'est fini.": cut to black, the word alone, red and glowing, pulsing (W1-10, D9)
function BlackWord() {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const [a, b] = BLACK;
  if (frame < f(a) || frame >= f(b)) return null;
  const p = ramp(frame, f(a) + 2, 6);
  const pulse = 1 + 0.03 * Math.sin((frame - f(a)) / 3);
  return (
    <AbsoluteFill
      style={{ backgroundColor: C.BW_BACKDROP, justifyContent: "center", alignItems: "center" }}
    >
      <div
        style={{
          fontFamily: SERIF,
          fontSize: width * 0.26,
          color: C.STAMP_RED,
          textShadow: C.STAMP_RED_GLOW,
          opacity: p,
          transform: `scale(${(pulse * (0.9 + 0.1 * p)).toFixed(4)})`,
          filter: `blur(${((1 - p) * 10).toFixed(1)}px)`,
        }}
      >
        fini.
      </div>
    </AbsoluteFill>
  );
}

// 43.66 s — end card: the picture shrinks on a warm dark background; under it, the to-do list
// "faire ceci / faire cela" gets a painted strike-through on each word (D10 + r23 barré peint).
function EndCard() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const [a] = END;
  if (frame < f(a)) return null;
  const bg = ramp(frame, f(a), 6);
  const item = (at: number, strikeAt: number, text: string, i: number) => {
    const s = spring({ frame: frame - f(at), fps, config: { damping: 14, stiffness: 150 } });
    const strike = ramp(frame, f(strikeAt), 7);
    return (
      <div
        key={text}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 24,
          marginBottom: 22,
          transform: `translateY(${((1 - s) * 60).toFixed(1)}px)`,
          opacity: Math.min(1, s * 1.5),
        }}
      >
        <span
          style={{
            width: 58,
            height: 58,
            borderRadius: 14,
            border: `5px solid ${C.WHITE}`,
            opacity: 0.8,
          }}
        />
        <span
          style={{
            position: "relative",
            fontFamily: MARKER,
            fontSize: width * 0.085,
            color: C.WHITE,
          }}
        >
          {text}
          <svg
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              left: "-4%",
              top: "38%",
              width: "108%",
              height: "36%",
              overflow: "visible",
            }}
          >
            <path
              d={i ? "M0 12 C 30 4, 60 18, 100 8" : "M0 8 C 35 16, 70 2, 100 12"}
              stroke={C.STAMP_RED}
              strokeWidth={9}
              fill="none"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - strike}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </span>
      </div>
    );
  };
  return (
    <>
      <AbsoluteFill style={{ background: C.END_BG, opacity: bg }} />
      <div style={{ position: "absolute", left: width * 0.16, top: height * 0.73 }}>
        <div
          style={{
            fontFamily: HAND,
            fontSize: width * 0.06,
            color: C.EMBER_AMBER,
            marginBottom: 12,
            opacity: ramp(frame, f(43.8), 8),
            transform: "rotate(-3deg)",
          }}
        >
          J’aurais pas eu le temps de…
        </div>
        {item(44.45, 44.72, "faire ceci", 0)}
        {item(45.1, 45.42, "faire cela", 1)}
      </div>
    </>
  );
}

function FadeOut() {
  const frame = useCurrentFrame();
  const p = ramp(frame, f(FR_DEMO_V3_DURATION_S - 0.5), f(0.5), Easing.inOut(Easing.cubic));
  return <AbsoluteFill style={{ backgroundColor: C.BW_BACKDROP, opacity: p }} />;
}

// ---------------------------------------------------------------------------------------------
// Sounds — each for what it MEANS (comment = why). `at` = when the sound must be heard (its peak).

type Cue = { at: number; sound: SoundId; variant: number; volume: number };
const CUES: Cue[] = [
  // opening punch-in: a low boom so the very first frame already hits (P: impact at 0.2 s)
  { at: 0.2, sound: "boom", variant: 1, volume: 0.55 },
  // the "REPORTÉ" stamp slams on the picture
  { at: 0.66, sound: "hit", variant: 0, volume: 0.7 },
  // chat bubbles pop, then the typing dots = keyboard taps
  { at: 2.26, sound: "pop", variant: 0, volume: 0.5 },
  { at: 2.84, sound: "pop", variant: 1, volume: 0.5 },
  { at: 3.4, sound: "type", variant: 0, volume: 0.35 },
  // the bubbles fly away
  { at: 4.56, sound: "whoosh", variant: 0, volume: 0.45 },
  // each excuse pops in, then a dry click when the red cross is drawn on it
  ...EXCUSES.flatMap((e, i) => [
    { at: e.at + 0.04, sound: "pop" as const, variant: i, volume: 0.45 },
    { at: e.at + 0.27, sound: "click" as const, variant: i, volume: 0.4 },
  ]),
  // "il y a toujours quelque chose": the list is swept aside
  { at: 8.92, sound: "whoosh", variant: 2, volume: 0.5 },
  // white flash into black and white + "n'importe quoi" slams behind the head
  { at: 11.92, sound: "hit", variant: 1, volume: 0.8 },
  // the ellipse is drawn around "quoi" (a marker on paper)
  { at: 12.4, sound: "paper", variant: 0, volume: 0.45 },
  // the frame shrinks on the repeat: a camera shutter
  { at: 13.16, sound: "shutter", variant: 0, volume: 0.45 },
  // the second "n'importe quoi" glitches
  { at: 14.03, sound: "glitch", variant: 0, volume: 0.55 },
  // the reminder arrives = notification ding, then its text is typed
  { at: 15.2, sound: "ding", variant: 1, volume: 0.55 },
  { at: 15.5, sound: "type", variant: 1, volume: 0.32 },
  // build-up to the page "30 000 jours", peaking as the light leak opens it
  { at: 17.55, sound: "riser", variant: 0, volume: 0.5 },
  // the figure rolls: ticks while the digits run
  ...[20.06, 20.14, 20.22, 20.32, 20.44].map((at, i) => ({
    at,
    sound: "tick" as const,
    variant: i,
    volume: 0.32,
  })),
  // the underline is drawn under the repeated figure
  { at: 22.2, sound: "swell", variant: 0, volume: 0.4 },
  // the calendar appears (a page), then flies away very fast
  { at: 23.55, sound: "paper", variant: 1, volume: 0.6 },
  { at: 25.12, sound: "whoosh", variant: 1, volume: 0.65 },
  // the speaker shrinks into a card: a soft whoosh
  { at: 26.2, sound: "whoosh", variant: 2, volume: 0.35 },
  // "penser": an idea = light bulb ding
  { at: 28.18, sound: "ding", variant: 0, volume: 0.55 },
  // "chaque jour qui passe": the clock ticks while the days go grey, a low thud on "perdue"
  { at: 33.86, sound: "clock", variant: 0, volume: 0.55 },
  { at: 35.52, sound: "boom", variant: 2, volume: 0.5 },
  // the roulette of the "later"s: one wheel tick per notch
  ...LATER_AT.map((at, i) => ({ at: at + 0.03, sound: "tick" as const, variant: i, volume: 0.36 })),
  // "reporté, reporté": two stamps
  { at: 37.9, sound: "hit", variant: 1, volume: 0.65 },
  { at: 38.26, sound: "hit", variant: 2, volume: 0.65 },
  // "tu vas te réveiller": white flash + the alarm clock rings
  { at: 39.14, sound: "ding", variant: 2, volume: 0.6 },
  // the age rolls 30 → 80
  ...[39.74, 39.84, 39.96, 40.1].map((at, i) => ({
    at,
    sound: "tick" as const,
    variant: i,
    volume: 0.28,
  })),
  // "Merde, c'est trop tard": a heartbeat under the black and white
  { at: 41.5, sound: "heartbeat", variant: 1, volume: 0.7 },
  // "c'est fini": cut to black, a deep boom
  { at: 42.86, sound: "boom", variant: 0, volume: 0.8 },
  // "le temps": the clock again, softer, as the end card opens
  { at: 44.3, sound: "clock", variant: 2, volume: 0.42 },
  // "ceci", "cela": the marker strikes each one out
  { at: 44.76, sound: "paper", variant: 2, volume: 0.5 },
  { at: 45.46, sound: "paper", variant: 0, volume: 0.5 },
];

function Sounds() {
  return (
    <>
      {CUES.map((cue, i) => {
        const files = SFX_MANIFEST[cue.sound];
        const file = files[cue.variant % files.length]!;
        const from = Math.max(0, f(cue.at - file.leadMs / 1000));
        return (
          <Sequence
            key={i}
            from={from}
            durationInFrames={Math.max(1, Math.ceil((file.durationMs / 1000) * FPS))}
            layout="none"
          >
            <Audio src={staticFile(`sfx/${file.file}`)} volume={cue.volume} />
          </Sequence>
        );
      })}
    </>
  );
}

export function FrDemoV3() {
  const { height } = useVideoConfig();
  const behind = (
    <AbsoluteFill>
      <TitleBehind text="n'importe" at={11.96} end={13.12} top={0.03} size={0.27} fill="white" />
      <TitleBehind text="quoi." at={12.3} end={13.12} top={0.15} size={0.27} fill="ember" slam />
      <HandEllipse at={12.34} end={13.12} cx={540} cy={height * 0.15 + 120} w={560} h={300} />
      <TitleBehind text="reporté" at={37.88} end={38.66} top={0.03} size={0.24} fill="white" slam />
      <TitleBehind text="reporté" at={38.24} end={38.66} top={0.15} size={0.24} fill="ember" slam />
      <AgeBehind />
      <TitleBehind
        text="trop tard."
        at={42.08}
        end={42.84}
        top={0.07}
        size={0.3}
        fill="white"
        slam
      />
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: C.BW_BACKDROP }}>
      <EndCard />
      <CardPage />
      <Speaker behind={behind} />
      <HookStamp />
      <Bubbles />
      <ExcuseList />
      <Reminder />
      <DaysPanel />
      <FlyingCalendar />
      <Roulette />
      <Stamp at={37.9} end={38.66} x={0.3} y={0.56} rotate={-9} />
      <Stamp at={38.26} end={38.66} x={0.7} y={0.62} rotate={6} />
      <Pop3D at={39.1} leaveAt={40.4} x={0.14} y={0.25} size={220} icon="alarm_clock_3d.png" ring />
      <Pop3D
        at={44.28}
        leaveAt={46.4}
        x={0.82}
        y={0.08}
        size={200}
        icon="mantelpiece_clock_3d.png"
      />
      <Captions />
      <PageDays />
      <Glitch at={14.02} />
      <Flash at={0.03} />
      <Flash at={11.92} />
      <Flash at={39.12} peak={0.85} />
      <LightLeak at={17.5} />
      <LightLeak at={26.05} />
      <BlackWord />
      <FadeOut />
      <Sounds />
    </AbsoluteFill>
  );
}
