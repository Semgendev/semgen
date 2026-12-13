import type { CSSProperties } from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

import { fontFamily } from "../../captions/fonts";

import {
  HUD_BG_CENTER,
  HUD_BG_EDGE,
  HUD_DASH,
  HUD_GLOW_GREEN,
  HUD_GLOW_SHADOW,
  HUD_OUTLINE_DIGITS,
  HUD_RULER,
  HUD_TITLE_SHADOW,
  OBJECT_SHADOW,
  PAGE_INK_ON_DARK,
  PAGE_MINT,
  PAGE_MINT_INK,
  PILL_BG,
  PILL_BORDER,
  PILL_INK,
  PILL_SHADOW,
  PIN_RED,
  PIN_RED_DARK,
  PIN_RING,
  STEP_INK,
  WALL_DARK,
  WALL_GRID,
  WALL_LIGHT,
  WINDOW_SHADOW,
} from "./motion-colors";

// Full-frame "pages" of the motion design v3 catalogue (docs/features/motion-catalogue-v3.md §B).
// Every page is drawn in frames relative to its own start (`local`), with the timings measured in
// the study. Assets: Fluent Emoji 3D (MIT) and flag-icons (MIT).

const SANS = { font: "manrope", weight: 700, italic: false } as const;
const SANS_MED = { font: "manrope", weight: 600, italic: false } as const;
const SERIF = { font: "instrument", weight: 400, italic: true } as const;
const CONDENSED = { font: "bebas", weight: 400, italic: false } as const;
const out = Easing.out(Easing.cubic);
const back = Easing.out(Easing.back(1.8));

export function asset(name: string): string {
  return staticFile(`_dev/motion/${name}`);
}

function clamp01(frame: number, from: number, to: number, easing = out): number {
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });
}

// ---------------------------------------------------------------- shared dark HUD backdrop (B4/B6)
function HudBackdrop({ local }: { local: number }) {
  const { width, height } = useVideoConfig();
  const ruler = (x: number) => (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 0,
        bottom: 0,
        width: 6,
        backgroundImage: `repeating-linear-gradient(180deg, ${HUD_RULER} 0 3px, transparent 3px 22px)`,
        opacity: 0.8,
      }}
    />
  );
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, ${HUD_BG_CENTER} 0%, ${HUD_BG_EDGE} 78%)` }}>
      {/* drifting fog */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: width * 0.9,
            height: width * 0.9,
            left: width * (0.1 + i * 0.25) - width * 0.45 + Math.sin((local + i * 40) / 60) * 40,
            top: height * (0.15 + i * 0.3) - width * 0.45,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${HUD_RULER} 0%, transparent 65%)`,
            opacity: 0.12,
            filter: "blur(40px)",
          }}
        />
      ))}
      {ruler(width * 0.055)}
      {ruler(width * 0.94)}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- B4 counter
