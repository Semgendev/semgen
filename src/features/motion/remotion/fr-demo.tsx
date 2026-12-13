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

// Motion design demo v2 (2026-12-13), on a real French speaker (CC BY clip, no burnt-in text).
// Ashanti's notes on v1 applied: every caption BLOCK is centred (its lines may be staggered inside
// it, symmetrically), richer motion (springs, blur-to-sharp, mask wipes, motion trails), text and
// cards BEHIND the head (person cut out with MODNet), the base video blurred under a panel, and
// every sound effect placed for what it MEANS (docs/features/motion-catalogue-v3.md section D).

export const FR_DEMO_ID = "FrDemo";
export const FR_DEMO_DURATION_S = 46.2;

const FPS = 30;
const f = (s: number) => Math.round(s * FPS);
const asset = (name: string) => staticFile(`_dev/motion/${name}`);
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN = Easing.bezier(0.7, 0, 0.84, 0);

const SANS = fontFamily({ font: "inter-tight", weight: 800, italic: false });
const SANS_MID = fontFamily({ font: "inter-tight", weight: 600, italic: false });
const SERIF = fontFamily({ font: "instrument", weight: 400, italic: true });
const DISPLAY = fontFamily({ font: "anton", weight: 400, italic: false });

function ramp(frame: number, from: number, frames: number, easing = OUT): number {
  return interpolate(frame, [from, from + frames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });
}

// ---------------------------------------------------------------------------------------------
// Camera: jump cuts on new sentences (instant change of framing + a slow push), punches on key
// words (a 4-frame overshoot), black and white on the dramatic lines, the "repeat" frame-in-frame.

type Shot = { at: number; scale: number; punch?: boolean };
const SHOTS: Shot[] = [
  { at: 0, scale: 1.0 },
  { at: 4.55, scale: 1.1 },
  { at: 8.7, scale: 1.0 },
  { at: 11.2, scale: 1.2 },
  { at: 11.96, scale: 1.0, punch: true },
  { at: 13.15, scale: 1.0 },
  { at: 14.5, scale: 1.08 },
  { at: 23.4, scale: 1.14 },
  { at: 26.05, scale: 1.0 },
  { at: 35.9, scale: 1.1 },
  { at: 37.88, scale: 1.0, punch: true },
  { at: 38.24, scale: 1.04, punch: true },
  { at: 38.68, scale: 1.04 },
  { at: 40.42, scale: 1.0 },
  { at: 43.65, scale: 1.0 },
];
const BW: [number, number][] = [
  [11.96, 14.5],
  [40.42, 43.65],
];
const BLUR_PANEL: [number, number] = [31.15, 35.95];
const PAGE: [number, number] = [17.55, 23.35];

