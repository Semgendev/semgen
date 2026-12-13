import { useMemo, type ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { fontFamily } from "../../captions/fonts";
import { toOutput, type KeptSegment } from "../../edit/timeline";
import { itemTimes, type MotionBlock, type MotionBlockKind } from "../blocks";

import * as C from "./motion-colors";

// The motion design blocks over the video (blocks.ts), in front of the speaker and under the
// captions. Each scene of the validated v3 demo (fr-demo-v3.tsx), made to take its own words and
// timing. Blocks stay centred horizontally (Ashanti's rule). Same code in the preview and the export.

const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN = Easing.bezier(0.7, 0, 0.84, 0);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

function ramp(frame: number, from: number, frames: number, easing = OUT): number {
  return interpolate(frame, [from, from + Math.max(1, frames)], [0, 1], { ...clamp, easing });
}

type Fonts = { sans: string; sansMid: string; serif: string; display: string; hand: string; marker: string };

// What a block draws with: its words, when its items come in (local frames), its length (frames),
// and a unit that keeps the sizes of a 1080-wide portrait frame on any format.
type BlockView = {
  title: string;
  items: string[];
  value: number;
  beats: number[];
  frames: number;
  u: number;
  fonts: Fonts;
};

// --- stamp: a red stamp slammed on the picture, rotated (B5) ---
function Stamp({ title, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const p = ramp(frame, 0, 5);
  const out = ramp(frame, frames - 5, 5, IN);
  const size = Math.min(172 * u, (width * 0.82) / Math.max(4, title.length * 0.62));
  return (
    <div
      style={{
        position: "absolute",
        left: width * 0.5,
        top: height * 0.4,
        transform: `translate(-50%, -50%) rotate(${interpolate(p, [0, 1], [-11, -6]).toFixed(2)}deg) scale(${interpolate(p, [0, 1], [1.6, 1]).toFixed(3)})`,
        opacity: Math.min(1, p * 2) * (1 - out),
        border: `${12 * u}px solid ${C.STAMP_RED}`,
        borderRadius: 22 * u,
        padding: `${8 * u}px ${34 * u}px 0`,
        fontFamily: fonts.display,
        fontSize: size,
        lineHeight: 1.05,
        color: C.STAMP_RED,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        textShadow: C.STAMP_RED_GLOW,
        boxShadow: C.STAMP_RED_GLOW,
        mixBlendMode: "screen",
      }}
    >
      {title.toLocaleUpperCase()}
    </div>
  );
}

// --- bubbles: chat bubbles pop in turn, a typing bubble, then they fly away (B9) ---
function Bubbles({ items, beats, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const leave = ramp(frame, frames - 7, 7, IN);
  const dotsAt = Math.min(frames - 12, (beats.at(-1) ?? 0) + 14);
  const row = (side: number, child: ReactNode, at: number, key: string) => {
    const s = spring({ frame: frame - at, fps, config: { damping: 12, stiffness: 220, mass: 0.6 } });
    if (frame < at) return null;
    return (
      <div
        key={key}
        style={{
          alignSelf: "center",
          transform: `translateX(${(side * width * 0.08).toFixed(1)}px) scale(${(s * (1 - leave * 0.3)).toFixed(4)}) translateY(${(-leave * 160 * u).toFixed(1)}px)`,
          transformOrigin: side < 0 ? "0% 100%" : "100% 100%",
          opacity: 1 - leave,
        }}
      >
        {child}
      </div>
    );
  };
  const bubble = (text: string, i: number) => (
    <div
      style={{
        padding: `${26 * u}px ${40 * u}px`,
        borderRadius: 48 * u,
        [i % 2 ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 10 * u,
        background: i % 2 ? C.EMBER_PILL : C.GLASS_FILL,
        color: i % 2 ? C.WHITE : C.TITLE_INK,
        fontFamily: fonts.sans,
        fontSize: 64 * u,
        whiteSpace: "nowrap",
        boxShadow: C.GLASS_DROP,
      }}
    >
      {text}
    </div>
  );
  const dots = (
    <div
      style={{
        display: "flex",
        gap: 14 * u,
        padding: `${30 * u}px ${38 * u}px`,
        borderRadius: 48 * u,
        background: C.GLASS_FILL,
        boxShadow: C.GLASS_DROP,
      }}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 22 * u,
            height: 22 * u,
            borderRadius: 99,
            backgroundColor: C.TITLE_INK,
            opacity: 0.3 + 0.7 * Math.max(0, Math.sin((frame - dotsAt) / 3 - i * 0.9)),
          }}
        />
      ))}
    </div>
  );
  const side = (i: number) => (i % 2 ? 1 : -1);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: height * 0.12,
        display: "flex",
        flexDirection: "column",
        gap: 22 * u,
      }}
    >
      {items.map((text, i) => row(side(i), bubble(text, i), beats[i] ?? 0, `b${i}`))}
      {dotsAt > (beats.at(-1) ?? 0) ? row(side(items.length), dots, dotsAt, "dots") : null}
    </div>
  );
}

