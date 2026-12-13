import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { fontFamily } from "../../captions/fonts";
import { toOutput, type KeptSegment } from "../../edit/timeline";
import {
  BROLL_BACKDROP,
  BROLL_CARD_PAPER,
  BROLL_CARD_SHADOW,
  BROLL_DIM,
  BROLL_FLOAT_SHADOW,
  BROLL_GRID,
  BROLL_INK,
  BROLL_INK_SOFT,
  BROLL_LEAK,
  BROLL_PAGE,
  BROLL_RING,
  BROLL_SOFT_SHADOW,
  BROLL_VEIL,
} from "../../edit/video-colors";
import { ownsWords, plainWord, type BrollLayout, type BrollMedia, type BrollPlacement } from "../plan";

// The user's b-roll over the video, under the captions: each photo / clip at its moment, with one of
// twelve layouts taken from real edits (docs/features/broll-catalogue.md). The text layouts write
// the spoken words themselves on a light page (the captions step aside, see CaptionVeil). Same code
// in the preview and the export.

// what the layer needs of each media: its file and its shape
export type BrollSource = Pick<BrollMedia, "kind" | "width" | "height"> & { src: string };

// a word of the transcript (source ms)
export type BrollWord = { text: string; start: number; end: number };

export type BrollProps = {
  placements: readonly BrollPlacement[];
  sources: Readonly<Record<string, BrollSource>>;
};

const IN_MS = 360;
const OUT_MS = 260;
const WORD_IN_MS = 180;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);

const SERIF_ITALIC = { font: "instrument", weight: 400, italic: true } as const;
const SANS = { font: "inter-tight", weight: 600, italic: false } as const;
const SANS_HEAVY = { font: "inter-tight", weight: 800, italic: false } as const;
const DISPLAY = { font: "playfair", weight: 900, italic: false } as const;

// the words a text layout writes: the ones before the key word (small), the key word, the ones after
type Spoken = { before: LocalWord[]; key: LocalWord | null; after: LocalWord[] };
type LocalWord = { text: string; at: number };

function Media({ source, style }: { source: BrollSource; style: CSSProperties }) {
  return source.kind === "video" ? (
    <OffthreadVideo src={source.src} muted style={style} />
  ) : (
    <Img src={source.src} style={style} />
  );
}

const cover: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

// a box of the media's shape, kept between two ratios, as large as fits
function fitBox(source: BrollSource, maxW: number, maxH: number, minRatio = 0.62, maxRatio = 1.9) {
  const ratio = Math.min(maxRatio, Math.max(minRatio, source.width / source.height));
  return ratio > maxW / maxH ? { w: maxW, h: maxW / ratio } : { w: maxH * ratio, h: maxH };
}

// one word that appears when it is said: rises, sharpens, fades in
function Word({
  word,
  ms,
  style,
}: {
  word: LocalWord;
  ms: number;
  style: CSSProperties;
}) {
  const p = interpolate(ms, [word.at, word.at + WORD_IN_MS], [0, 1], { ...clamp, easing: easeOut });
  return (
    <span
      style={{
        display: "inline-block",
        opacity: p,
        transform: `translateY(${(1 - p) * 0.35}em)`,
        filter: p < 1 ? `blur(${(1 - p) * 0.12}em)` : undefined,
        whiteSpace: "pre",
        ...style,
      }}
    >
      {word.text}
    </span>
  );
}

function Line({
  words,
  ms,
  style,
}: {
  words: readonly LocalWord[];
  ms: number;
  style: CSSProperties;
}) {
  if (words.length === 0) return null;
  return (
    <div style={{ textAlign: "center", lineHeight: 1.15, ...style }}>
      {words.map((word, index) => (
        <Word
          key={`${word.at}-${index}`}
          word={{ ...word, text: index < words.length - 1 ? `${word.text} ` : word.text }}
          ms={ms}
          style={{}}
        />
      ))}
    </div>
  );
}

// the key word, as large as the width allows
function keySize(text: string, width: number, perLetter: number, max: number): number {
  return Math.min(width * max, (width * 0.86) / Math.max(1, text.length * perLetter));
}