function cameraAt(frame: number): { scale: number; bw: boolean; blur: number; dim: number } {
  const t = frame / FPS;
  let index = 0;
  for (let i = 0; i < SHOTS.length; i += 1) if (SHOTS[i]!.at <= t) index = i;
  const shot = SHOTS[index]!;
  const next = SHOTS[index + 1]?.at ?? FR_DEMO_DURATION_S;
  const push = 0.035 * ((t - shot.at) / Math.max(1, next - shot.at));
  const since = frame - f(shot.at);
  const overshoot = shot.punch ? interpolate(since, [0, 2, 6], [0.06, 0.025, 0], { extrapolateRight: "clamp" }) : 0;
  const bw = BW.some(([a, b]) => t >= a && t < b);
  const inPanel = interpolate(frame, [f(BLUR_PANEL[0]), f(BLUR_PANEL[0]) + 8, f(BLUR_PANEL[1]) - 6, f(BLUR_PANEL[1])], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return { scale: shot.scale + push + overshoot, bw, blur: 26 * inPanel, dim: 1 - 0.42 * inPanel };
}

// C3 "repeat": the second "n'importe quoi" shrinks the frame (black around), twice.
function frameScaleAt(frame: number): number {
  const a = interpolate(frame, [f(13.15), f(13.15) + 5], [1, 0.88], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: OUT });
  const b = interpolate(frame, [f(14.02), f(14.02) + 5], [0, 0.1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: OUT });
  const back = interpolate(frame, [f(14.5) - 1, f(14.5)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return interpolate(back, [0, 1], [a - b, 1]);
}

function Speaker({ behind }: { behind: ReactNode }) {
  const frame = useCurrentFrame();
  const cam = cameraAt(frame);
  const filter = [
    cam.bw ? "grayscale(1) contrast(1.18) brightness(1.02)" : "saturate(1.06) contrast(1.04)",
    cam.blur > 0.1 ? `blur(${cam.blur.toFixed(1)}px)` : "",
    cam.dim < 0.999 ? `brightness(${cam.dim.toFixed(3)})` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const layer: CSSProperties = { transform: `scale(${cam.scale.toFixed(4)})`, transformOrigin: "50% 40%", filter };
  const frameScale = frameScaleAt(frame);
  return (
    <AbsoluteFill style={{ backgroundColor: C.BW_BACKDROP }}>
      <AbsoluteFill style={{ transform: `scale(${frameScale.toFixed(4)})`, overflow: "hidden", borderRadius: frameScale < 0.999 ? 28 : 0 }}>
        <AbsoluteFill style={layer}>
          <OffthreadVideo src={asset("fr-speaker.mp4")} />
        </AbsoluteFill>
        {behind}
        <AbsoluteFill style={layer}>
          <OffthreadVideo src={asset("fr-speaker-cutout.webm")} transparent muted />
        </AbsoluteFill>
        {cam.bw ? <AbsoluteFill style={{ background: C.VIGNETTE }} /> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------------------------------------
// Captions: the block is always centred; inside it, two lines are staggered symmetrically. Each
// word comes out of a blur, a little lower and smaller, and settles in 7 frames; the key word is a
// serif italic in an ember pill that wipes open from the left.

type Block = { from: number; to: number; key?: [number, number]; hideAt?: number };
const BLOCKS: Block[] = [
  { from: 0, to: 3, key: [1, 1] },
  { from: 4, to: 7, key: [6, 7] },
  { from: 8, to: 13, key: [13, 13] },
  { from: 14, to: 19, key: [19, 19] },
  { from: 20, to: 24, key: [24, 24] },
  { from: 25, to: 30 },
  { from: 31, to: 38, key: [34, 34] },
  { from: 39, to: 42, hideAt: 11.9 },
  { from: 45, to: 52, key: [51, 52] },
  { from: 53, to: 57, key: [56, 57], hideAt: 17.5 },
  { from: 74, to: 81, key: [81, 81] },
  { from: 82, to: 86 },
  { from: 87, to: 92, key: [90, 90] },
  { from: 93, to: 98 },
  { from: 99, to: 104, key: [103, 104] },
  { from: 105, to: 108, key: [108, 108] },
  { from: 109, to: 114, key: [114, 114] },
  { from: 115, to: 119, hideAt: 37.8 },
  { from: 122, to: 128, key: [127, 128] },
  { from: 129, to: 133, hideAt: 42.0 },
  { from: 137, to: 138, key: [138, 138] },
  { from: 139, to: 143, key: [143, 143] },
  { from: 144, to: 148 },
];

type Token = { text: string; start: number; key: boolean };

// The block's words as shown: "30" + "000" read as one number; the trailing comma of a key word dropped.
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
  const start = FR_WORDS[block.from]!.s - 0.08;
  const nextStart = BLOCKS[index + 1] ? FR_WORDS[BLOCKS[index + 1]!.from]!.s - 0.08 : FR_DEMO_DURATION_S;
  const end = Math.min(nextStart, FR_WORDS[block.to]!.e + 0.7, block.hideAt ?? Infinity);
  return [start, end];
}

function CaptionWord({ token, size }: { token: Token; size: number }) {
  const frame = useCurrentFrame();
  const at = f(token.start - 0.04);
  const p = ramp(frame, at, 7);
  const base: CSSProperties = {
    display: "inline-block",
    opacity: frame < at ? 0 : 0.2 + 0.8 * p,
    transform: `translateY(${((1 - p) * 0.38).toFixed(3)}em) scale(${(0.9 + 0.1 * p).toFixed(3)})`,
    filter: p < 0.999 ? `blur(${((1 - p) * 9).toFixed(2)}px)` : undefined,
    margin: "0 0.12em",
  };
  if (!token.key) {
    return <span style={{ ...base, fontFamily: SANS, color: C.WHITE, textShadow: C.CAPTION_SHADOW }}>{token.text}</span>;
  }
  const wipe = ramp(frame, at - 2, 6);
  return (
    <span style={{ ...base, position: "relative", padding: "0 0.26em", fontSize: size * 1.16 }}>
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
      <span style={{ position: "relative", fontFamily: SERIF, color: C.WHITE, letterSpacing: "-0.01em" }}>{token.text}</span>
    </span>
  );
}

function Captions() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / FPS;
  const index = BLOCKS.findIndex((_, i) => {
    const [start, end] = blockSpan(i);
    return t >= start && t < end;
  });
  if (index < 0) return null;
  const [, end] = blockSpan(index);
  const out = ramp(frame, f(end) - 5, 5, IN);
  const size = Math.round(width * 0.074);
  const lines = blockLines(blockTokens(BLOCKS[index]!));
  const stagger = lines.length > 1 ? 0.42 : 0;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center" }}>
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
          transform: `translateY(${(-out * 0.2).toFixed(3)}em)`,
        }}
      >
        {lines.map((line, i) => {
          const shift = lines.length === 1 ? 0 : interpolate(i, [0, lines.length - 1], [-stagger, stagger]);
          return (
            <div key={i} style={{ whiteSpace: "nowrap", transform: `translateX(${shift.toFixed(3)}em)` }}>
              {line.map((token, j) => (
                <CaptionWord key={j} token={token} size={size} />
              ))}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------------------------------------
// Behind the head: big titles (mask wipe + tightening letters), stamps, cards, the alarm clock.

function TitleBehind({ text, at, end, top, size, fill = "ink", slam = false }: { text: string; at: number; end: number; top: number; size: number; fill?: "ink" | "ember"; slam?: boolean }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const start = f(at);
  if (frame < start - 1 || frame > f(end)) return null;
  const p = ramp(frame, start, slam ? 4 : 10);
  const out = ramp(frame, f(end) - 6, 6, IN);
  const fit = Math.min(size, 0.9 / (text.length * 0.47));
  const scale = slam ? interpolate(p, [0, 1], [1.7, 1]) : interpolate(p, [0, 1], [1.14, 1]);
  const color: CSSProperties =
    fill === "ember"
      ? { backgroundImage: C.EMBER_TEXT_FILL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }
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
        transform: `scale(${scale.toFixed(4)})`,
        opacity: (slam ? Math.min(1, p * 2) : p) * (1 - out),
        clipPath: slam ? undefined : `inset(0 ${((1 - p) * 50).toFixed(2)}% 0 ${((1 - p) * 50).toFixed(2)}%)`,
        filter: out > 0 ? `blur(${(out * 10).toFixed(1)}px)` : undefined,
        ...color,
      }}
    >
      {text}
    </div>
  );
}

function GlassCard({ at, leaveAt, x, y, icon, label }: { at: number; leaveAt: number; x: number; y: number; icon: string; label: string }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(at);
  if (frame < start - 1 || frame > f(leaveAt) + 8) return null;
  const s = spring({ frame: frame - start, fps, config: { damping: 13, stiffness: 170, mass: 0.8 } });
  const leave = ramp(frame, f(leaveAt), 7, IN);
  const float = Math.sin((frame - start) / 14) * 6;
  return (
    <div
      style={{
        position: "absolute",
        left: width * x,
        top: height * y,
        transform: `translate(-50%, -50%) translateY(${((1 - s) * 70 + float + leave * -40).toFixed(2)}px) scale(${(0.55 + 0.45 * s - leave * 0.15).toFixed(4)})`,
        opacity: Math.min(1, s * 1.6) * (1 - leave),
        filter: leave > 0 ? `blur(${(leave * 12).toFixed(1)}px)` : undefined,
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "20px 34px 20px 22px",
        borderRadius: 999,
        background: C.GLASS_FILL,
        border: `2px solid ${C.GLASS_EDGE}`,
        boxShadow: C.GLASS_DROP,
        backdropFilter: "blur(14px)",
      }}
    >
      <Img src={asset(icon)} style={{ width: 92, height: 92, filter: C.OBJECT_SHADOW }} />
      <span style={{ fontFamily: SANS, fontSize: 56, color: C.TITLE_INK, letterSpacing: "-0.02em" }}>{label}</span>
    </div>
  );
}

function Pop3D({ at, leaveAt, x, y, size, icon, ring = false }: { at: number; leaveAt: number; x: number; y: number; size: number; icon: string; ring?: boolean }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(at);
  if (frame < start - 1 || frame > f(leaveAt) + 8) return null;
  const s = spring({ frame: frame - start, fps, config: { damping: 9, stiffness: 190, mass: 0.7 } });
  const leave = ramp(frame, f(leaveAt), 7, IN);
  const wiggle = ring ? Math.sin((frame - start) * 1.9) * 9 * Math.max(0, 1 - (frame - start) / 30) : 0;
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

// ---------------------------------------------------------------------------------------------
// Overlays in front of the person

// Rolling figure: the digits run fast then settle (ease out).
function rolling(frame: number, from: number, to: number, start: number, frames: number): number {
  return Math.round(interpolate(ramp(frame, start, frames, Easing.out(Easing.cubic)), [0, 1], [from, to]));
}
const spaced = (n: number) => n.toLocaleString("fr-FR").replace(/ | |,/g, " ");

function PageDays() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const [a, b] = PAGE;
  if (frame < f(a) - 1 || frame > f(b) + 1) return null;
  const enter = ramp(frame, f(a), 9);
  const leave = ramp(frame, f(b) - 7, 7, IN);
  const value = rolling(frame, 0, 30000, f(20.05), 16);
  const pulse = interpolate(frame, [f(21.9), f(21.9) + 4, f(21.9) + 12], [1, 1.07, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const underline = ramp(frame, f(22.18), 10);
  const label = ["Dans", "la", "vie,", "on", "a", "à", "peu", "près"];
  const labelWords = FR_WORDS.slice(58, 66);
  // a field of small dots: the days of a life, filling in a wave until the figure is said
  const cols = 26;
  const rows = 34;
  const fill = interpolate(frame, [f(18.0), f(20.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.PAPER_BG,
        clipPath: `inset(${((1 - enter) * 100).toFixed(2)}% 0 0 0 round ${((1 - enter) * 60).toFixed(1)}px)`,
        transform: `translateY(${(-leave * height * 0.25).toFixed(1)}px)`,
        opacity: 1 - leave,
      }}
    >
      <div style={{ position: "absolute", inset: "6% 7%", display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 10, alignContent: "space-between" }}>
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
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column" }}>
        <div style={{ fontFamily: SANS_MID, fontSize: width * 0.056, color: C.PAPER_INK_SOFT, marginBottom: 10, display: "flex", gap: "0.28em", justifyContent: "center" }}>
          {label.map((word, i) => {
            const p = ramp(frame, f(labelWords[i]!.s - 0.04), 7);
            return (
              <span key={i} style={{ opacity: p, transform: `translateY(${((1 - p) * 0.4).toFixed(3)}em)`, filter: `blur(${((1 - p) * 6).toFixed(1)}px)` }}>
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

// "ça passait très très vite": a calendar whose date runs faster and faster, then flies away with a trail.
function FlyingCalendar() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const start = f(23.5);
  const flyAt = f(25.05);
  if (frame < start - 1 || frame > flyAt + 10) return null;
  const s = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 160 } });
  // the date speeds up: day number from a quadratic clock
  const k = Math.max(0, frame - start);
  const day = (Math.floor((k * k) / 9) % 31) + 1;
  const fly = ramp(frame, flyAt, 9, IN);
  const months = ["JANV", "FÉVR", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOÛT", "SEPT", "OCT", "NOV", "DÉC"];
  const month = months[Math.floor((k * k) / 280) % 12]!;
  const card = (ghost: number) => (
    <div
      key={ghost}
      style={{
        position: "absolute",
        left: width * 0.78,
        top: height * 0.13,
        width: 270,
        borderRadius: 34,
        overflow: "hidden",
        background: C.GLASS_FILL,
        border: `2px solid ${C.GLASS_EDGE}`,
        boxShadow: C.GLASS_DROP,
        transform: `translate(-50%, -50%) translateX(${(-fly * width * 1.1 + ghost * fly * 70).toFixed(1)}px) scale(${(0.6 + 0.4 * s).toFixed(4)})`,
        opacity: (ghost === 0 ? 1 : 0.28 / ghost) * Math.min(1, s * 1.5),
        textAlign: "center",
      }}
    >
      <div style={{ background: C.EMBER_PILL, color: C.WHITE, fontFamily: SANS, fontSize: 46, padding: "10px 0" }}>{month}</div>
      <div style={{ fontFamily: DISPLAY, fontSize: 170, lineHeight: 1.1, color: C.TITLE_INK }}>{day}</div>
    </div>
  );
  return <AbsoluteFill>{fly > 0 ? [3, 2, 1, 0].map(card) : card(0)}</AbsoluteFill>;
}

// "chaque jour… perdue": the video blurs, a dark glass panel shows the days lighting up, one day
// singled out ("une journée particulière"), then the days going grey ("perdue").
function DaysPanel() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const [a, b] = BLUR_PANEL;
  if (frame < f(a) - 1 || frame > f(b)) return null;
  const s = spring({ frame: frame - f(a), fps, config: { damping: 15, stiffness: 150 } });
  const leave = ramp(frame, f(b) - 6, 6, IN);
  const cols = 7;
  const count = 35;
  const lit = interpolate(frame, [f(31.34), f(31.34) + 22], [0, count], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lost = interpolate(frame, [f(33.84), f(35.5)], [0, count], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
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
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18, marginBottom: 30 }}>
          <Img src={asset("hourglass_not_done_3d.png")} style={{ width: 88, height: 88, transform: `rotate(${(ramp(frame, f(33.84), 10) * 180).toFixed(1)}deg)` }} />
          <span style={{ fontFamily: SANS, fontSize: 58, color: C.WHITE, letterSpacing: "-0.02em" }}>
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
                  boxShadow: isSpecial && pop > 0 && gone <= 0 ? `0 0 0 ${Math.round(pop * 8)}px ${C.EMBER_AMBER}` : undefined,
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

// "t'auras 80 ans": the age rolls from 30 to 80, big, behind the head.
function AgeBehind() {
  const frame = useCurrentFrame();
  const age = rolling(frame, 30, 80, f(39.7), 14);
  return <TitleBehind text={`${age} ans`} at={39.6} end={40.42} top={0.05} size={0.3} fill="ember" />;
}

function FadeOut() {
  const frame = useCurrentFrame();
  const p = ramp(frame, f(FR_DEMO_DURATION_S - 0.5), f(0.5), Easing.inOut(Easing.cubic));
  return <AbsoluteFill style={{ backgroundColor: C.BW_BACKDROP, opacity: p }} />;
}

// ---------------------------------------------------------------------------------------------
// Sounds: each one placed for what it means (comment = why). `at` = when the sound must be heard
// (its peak), so the riser / whoosh start earlier by their lead time.

type Cue = { at: number; sound: SoundId; variant: number; volume: number };
const CUES: Cue[] = [
  // three excuse cards pop up behind the head: an object appears = pop (60 ms after it shows)
  { at: 5.28 + 0.06, sound: "pop", variant: 0, volume: 0.55 },
  { at: 6.38 + 0.06, sound: "pop", variant: 1, volume: 0.55 },
  { at: 7.46 + 0.06, sound: "pop", variant: 2, volume: 0.55 },
  // "n'importe quoi" slams behind the head with a punch-in, black and white: impact
  { at: 11.96 + 0.02, sound: "hit", variant: 0, volume: 0.75 },
  // the frame shrinks on the repeat: a dry camera shutter (a "freeze" of the picture)
  { at: 13.15 + 0.01, sound: "shutter", variant: 0, volume: 0.45 },
  // build-up to the big page "30 000 jours": a riser that peaks as the page lands
  { at: 17.6, sound: "riser", variant: 0, volume: 0.5 },
  // the figure rolls: quick ticks while the digits run
  ...[20.06, 20.14, 20.22, 20.32, 20.44].map((at, i) => ({ at, sound: "tick" as const, variant: i, volume: 0.32 })),
  // the calendar appears: a page turning
  { at: 23.55, sound: "paper", variant: 1, volume: 0.6 },
  // "très très vite": the calendar flies away = whoosh
  { at: 25.12, sound: "whoosh", variant: 1, volume: 0.65 },
  // "chaque jour qui passe": a clock ticking under the days going grey
  { at: 33.86, sound: "clock", variant: 0, volume: 0.55 },
  // "perdue": a low thud as the last days go grey
  { at: 35.52, sound: "boom", variant: 2, volume: 0.5 },
  // "reporté, reporté": two stamps
  { at: 37.88 + 0.02, sound: "hit", variant: 1, volume: 0.6 },
  { at: 38.24 + 0.02, sound: "hit", variant: 2, volume: 0.6 },
  // "tu vas te réveiller": the alarm clock rings
  { at: 39.14, sound: "ding", variant: 0, volume: 0.55 },
  // the age rolls 30 → 80
  ...[39.74, 39.84, 39.96, 40.1].map((at, i) => ({ at, sound: "tick" as const, variant: i, volume: 0.28 })),
  // "Merde, c'est trop tard": a heartbeat under the black and white
  { at: 41.5, sound: "heartbeat", variant: 1, volume: 0.7 },
  // "c'est fini": a deep boom
  { at: 42.86, sound: "boom", variant: 0, volume: 0.75 },
  // "le temps": the clock again, softer
  { at: 44.32, sound: "clock", variant: 2, volume: 0.42 },
];

function Sounds() {
  return (
    <>
      {CUES.map((cue, i) => {
        const files = SFX_MANIFEST[cue.sound];
        const file = files[cue.variant % files.length]!;
        const from = f(cue.at - file.leadMs / 1000);
        return (
          <Sequence key={i} from={from} durationInFrames={Math.max(1, Math.ceil((file.durationMs / 1000) * FPS))} layout="none">
            <Audio src={staticFile(`sfx/${file.file}`)} volume={cue.volume} />
          </Sequence>
        );
      })}
    </>
  );
}

export function FrDemo() {
  const behind = (
    <AbsoluteFill>
      <GlassCard at={5.22} leaveAt={8.78} x={0.25} y={0.14} icon="microbe_3d.png" label="Covid" />
      <GlassCard at={6.32} leaveAt={8.86} x={0.74} y={0.14} icon="house_3d.png" label="Confinement" />
      <GlassCard at={7.4} leaveAt={8.94} x={0.5} y={0.05} icon="chart_decreasing_3d.png" label="La crise" />
      <TitleBehind text="n'importe" at={11.96} end={13.12} top={0.03} size={0.27} />
      <TitleBehind text="quoi." at={12.3} end={13.12} top={0.15} size={0.27} fill="ember" slam />
      <TitleBehind text="reporté" at={37.88} end={38.66} top={0.03} size={0.24} slam />
      <TitleBehind text="reporté" at={38.24} end={38.66} top={0.15} size={0.24} fill="ember" slam />
      <AgeBehind />
      <TitleBehind text="trop tard." at={42.08} end={43.6} top={0.07} size={0.3} slam />
      <Pop3D at={44.28} leaveAt={46} x={0.82} y={0.16} size={210} icon="mantelpiece_clock_3d.png" />
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: C.BW_BACKDROP }}>
      <Speaker behind={behind} />
      <DaysPanel />
      <FlyingCalendar />
      <Pop3D at={39.1} leaveAt={40.4} x={0.12} y={0.25} size={210} icon="alarm_clock_3d.png" ring />
      <Captions />
      <PageDays />
      <FadeOut />
      <Sounds />
    </AbsoluteFill>
  );
}