function Cross({ p, size }: { p: number; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ flexShrink: 0 }}>
      {["M10 10 L54 54", "M54 10 L10 54"].map((d, i) => (
        <path
          key={d}
          d={d}
          stroke={C.STAMP_RED}
          strokeWidth={11}
          strokeLinecap="round"
          fill="none"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - Math.min(1, Math.max(0, p * 2 - i))}
        />
      ))}
    </svg>
  );
}

// --- list: a handwritten title, glass pills that pop then get a red ✗; at the end the list tips
// over and slides away (A9, P "rangement") ---
function List({ title, items, beats, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const head = ramp(frame, 0, 8);
  const tidyAt = frames - 16;
  const tidy = spring({ frame: frame - tidyAt, fps, config: { damping: 16, stiffness: 110 } });
  const gone = ramp(frame, frames - 8, 8, IN);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: height * 0.06,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transformOrigin: "50% 30%",
        transform: `translateX(${(-tidy * width * 0.42 - gone * width * 0.4).toFixed(1)}px) rotate(${(tidy * -90).toFixed(2)}deg) scale(${(1 - tidy * 0.45).toFixed(3)})`,
        opacity: 1 - gone,
        filter: tidy > 0.01 ? `blur(${(tidy * 3).toFixed(1)}px)` : undefined,
      }}
    >
      {title ? (
        <div
          style={{
            fontFamily: fonts.hand,
            fontSize: 82 * u,
            color: C.WHITE,
            textShadow: C.CAPTION_SHADOW,
            opacity: head,
            transform: `translateY(${((1 - head) * 20).toFixed(1)}px) rotate(-3deg)`,
            marginBottom: 14 * u,
          }}
        >
          {title}
        </div>
      ) : null}
      {items.map((label, i) => {
        const start = beats[i] ?? 0;
        if (frame < start) return null;
        const s = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 190, mass: 0.7 } });
        return (
          <div
            key={`${i}-${label}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18 * u,
              marginBottom: 14 * u,
              padding: `${12 * u}px ${22 * u}px ${12 * u}px ${30 * u}px`,
              borderRadius: 999,
              background: C.GLASS_FILL,
              boxShadow: C.GLASS_DROP,
              transform: `translateX(${((1 - s) * -80 * u).toFixed(1)}px) scale(${(0.7 + 0.3 * s).toFixed(3)})`,
              opacity: Math.min(1, s * 1.6),
            }}
          >
            <span
              style={{
                fontFamily: fonts.sans,
                fontSize: 54 * u,
                color: C.TITLE_INK,
                letterSpacing: "-0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </span>
            <Cross p={ramp(frame, start + 7, 5)} size={64 * u} />
          </div>
        );
      })}
    </div>
  );
}

function spaced(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// --- counter: a paper page; a field of dots fills in a wave, the figure rolls up and pulses, an
// underline is drawn, the unit comes in below (B4, v2/v3 "30 000 jours") ---
function Counter({ title, items, value, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const enter = ramp(frame, 0, 9);
  const leave = ramp(frame, frames - 7, 7, IN);
  const rollAt = 15;
  const rollFrames = 18;
  const shown = Math.round(interpolate(ramp(frame, rollAt, rollFrames, Easing.out(Easing.cubic)), [0, 1], [0, value]));
  const pulseAt = rollAt + rollFrames;
  const pulse = interpolate(frame, [pulseAt, pulseAt + 4, pulseAt + 12], [1, 1.07, 1], clamp);
  const figure = spaced(value);
  const figureSize = Math.min(width * 0.34, (width * 0.86) / Math.max(1, figure.length * 0.52));
  const fill = interpolate(frame, [4, Math.max(5, frames * 0.6)], [0, 1], clamp);
  const cols = 22;
  const rows = Math.round((cols * height) / width);
  const unit = items[0];
  const words = title ? title.split(/\s+/) : [];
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
                width: 12 * u,
                height: 12 * u,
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
        {words.length ? (
          <div
            style={{
              fontFamily: fonts.sansMid,
              fontSize: 60 * u,
              color: C.PAPER_INK_SOFT,
              marginBottom: 10 * u,
              display: "flex",
              flexWrap: "wrap",
              gap: "0 0.28em",
              justifyContent: "center",
              maxWidth: width * 0.84,
              textAlign: "center",
            }}
          >
            {words.map((word, i) => {
              const p = ramp(frame, 4 + i * 2, 7);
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
        ) : null}
        <div
          style={{
            fontFamily: fonts.display,
            fontSize: figureSize,
            lineHeight: 1,
            backgroundImage: C.EMBER_TEXT_FILL,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            transform: `scale(${pulse.toFixed(4)})`,
            opacity: ramp(frame, rollAt - 1, 4),
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {spaced(shown)}
        </div>
        <svg width={width * 0.62} height={40 * u} viewBox="0 0 620 40" preserveAspectRatio="none">
          <path
            d="M10 28 C 160 6, 420 6, 610 22"
            fill="none"
            stroke={C.EMBER}
            strokeWidth={12}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - ramp(frame, pulseAt + 2, 10)}
          />
        </svg>
        {unit ? (
          <div
            style={{
              fontFamily: fonts.serif,
              fontSize: 160 * u,
              color: C.PAPER_INK,
              lineHeight: 1,
              marginTop: 6 * u,
              opacity: ramp(frame, pulseAt - 4, 6),
              transform: `translateY(${((1 - ramp(frame, pulseAt - 4, 8)) * 30 * u).toFixed(1)}px)`,
            }}
          >
            {unit}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// --- notification: drops from the top, its message typed with a blinking cursor (B9) ---
function Notification({ title, items, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 14, stiffness: 160, mass: 0.8 } });
  const leave = ramp(frame, frames - 7, 7, IN);
  const message = items[0] ?? "";
  const chars = Math.round(interpolate(frame, [6, Math.max(7, frames * 0.62)], [0, message.length], clamp));
  return (
    <div
      style={{
        position: "absolute",
        left: width * 0.05,
        right: width * 0.05,
        top: height * 0.045,
        transform: `translateY(${((1 - s) * -height * 0.2 - leave * height * 0.2).toFixed(1)}px)`,
        padding: `${30 * u}px ${34 * u}px`,
        borderRadius: 46 * u,
        background: C.NOTIF_FILL,
        border: `${2 * u}px solid ${C.NOTIF_EDGE}`,
        boxShadow: C.CARD_SHADOW,
        backdropFilter: "blur(20px)",
        display: "flex",
        gap: 26 * u,
        alignItems: "center",
      }}
    >
      <div
        style={{
          width: 104 * u,
          height: 104 * u,
          borderRadius: 28 * u,
          background: C.EMBER_PILL,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* a bell drawn in two strokes, swinging as it lands */}
        <svg
          width={64 * u}
          height={64 * u}
          viewBox="0 0 64 64"
          style={{ transform: `rotate(${(Math.sin(frame * 1.9) * 14 * Math.max(0, 1 - frame / 24)).toFixed(2)}deg)` }}
        >
          <path d="M32 8 C 18 8 14 20 14 30 L 14 42 L 8 48 L 56 48 L 50 42 L 50 30 C 50 20 46 8 32 8 Z" fill={C.WHITE} />
          <circle cx={32} cy={54} r={6} fill={C.WHITE} />
        </svg>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: fonts.sansMid,
            fontSize: 34 * u,
            color: C.NOTIF_TEXT_SOFT,
          }}
        >
          <span>{(title || "").toLocaleUpperCase()}</span>
          <span>•••</span>
        </div>
        <div
          style={{
            fontFamily: fonts.sans,
            fontSize: 52 * u,
            color: C.WHITE,
            letterSpacing: "-0.02em",
            marginTop: 4 * u,
          }}
        >
          {message.slice(0, chars)}
          <span style={{ opacity: frame % 16 < 8 ? 1 : 0, color: C.EMBER }}>|</span>
        </div>
      </div>
    </div>
  );
}

// --- calendar: the date runs faster and faster, speed lines, then it flies away with a trail ---
const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
function Calendar({ frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 12, stiffness: 160 } });
  const flyAt = frames - 10;
  const fly = ramp(frame, flyAt, 9, IN);
  const k = Math.max(0, frame);
  const day = (Math.floor((k * k) / 9) % 31) + 1;
  const month = MONTHS[Math.floor((k * k) / 280) % 12]!;
  const speed = Math.min(1, k / 40);
  const card = (ghost: number) => (
    <div
      key={ghost}
      style={{
        position: "absolute",
        left: width * 0.5,
        top: height * 0.2,
        width: 300 * u,
        borderRadius: 36 * u,
        overflow: "hidden",
        background: C.GLASS_FILL,
        border: `${2 * u}px solid ${C.GLASS_EDGE}`,
        boxShadow: C.GLASS_DROP,
        transform: `translate(-50%, -50%) translateX(${(-fly * width * 1.1 + ghost * fly * 70 * u).toFixed(1)}px) scale(${(0.6 + 0.4 * s).toFixed(4)})`,
        opacity: (ghost === 0 ? 1 : 0.28 / ghost) * Math.min(1, s * 1.5),
        textAlign: "center",
      }}
    >
      <div style={{ background: C.EMBER_PILL, color: C.WHITE, fontFamily: fonts.sans, fontSize: 50 * u, padding: `${10 * u}px 0` }}>
        {month}
      </div>
      <div style={{ fontFamily: fonts.display, fontSize: 190 * u, lineHeight: 1.1, color: C.TITLE_INK }}>{day}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      {Array.from({ length: 14 }, (_, i) => {
        const y = ((i * 137) % 100) / 100;
        const x = (((frame * (18 + i * 3) * u + i * 211) % (width * 1.6)) - width * 0.3) / width;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: height * (0.04 + y * 0.32),
              left: width * (1 - x),
              width: width * (0.12 + speed * 0.3),
              height: 4 * u,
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

// --- roulette: the options roll one notch per beat; the active one sharp, serif and white (P3) ---
function Roulette({ items, beats, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const enter = ramp(frame, 0, 6);
  const leave = ramp(frame, frames - 4, 4, IN);
  let pos = 0;
  beats.forEach((at, i) => {
    if (i > 0) pos += spring({ frame: frame - at, fps, config: { damping: 22, stiffness: 180, mass: 0.8 } });
  });
  const lineH = 140 * u;
  const centre = height * 0.4;
  return (
    <AbsoluteFill style={{ opacity: enter * (1 - leave) }}>
      {[-1, 1].map((side) => (
        <div
          key={side}
          style={{
            position: "absolute",
            left: width * 0.14,
            right: width * 0.14,
            top: centre + side * lineH * 0.55,
            height: 5 * u,
            borderRadius: 5,
            background: C.EMBER,
            boxShadow: C.EMBER_PILL_GLOW,
          }}
        />
      ))}
      {items.map((text, i) => {
        const d = i - pos;
        const ad = Math.abs(d);
        if (ad > 3) return null;
        return (
          <div
            key={`${i}-${text}`}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              textAlign: "center",
              top: centre + d * lineH,
              transform: `translateY(-50%) scale(${(1 - 0.08 * ad).toFixed(3)})`,
              fontFamily: ad < 0.5 ? fonts.serif : fonts.sans,
              fontSize: (ad < 0.5 ? 118 : 92) * u,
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

// --- black word: cut to black, the word alone, red, glowing, pulsing (W1-10, D9) ---
function BlackWord({ title, frames, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const p = ramp(frame, 2, 6);
  const out = ramp(frame, frames - 3, 3, IN);
  const pulse = 1 + 0.03 * Math.sin(frame / 3);
  const size = Math.min(width * 0.26, (width * 0.86) / Math.max(3, title.length * 0.5));
  return (
    <AbsoluteFill
      style={{ backgroundColor: C.BW_BACKDROP, justifyContent: "center", alignItems: "center", opacity: 1 - out }}
    >
      <div
        style={{
          fontFamily: fonts.serif,
          fontSize: size,
          color: C.STAMP_RED,
          textShadow: C.STAMP_RED_GLOW,
          whiteSpace: "nowrap",
          opacity: p,
          transform: `scale(${(pulse * (0.9 + 0.1 * p)).toFixed(4)})`,
          filter: `blur(${((1 - p) * 10).toFixed(1)}px)`,
        }}
      >
        {title}
      </div>
    </AbsoluteFill>
  );
}

// --- end card: warm dark background, a handwritten line, a to-do list whose words get a painted
// strike-through one after the other (D10) ---
function EndCard({ title, items, beats, frames, u, fonts }: BlockView) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const bg = ramp(frame, 0, 6);
  const out = ramp(frame, frames - 6, 6, IN);
  return (
    <AbsoluteFill style={{ opacity: 1 - out }}>
      <AbsoluteFill style={{ background: C.END_BG, opacity: bg }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column", top: height * 0.1 }}>
        {title ? (
          <div
            style={{
              fontFamily: fonts.hand,
              fontSize: 66 * u,
              color: C.EMBER_AMBER,
              marginBottom: 22 * u,
              opacity: ramp(frame, 4, 8),
              transform: "rotate(-3deg)",
              textAlign: "center",
              maxWidth: width * 0.86,
            }}
          >
            {title}
          </div>
        ) : null}
        {items.map((text, i) => {
          const at = beats[i] ?? 0;
          const s = spring({ frame: frame - at, fps, config: { damping: 14, stiffness: 150 } });
          const strike = ramp(frame, at + 8, 7);
          return (
            <div
              key={`${i}-${text}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 24 * u,
                marginBottom: 22 * u,
                transform: `translateY(${((1 - s) * 60 * u).toFixed(1)}px)`,
                opacity: frame < at ? 0 : Math.min(1, s * 1.5),
              }}
            >
              <span style={{ width: 58 * u, height: 58 * u, borderRadius: 14 * u, border: `${5 * u}px solid ${C.WHITE}`, opacity: 0.8 }} />
              <span style={{ position: "relative", fontFamily: fonts.marker, fontSize: 92 * u, color: C.WHITE, whiteSpace: "nowrap" }}>
                {text}
                <svg
                  viewBox="0 0 100 20"
                  preserveAspectRatio="none"
                  style={{ position: "absolute", left: "-4%", top: "38%", width: "108%", height: "36%", overflow: "visible" }}
                >
                  <path
                    d={i % 2 ? "M0 12 C 30 4, 60 18, 100 8" : "M0 8 C 35 16, 70 2, 100 12"}
                    stroke={C.STAMP_RED}
                    strokeWidth={9 * u}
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
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// --- flash: white, 0 → 100 → 0 in 3 / 2 / 3 frames (B8) ---
function Flash() {
  const frame = useCurrentFrame();
  const v = interpolate(frame, [0, 3, 5, 8], [0, 1, 1, 0], clamp);
  return <AbsoluteFill style={{ backgroundColor: C.FLASH_WHITE, opacity: v }} />;
}