function Shot({
  source,
  layout,
  index,
  totalMs,
  spoken,
}: {
  source: BrollSource;
  layout: BrollLayout;
  index: number;
  totalMs: number;
  spoken: Spoken;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const enter = interpolate(ms, [0, IN_MS], [0, 1], { ...clamp, easing: easeOut });
  const leave = interpolate(ms, [totalMs - OUT_MS, totalMs], [1, 0], { ...clamp, easing: easeInOut });
  const life = Math.min(1, Math.max(0, ms / Math.max(1, totalMs)));
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 170, mass: 0.8 } });
  const tall = height > width;
  const side = index % 2 === 0 ? 1 : -1;
  const unit = Math.min(width, height);

  if (layout === "full") {
    // hard cut in and out, a short punch then a slow push-in
    const punch = interpolate(ms, [0, 220], [1.05, 1], { ...clamp, easing: easeOut });
    return (
      <AbsoluteFill style={{ backgroundColor: BROLL_BACKDROP }}>
        <AbsoluteFill style={{ transform: `scale(${punch * (1 + life * 0.07)})` }}>
          <Media source={source} style={cover} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (layout === "card") {
    // a photo card over the speaker: it pops in slightly turned, settles, drifts, then lifts away
    const inner = fitBox(source, width * (tall ? 0.74 : 0.4), height * (tall ? 0.42 : 0.62), 0.5, 3);
    const pad = Math.max(6, inner.w * 0.035);
    const turn = side * interpolate(enter, [0, 1], [7, 2.2]) + side * life * 0.8;
    const scale = interpolate(enter, [0, 1], [0.72, 1]) * (1 + life * 0.025);
    const rise =
      interpolate(enter, [0, 1], [height * 0.06, 0]) -
      interpolate(leave, [0, 1], [height * 0.03, 0]);
    return (
      <AbsoluteFill style={{ opacity: Math.min(enter * 1.4, leave) }}>
        <AbsoluteFill style={{ backgroundColor: BROLL_DIM }} />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: tall ? "36%" : "44%",
            width: inner.w + pad * 2,
            padding: pad,
            paddingBottom: pad * 2.6,
            backgroundColor: BROLL_CARD_PAPER,
            boxShadow: BROLL_CARD_SHADOW,
            fontSize: inner.w / 20,
            transform: `translate(-50%, -50%) translateY(${rise}px) rotate(${turn}deg) scale(${scale})`,
            filter: enter < 1 ? `blur(${(1 - enter) * 10}px)` : undefined,
          }}
        >
          <div style={{ width: inner.w, height: inner.h, overflow: "hidden" }}>
            <Media source={source} style={cover} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "split") {
    // the media slides down over the top half; its lower edge melts into the speaker
    const shift = interpolate(enter, [0, 1], [-height * 0.5, 0]) + interpolate(leave, [0, 1], [-height * 0.5, 0]);
    const fade = "linear-gradient(to bottom, black 0%, black 84%, transparent 100%)";
    return (
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: "52%",
            overflow: "hidden",
            transform: `translateY(${shift}px)`,
            maskImage: fade,
            WebkitMaskImage: fade,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: `scale(${1.03 + life * 0.05})` }}>
            <Media source={source} style={cover} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "band") {
    // a band across the top that melts into the video; the speaker stays fully seen below
    const fade = "linear-gradient(to bottom, black 0%, black 58%, transparent 100%)";
    const show = Math.min(enter, leave);
    return (
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: tall ? "36%" : "48%",
            overflow: "hidden",
            opacity: show,
            filter: show < 1 ? `blur(${(1 - show) * 14}px)` : undefined,
            maskImage: fade,
            WebkitMaskImage: fade,
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              transform: `translateY(${(1 - enter) * -height * 0.04}px) scale(${1.12 - enter * 0.08 + life * 0.04})`,
            }}
          >
            <Media source={source} style={cover} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "side") {
    // a rounded card next to the face, springing in from the side, then leaving the same way
    const box = fitBox(source, width * (tall ? 0.42 : 0.3), height * (tall ? 0.3 : 0.56), 0.56, 1.2);
    const out = interpolate(leave, [0, 1], [1, 0]);
    const x = (1 - pop) * side * width * 0.6 + out * side * width * 0.6;
    const turn = side * (3 + (1 - pop) * 8 - life * 1.2);
    return (
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            top: tall ? height * 0.17 : height * 0.18,
            [side > 0 ? "right" : "left"]: width * 0.05,
            width: box.w,
            height: box.h,
            borderRadius: unit * 0.04,
            overflow: "hidden",
            boxShadow: BROLL_FLOAT_SHADOW,
            fontSize: unit / 30,
            transform: `translateX(${x}px) rotate(${turn}deg) scale(${1 + life * 0.03})`,
          }}
        >
          <Media source={source} style={cover} />
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "corner") {
    // a round inset in a top corner, ringed, that pops and shrinks away
    const size = unit * (tall ? 0.34 : 0.26);
    const scale = pop * interpolate(leave, [0, 1], [0, 1], { ...clamp, easing: easeOut });
    const ring = Math.max(3, unit * 0.008);
    return (
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            top: height * (tall ? 0.09 : 0.08),
            [side > 0 ? "right" : "left"]: width * 0.06,
            width: size,
            height: size,
            borderRadius: "50%",
            overflow: "hidden",
            border: `${ring}px solid ${BROLL_RING}`,
            boxShadow: BROLL_FLOAT_SHADOW,
            fontSize: unit / 30,
            transform: `scale(${scale})`,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: `scale(${1.05 + life * 0.08})` }}>
            <Media source={source} style={cover} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "window") {
    // the speaker darkens and blurs; a rounded window unfolds from a thin line, then folds back
    const box = fitBox(source, width * 0.88, height * (tall ? 0.46 : 0.76), 0.75, 1.9);
    const open = Math.min(
      interpolate(ms, [0, IN_MS * 1.2], [0, 1], { ...clamp, easing: easeInOut }),
      interpolate(leave, [0, 1], [0, 1]),
    );
    const radius = unit * 0.045;
    const veil = Math.min(enter, leave);
    return (
      <AbsoluteFill>
        <AbsoluteFill
          style={{
            backgroundColor: BROLL_VEIL,
            opacity: veil,
            backdropFilter: `blur(${veil * 18}px)`,
            WebkitBackdropFilter: `blur(${veil * 18}px)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: tall ? "40%" : "50%",
            width: box.w,
            height: box.h,
            transform: "translate(-50%, -50%)",
            borderRadius: radius,
            overflow: "hidden",
            boxShadow: BROLL_FLOAT_SHADOW,
            fontSize: unit / 30,
            clipPath: `inset(${(1 - open) * 49}% 0 round ${radius}px)`,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: `scale(${1.1 - open * 0.08 + life * 0.04})` }}>
            <Media source={source} style={cover} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "leak") {
    // a warm light leak washes over the speaker, the media is revealed behind it, and the leak comes
    // back to take it away
    const flashIn = interpolate(ms, [0, 140, 420], [0, 1, 0], clamp);
    const flashOut = interpolate(ms, [totalMs - 320, totalMs - 80, totalMs], [0, 1, 0.6], clamp);
    const shown = ms >= 140 && ms < totalMs - 80;
    return (
      <AbsoluteFill>
        {shown ? (
          <AbsoluteFill style={{ backgroundColor: BROLL_BACKDROP }}>
            <AbsoluteFill style={{ transform: `scale(${1.08 - life * 0.06})` }}>
              <Media source={source} style={cover} />
            </AbsoluteFill>
          </AbsoluteFill>
        ) : null}
        <AbsoluteFill
          style={{
            background: BROLL_LEAK,
            mixBlendMode: "screen",
            opacity: Math.max(flashIn, flashOut),
            transform: `scale(${1.2 + life * 0.3}) rotate(${life * 8}deg)`,
          }}
        />
      </AbsoluteFill>
    );
  }

  // --- the text layouts: a light page, the media, and the spoken words written on it ---
  const pageIn = interpolate(ms, [0, 240], [0, 1], { ...clamp, easing: easeOut });
  const pageOpacity = Math.min(pageIn, leave);
  const keyText = spoken.key?.text ?? "";
  const small = unit * 0.05;

  if (layout === "circle") {
    // an iris opens on the page; small words above, the key word below in serif italic
    const d = unit * (tall ? 0.66 : 0.5);
    const iris = interpolate(ms, [60, 560], [0, 1], { ...clamp, easing: easeInOut });
    return (
      <AbsoluteFill style={{ backgroundColor: BROLL_PAGE, opacity: pageOpacity }}>
        <AbsoluteFill style={{ backgroundImage: BROLL_GRID, opacity: 0.6 }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: height * 0.5 - d / 2 - small * 3.2, color: BROLL_INK_SOFT, fontFamily: fontFamily(SANS), fontSize: small, padding: `0 ${width * 0.08}px` }}>
          <Line words={spoken.before} ms={ms} style={{}} />
        </div>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: d,
            height: d,
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            overflow: "hidden",
            boxShadow: BROLL_SOFT_SHADOW,
            fontSize: unit / 30,
            clipPath: `circle(${iris * 50}% at 50% 50%)`,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: `scale(${1.2 - iris * 0.15 + life * 0.05})` }}>
            <Media source={source} style={cover} />
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: height * 0.5 + d / 2 + small * 0.6, color: BROLL_INK, textAlign: "center" }}>
          {spoken.key ? (
            <Word
              word={spoken.key}
              ms={ms}
              style={{ fontFamily: fontFamily(SERIF_ITALIC), fontSize: keySize(keyText, width, 0.48, 0.17), lineHeight: 1 }}
            />
          ) : null}
          <Line words={spoken.after} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small, color: BROLL_INK_SOFT, padding: `0 ${width * 0.08}px` }} />
        </div>
      </AbsoluteFill>
    );
  }

  if (layout === "editorial") {
    // a magazine page: kicker, the key word as a serif headline, the photo, the rest as a caption
    const box = fitBox(source, width * 0.88, height * (tall ? 0.5 : 0.56), 0.8, 1.9);
    const slide = interpolate(pageIn, [0, 1], [height * 0.05, 0]);
    return (
      <AbsoluteFill style={{ backgroundColor: BROLL_PAGE, opacity: pageOpacity }}>
        <AbsoluteFill style={{ transform: `translateY(${slide}px)`, alignItems: "center", justifyContent: "center", padding: `0 ${width * 0.08}px`, gap: small * 0.6 }}>
          <Line words={spoken.before} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small * 0.95, color: BROLL_INK_SOFT, letterSpacing: "0.01em" }} />
          {spoken.key ? (
            <div style={{ color: BROLL_INK, lineHeight: 0.95, textAlign: "center" }}>
              <Word word={spoken.key} ms={ms} style={{ fontFamily: fontFamily(SERIF_ITALIC), fontSize: keySize(keyText, width, 0.44, 0.26) }} />
            </div>
          ) : null}
          <div
            style={{
              width: box.w,
              height: box.h,
              borderRadius: unit * 0.018,
              overflow: "hidden",
              boxShadow: BROLL_SOFT_SHADOW,
              fontSize: unit / 30,
              opacity: interpolate(ms, [120, 420], [0, 1], clamp),
              transform: `scale(${interpolate(ms, [120, 520], [0.94, 1], { ...clamp, easing: easeOut }) + life * 0.02})`,
            }}
          >
            <Media source={source} style={cover} />
          </div>
          <Line words={spoken.after} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small * 0.85, color: BROLL_INK_SOFT }} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (layout === "object") {
    // squared paper; the photo dropped in the middle; small words above, the key word big below
    const box = fitBox(source, width * 0.72, height * (tall ? 0.36 : 0.5), 0.7, 1.6);
    const turn = side * interpolate(pop, [0, 1], [-6, -1.5]);
    return (
      <AbsoluteFill style={{ backgroundColor: BROLL_PAGE, opacity: pageOpacity }}>
        <AbsoluteFill style={{ backgroundImage: BROLL_GRID }} />
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: `0 ${width * 0.08}px`, gap: small * 0.8 }}>
          <Line words={spoken.before} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small, color: BROLL_INK_SOFT }} />
          <div
            style={{
              width: box.w,
              height: box.h,
              borderRadius: unit * 0.02,
              overflow: "hidden",
              boxShadow: BROLL_FLOAT_SHADOW,
              fontSize: unit / 30,
              transform: `scale(${0.6 + pop * 0.4 + life * 0.03}) rotate(${turn}deg)`,
            }}
          >
            <Media source={source} style={cover} />
          </div>
          {spoken.key ? (
            <div style={{ color: BROLL_INK, lineHeight: 1, textAlign: "center" }}>
              <Word word={spoken.key} ms={ms} style={{ fontFamily: fontFamily(SANS_HEAVY), fontSize: keySize(keyText, width, 0.62, 0.15), letterSpacing: "-0.03em" }} />
            </div>
          ) : null}
          <Line words={spoken.after} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small * 0.9, color: BROLL_INK_SOFT }} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // "mono": a black and white photo rising from the bottom and melting into white; words above
  const fade = "linear-gradient(to top, black 0%, black 55%, transparent 100%)";
  const rise = interpolate(pageIn, [0, 1], [height * 0.08, 0]);
  return (
    <AbsoluteFill style={{ backgroundColor: BROLL_PAGE, opacity: pageOpacity }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          width: "100%",
          height: tall ? "60%" : "70%",
          overflow: "hidden",
          maskImage: fade,
          WebkitMaskImage: fade,
          transform: `translateY(${rise}px)`,
          filter: "grayscale(1) contrast(1.12)",
        }}
      >
        <div style={{ width: "100%", height: "100%", transform: `scale(${1.04 + life * 0.06})` }}>
          <Media source={source} style={cover} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: height * (tall ? 0.16 : 0.1), padding: `0 ${width * 0.08}px`, textAlign: "center" }}>
        <Line words={spoken.before} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small, color: BROLL_INK_SOFT }} />
        {spoken.key ? (
          <div style={{ color: BROLL_INK, lineHeight: 1.02 }}>
            <Word word={{ ...spoken.key, text: spoken.key.text.toUpperCase() }} ms={ms} style={{ fontFamily: fontFamily(DISPLAY), fontSize: keySize(keyText, width, 0.7, 0.15) }} />
          </div>
        ) : null}
        <Line words={spoken.after} ms={ms} style={{ fontFamily: fontFamily(SANS), fontSize: small * 0.9, color: BROLL_INK_SOFT }} />
      </div>
    </AbsoluteFill>
  );
}

// The words said during a placement, around its key word, in ms from the shot's start.
export function spokenWords(
  placement: Pick<BrollPlacement, "start" | "end" | "key">,
  words: readonly BrollWord[],
  out: (sourceMs: number) => number,
): Spoken {
  const inside = words.filter((word) => word.start >= placement.start - 60 && word.start < placement.end - 150);
  if (inside.length === 0) return { before: [], key: null, after: [] };
  const startOut = out(placement.start);
  const local = (word: BrollWord): LocalWord => ({
    text: word.text.replace(/[,;:]$/, ""),
    at: Math.max(0, out(word.start) - startOut),
  });
  let keyAt =
    placement.key !== undefined ? inside.findIndex((word) => word.start === placement.key) : -1;
  // no key word given, or a small one ("et", "les"): the longest word of the window
  if (keyAt < 0 || plainWord(inside[keyAt]?.text ?? "").length < 4) {
    keyAt = inside.reduce(
      (best, word, at) =>
        plainWord(word.text).length > plainWord(inside[best]?.text ?? "").length ? at : best,
      0,
    );
  }
  const key = inside[keyAt];
  return {
    before: inside.slice(Math.max(0, keyAt - 6), keyAt).map(local),
    key: key ? { ...local(key), text: key.text.replace(/[.,;:!?…]+$/, "") } : null,
    after: inside.slice(keyAt + 1, keyAt + 9).map(local),
  };
}

// segments: parts of the source kept by the auto-edit (placements are in source time)
// words: the transcript, written by the text layouts (none = they show the media only)
export function BrollLayer({
  placements,
  sources,
  segments,
  words = [],
}: BrollProps & { segments?: KeptSegment[]; words?: readonly BrollWord[] }) {
  const { fps } = useVideoConfig();
  const out = (ms: number) => (segments ? toOutput(segments, ms) : ms);
  return (
    <>
      {placements.map((placement, index) => {
        const source = sources[placement.media];
        if (!source) return null;
        const startMs = out(placement.start);
        const endMs = out(placement.end);
        const from = Math.round((startMs / 1000) * fps);
        const frames = Math.round(((endMs - startMs) / 1000) * fps);
        if (frames < 2) return null;
        const spoken = ownsWords(placement.layout)
          ? spokenWords(placement, words, out)
          : { before: [], key: null, after: [] };
        return (
          <Sequence
            key={`${placement.media}-${placement.start}`}
            from={from}
            durationInFrames={frames}
            layout="none"
          >
            <Shot
              source={source}
              layout={placement.layout}
              index={index}
              totalMs={(frames / fps) * 1000}
              spoken={spoken}
            />
          </Sequence>
        );
      })}
    </>
  );
}

// How much the captions show at an output moment: hidden while a text layout writes the words
// itself (with a short fade at both ends, like the page).
export function captionVeil(
  placements: readonly BrollPlacement[],
  outMs: number,
  out: (sourceMs: number) => number,
  // other parts of the video drawn over the whole picture (motion design pages), source ms
  spans: readonly { start: number; end: number }[] = [],
): number {
  let shown = 1;
  const covered = [...placements.filter((one) => ownsWords(one.layout)), ...spans];
  for (const one of covered) {
    const start = out(one.start);
    const end = out(one.end);
    if (outMs < start - 40 || outMs > end + 40) continue;
    const inside = Math.min((outMs - start) / 120, (end - outMs) / 120);
    shown = Math.min(shown, Math.max(0, Math.min(1, 1 - inside)));
  }
  return shown;
}

export function CaptionVeil({
  placements,
  segments,
  spans,
  children,
}: {
  placements: readonly BrollPlacement[];
  segments?: KeptSegment[];
  spans?: readonly { start: number; end: number }[];
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const out = (ms: number) => (segments ? toOutput(segments, ms) : ms);
  const shown = captionVeil(placements, (frame / fps) * 1000, out, spans);
  // always the same wrapper, so the captions are never remounted (dragging keeps working)
  return <AbsoluteFill style={{ opacity: shown }}>{children}</AbsoluteFill>;
}