export function CounterPage({ local, label, value, suffix, labelStart }: { local: number; label: string; value: number; suffix: string; labelStart: number }) {
  const { width, height, fps } = useVideoConfig();
  const scrollEnd = Math.round(0.6 * fps);
  const countEnd = scrollEnd + Math.round(0.9 * fps);
  const scrolling = local < scrollEnd;
  // phase 1: huge outlined figures racing sideways, a new random figure every 2 frames
  const seed = Math.floor(local / 2);
  const fake = `${Math.floor(random(`n${seed}`) * 900 + 100)},${Math.floor(random(`m${seed}`) * 900 + 100)}`;
  const counted = Math.round(value * clamp01(local, scrollEnd, countEnd, Easing.out(Easing.quad)));
  const formatted = counted.toLocaleString("fr-FR").replace(/ | /g, " ");
  const pop = clamp01(local, scrollEnd, scrollEnd + 6, back);
  const labelWords = label.split(" ");
  return (
    <AbsoluteFill>
      <HudBackdrop local={local} />
      {scrolling ? (
        <div
          style={{
            position: "absolute",
            top: height * 0.37,
            left: -width * 0.3 - local * 38,
            whiteSpace: "nowrap",
            fontFamily: fontFamily(CONDENSED),
            fontSize: width * 0.5,
            color: "transparent",
            WebkitTextStroke: `3px ${HUD_OUTLINE_DIGITS}`,
            letterSpacing: "0.02em",
          }}
        >
          {fake},{fake}
        </div>
      ) : null}
      <div style={{ position: "absolute", top: height * 0.39, left: 0, right: 0, display: "flex", justifyContent: "center", gap: width * 0.014 }}>
        {labelWords.map((word, i) => {
          const at = labelStart + i * 3;
          const p = clamp01(local, at, at + 5);
          return (
            <span key={i} style={{ fontFamily: fontFamily(SANS), fontSize: width * 0.05, color: PAGE_INK_ON_DARK, letterSpacing: "-0.03em", opacity: local < at ? 0 : 0.35 + 0.65 * p, transform: `translateY(${(1 - p) * 14}px)`, display: "inline-block" }}>
              {word}
            </span>
          );
        })}
      </div>
      {!scrolling ? (
        <div style={{ position: "absolute", top: height * 0.45, left: 0, right: 0, textAlign: "center", transform: `scale(${0.85 + 0.15 * pop})`, opacity: pop }}>
          <div style={{ fontFamily: fontFamily(CONDENSED), fontSize: width * 0.2, lineHeight: 1, color: HUD_GLOW_GREEN, textShadow: HUD_GLOW_SHADOW, letterSpacing: "0.01em" }}>
            {formatted}
          </div>
          <div style={{ fontFamily: fontFamily(SANS), fontSize: width * 0.05, color: PAGE_INK_ON_DARK, marginTop: width * 0.01, letterSpacing: "0.12em" }}>{suffix}</div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- B7 step with an iPhone-like pill
export function StepPage({ local, step, text, icon }: { local: number; step: string; text: string; icon: string }) {
  const { width, height } = useVideoConfig();
  const pillH = width * 0.085;
  const fullW = width * 0.72;
  const t0 = 8; // the pill starts after the title is read
  const lineH = clamp01(local, t0, t0 + 4);
  const square = clamp01(local, t0 + 4, t0 + 8);
  const widen = clamp01(local, t0 + 8, t0 + 18, Easing.out(Easing.back(1.1)));
  const w = local < t0 + 4 ? 6 : local < t0 + 8 ? 6 + (pillH - 6) * square : pillH + (fullW - pillH) * widen;
  const h = local < t0 + 4 ? pillH * lineH : pillH;
  const typed = Math.max(0, Math.floor((local - (t0 + 12)) * 1.4));
  const iconPop = clamp01(local, t0 + 11, t0 + 17, back);
  const titleIn = clamp01(local, 0, 6);
  const drift = local * 0.6;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, ${WALL_LIGHT} 0%, ${WALL_DARK} 100%)`, overflow: "hidden" }}>
      {/* window light: blurred bars of shadow crossing the wall */}
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: -width * 0.5,
            top: height * (0.05 + i * 0.27) + drift,
            width: width * 2,
            height: height * 0.055,
            backgroundColor: WINDOW_SHADOW,
            transform: "rotate(-24deg)",
            filter: "blur(22px)",
          }}
        />
      ))}
      <div style={{ position: "absolute", left: width * 0.17, top: -50, bottom: -50, width: width * 0.07, backgroundColor: WINDOW_SHADOW, filter: "blur(26px)" }} />
      {/* fine grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(90deg, ${WALL_GRID} 1px, transparent 1px), linear-gradient(0deg, ${WALL_GRID} 1px, transparent 1px)`,
          backgroundSize: `${width / 4}px ${width / 4}px`,
        }}
      />
      <div style={{ position: "absolute", top: height * 0.43, left: 0, right: 0, textAlign: "center", opacity: titleIn, transform: `translateY(${(1 - titleIn) * 12}px) skewX(-9deg)` }}>
        <span style={{ fontFamily: fontFamily(SANS), fontSize: width * 0.06, color: STEP_INK, letterSpacing: "-0.03em" }}>{step}</span>
      </div>
      {local >= t0 ? (
        <div
          style={{
            position: "absolute",
            top: height * 0.5,
            left: (width - w) / 2,
            width: w,
            height: h,
            marginTop: (pillH - h) / 2,
            borderRadius: pillH * 0.32,
            backgroundColor: PILL_BG,
            border: `1px solid ${PILL_BORDER}`,
            boxShadow: PILL_SHADOW,
            display: "flex",
            alignItems: "center",
            gap: pillH * 0.22,
            padding: `0 ${pillH * 0.28}px`,
            overflow: "hidden",
            whiteSpace: "nowrap",
          }}
        >
          <Img src={asset(icon)} style={{ width: pillH * 0.62, height: pillH * 0.62, transform: `scale(${iconPop})`, flex: "none" }} />
          <span style={{ fontFamily: fontFamily(SANS_MED), fontSize: pillH * 0.4, color: PILL_INK, letterSpacing: "-0.01em" }}>{text.slice(0, typed)}</span>
        </div>
      ) : null}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- B6 two map pins + dashed arc
function Pin({ flag, size }: { flag: string; size: number }) {
  return (
    <svg width={size} height={size * 1.32} viewBox="0 0 100 132" style={{ overflow: "visible", filter: OBJECT_SHADOW }}>
      <defs>
        <clipPath id={`clip-${flag}`}>
          <circle cx="50" cy="48" r="34" />
        </clipPath>
        <linearGradient id="pin-shade" x1="0" x2="1">
          <stop offset="0" stopColor={PIN_RED} />
          <stop offset="1" stopColor={PIN_RED_DARK} />
        </linearGradient>
      </defs>
      <path d="M50 130 C 40 105, 4 86, 4 50 A 46 46 0 1 1 96 50 C 96 86, 60 105, 50 130 Z" fill="url(#pin-shade)" />
      <circle cx="50" cy="48" r="38" fill={PIN_RING} />
      <image href={asset(flag)} x="16" y="14" width="68" height="68" clipPath={`url(#clip-${flag})`} preserveAspectRatio="xMidYMid slice" />
      <ellipse cx="50" cy="131" rx="14" ry="4" fill={PIN_RED_DARK} opacity="0.6" />
    </svg>
  );
}

export function PinsPage({ local, title, from, to }: { local: number; title: string; from: string; to: string }) {
  const { width, height } = useVideoConfig();
  const enter = clamp01(local, 0, 7, Easing.out(Easing.back(1.4)));
  const speed = Math.abs(interpolate(local, [0, 3, 7], [1, 0.6, 0], { extrapolateRight: "clamp" }));
  const pinSize = width * 0.2;
  const leftX = width * 0.2;
  const rightX = width * 0.6;
  const pinTop = height * 0.44;
  const titleIn = clamp01(local, 2, 9);
  // dashed arc under the pins, drawn left to right (measured: ≈400 ms)
  const drawStart = 14;
  const draw = clamp01(local, drawStart, drawStart + 12, Easing.inOut(Easing.cubic));
  const x1 = leftX + pinSize / 2;
  const x2 = rightX + pinSize / 2;
  const yBase = pinTop + pinSize * 1.32;
  const ctrlY = yBase + height * 0.09;
  const path = `M ${x1} ${yBase} Q ${(x1 + x2) / 2} ${ctrlY} ${x2} ${yBase}`;
  const length = (x2 - x1) * 1.15;
  // the plane follows the arc once it is drawn
  const fly = clamp01(local, drawStart + 12, drawStart + 40, Easing.inOut(Easing.quad));
  const bx = (t: number) => (1 - t) ** 2 * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t ** 2 * x2;
  const by = (t: number) => (1 - t) ** 2 * yBase + 2 * (1 - t) * t * ctrlY + t ** 2 * yBase;
  const angle = (Math.atan2(by(Math.min(1, fly + 0.02)) - by(fly), bx(Math.min(1, fly + 0.02)) - bx(fly)) * 180) / Math.PI;
  return (
    <AbsoluteFill>
      <HudBackdrop local={local} />
      <div style={{ position: "absolute", top: height * 0.34, left: 0, right: 0, textAlign: "center", opacity: titleIn, transform: `translateX(${(1 - enter) * width * 0.6}px)` }}>
        <span style={{ fontFamily: fontFamily(CONDENSED), fontSize: width * 0.115, color: PAGE_INK_ON_DARK, textShadow: HUD_TITLE_SHADOW, letterSpacing: "0.02em" }}>{title.toUpperCase()}</span>
      </div>
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${(1 - enter) * width * 0.7}px)`, filter: `blur(${speed * 10}px)` }}>
        <div style={{ position: "absolute", left: leftX, top: pinTop + Math.sin(local / 9) * 4 }}>
          <Pin flag={from} size={pinSize} />
        </div>
        <div style={{ position: "absolute", left: rightX, top: pinTop + Math.sin(local / 9 + 1.4) * 4 }}>
          <Pin flag={to} size={pinSize} />
        </div>
      </div>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <mask id="arc-reveal">
            <path d={path} stroke="white" strokeWidth="18" fill="none" strokeDasharray={length} strokeDashoffset={length * (1 - draw)} />
          </mask>
        </defs>
        <path d={path} stroke={HUD_DASH} strokeWidth="5" fill="none" strokeDasharray="16 14" strokeLinecap="round" mask="url(#arc-reveal)" />
      </svg>
      {local >= drawStart + 12 ? (
        <Img
          src={asset("airplane_3d.png")}
          style={{
            position: "absolute",
            width: width * 0.1,
            left: bx(fly) - width * 0.05,
            top: by(fly) - width * 0.05,
            transform: `rotate(${angle + 40}deg) scale(${clamp01(local, drawStart + 12, drawStart + 17, back)})`,
            filter: OBJECT_SHADOW,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- B2 + B3 mint text page with floating objects
function Letters({ text, start, style }: { text: string; start: number; style: CSSProperties }) {
  const frame = useCurrentFrame();
  return (
    <span style={style}>
      {[...text].map((ch, i) => {
        const at = start + i * 0.9;
        const p = clamp01(frame, at, at + 6);
        return (
          <span key={i} style={{ opacity: p, filter: `blur(${(1 - p) * 8}px)`, display: "inline-block", whiteSpace: "pre" }}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

export function MintPage({ local, line1, line2, objects, line2Start }: { local: number; line1: string; line2: string; objects: string[]; line2Start: number }) {
  const { width, height } = useVideoConfig();
  const spots = [
    { x: 0.62, y: 0.06, size: 0.42, rot: -18, blur: 7, dx: -0.6, dy: 0.35 },
    { x: -0.1, y: 0.68, size: 0.5, rot: 14, blur: 9, dx: 0.5, dy: -0.3 },
    { x: 0.7, y: 0.74, size: 0.3, rot: -8, blur: 4, dx: -0.3, dy: -0.4 },
  ];
  return (
    <AbsoluteFill style={{ backgroundColor: PAGE_MINT, overflow: "hidden" }}>
      {spots.map((spot, i) => {
        const name = objects[i % objects.length] ?? "";
        const enter = clamp01(local, i * 3, i * 3 + 10);
        return (
          <Img
            key={i}
            src={asset(name)}
            style={{
              position: "absolute",
              left: width * spot.x + local * spot.dx,
              top: height * spot.y + local * spot.dy,
              width: width * spot.size,
              transform: `rotate(${spot.rot + local * 0.05}deg)`,
              filter: `blur(${spot.blur + (1 - enter) * 10}px)`,
              opacity: enter * 0.9,
            }}
          />
        );
      })}
      <div style={{ position: "absolute", top: height * 0.43, left: 0, right: 0, textAlign: "center", color: PAGE_MINT_INK }}>
        <Letters text={line1} start={2} style={{ fontFamily: fontFamily(SANS), fontSize: width * 0.06, letterSpacing: "-0.035em" }} />
        <div style={{ marginTop: -width * 0.006 }}>
          <Letters text={line2} start={line2Start} style={{ fontFamily: fontFamily(SERIF), fontStyle: "italic", fontSize: width * 0.085, letterSpacing: "-0.015em" }} />
        </div>
      </div>
    </AbsoluteFill>
  );
}