// --- glitch: 3 frames of RGB slices (W2-4) ---
function Glitch() {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  if (frame > 3) return null;
  return (
    <AbsoluteFill style={{ mixBlendMode: "screen" }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: height * ((i * 0.17 + frame * 0.07) % 1),
            height: height * 0.035,
            transform: `translateX(${((i % 2 ? 1 : -1) * (24 + frame * 12)).toFixed(0)}px)`,
            background: i % 2 ? C.GLITCH_CYAN : C.GLITCH_RED,
            opacity: 0.55,
          }}
        />
      ))}
      <AbsoluteFill
        style={{ boxShadow: `inset ${12 + frame * 6}px 0 0 ${C.GLITCH_RED}, inset -${12 + frame * 6}px 0 0 ${C.GLITCH_CYAN}` }}
      />
    </AbsoluteFill>
  );
}

const DRAW: Record<MotionBlockKind, (view: BlockView) => ReactNode> = {
  stamp: Stamp,
  bubbles: Bubbles,
  list: List,
  counter: Counter,
  notification: Notification,
  calendar: Calendar,
  roulette: Roulette,
  "black-word": BlackWord,
  "end-card": EndCard,
  flash: Flash,
  glitch: Glitch,
};

export function MotionLayer({
  blocks,
  segments,
}: {
  // cleaned blocks (EditedTimeline.blocks), source ms
  blocks: readonly MotionBlock[];
  segments?: KeptSegment[];
}) {
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, (height * 9) / 16) / 1080;
  const fonts = useMemo<Fonts>(
    () => ({
      sans: fontFamily({ font: "inter-tight", weight: 800, italic: false }),
      sansMid: fontFamily({ font: "inter-tight", weight: 600, italic: false }),
      serif: fontFamily({ font: "instrument", weight: 400, italic: true }),
      display: fontFamily({ font: "anton", weight: 400, italic: false }),
      hand: fontFamily({ font: "caveat", weight: 700, italic: false }),
      marker: fontFamily({ font: "permanent-marker", weight: 400, italic: false }),
    }),
    [],
  );
  const out = (ms: number) => (segments ? toOutput(segments, ms) : ms);
  const toFrame = (ms: number) => Math.round((ms / 1000) * fps);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {blocks.map((block, index) => {
        const from = toFrame(out(block.start));
        const frames = Math.max(2, toFrame(out(block.end)) - from);
        const Draw = DRAW[block.kind];
        const view: BlockView = {
          title: block.title ?? "",
          items: block.items,
          value: block.value ?? 0,
          beats: itemTimes(block).map((ms) => Math.max(0, toFrame(out(ms)) - from)),
          frames,
          u,
          fonts,
        };
        return (
          <Sequence key={`${index}-${block.kind}-${block.start}`} from={from} durationInFrames={frames} layout="none">
            <AbsoluteFill>
              <Draw {...view} />
            </AbsoluteFill>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
