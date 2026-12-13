import type { CSSProperties } from "react";
import { interpolate, useCurrentFrame, useVideoConfig, Easing } from "remotion";

import { fontFamily } from "../../captions/fonts";
import { captionLines, type Beat, type TimedWord } from "../demo-script";

import { CAPTION_GHOST_SHADOW, CAPTION_INK, HIGHLIGHT_BOX, HIGHLIGHT_INK } from "./motion-colors";

// A1 "editorial duo" + A2 highlighted key word + A3 big key word, with the timings measured frame by
// frame in the study (docs/features/motion-catalogue-v3.md §A):
// - a new word arrives at ~35 % opacity, ~0.3 em lower, and settles in 5 frames (≈170 ms, ease-out);
// - the highlight box opens left to right in 4 frames, its serif italic text fades in over 2 frames;
// - the second line is pushed sideways (staggered lines).

const SANS = { font: "manrope", weight: 700, italic: false } as const;
const SERIF = { font: "instrument", weight: 400, italic: true } as const;
const settle = Easing.out(Easing.cubic);

function clean(word: string): string {
  return word.replace(/[?.,!…:]+$/, "");
}

function WordIn({ word, startFrame, style }: { word: string; startFrame: number; style: CSSProperties }) {
  const frame = useCurrentFrame();
  if (frame < startFrame) return <span style={{ ...style, opacity: 0 }}>{word}</span>;
  const p = interpolate(frame, [startFrame, startFrame + 5], [0, 1], { extrapolateRight: "clamp", easing: settle });
  return (
    <span
      style={{
        ...style,
        display: "inline-block",
        opacity: 0.35 + 0.65 * p,
        transform: `translateY(${(1 - p) * 0.32}em)`,
      }}
    >
      {word}
    </span>
  );
}

function HighlightLine({ words, startFrame, size }: { words: string[]; startFrame: number; size: number }) {
  const frame = useCurrentFrame();
  const box = interpolate(frame, [startFrame, startFrame + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: settle });
  const ink = interpolate(frame, [startFrame + 2, startFrame + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <span style={{ position: "relative", display: "inline-block", padding: `0 ${size * 0.16}px`, marginTop: size * 0.06 }}>
      <span
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: HIGHLIGHT_BOX,
          transformOrigin: "0% 50%",
          transform: `scaleX(${box})`,
          // a thin vertical stroke first, like the reference
          opacity: frame >= startFrame ? 1 : 0,
        }}
      />
      <span
        style={{
          position: "relative",
          fontFamily: fontFamily(SERIF),
          fontStyle: "italic",
          fontSize: size * 1.12,
          lineHeight: 1.05,
          color: HIGHLIGHT_INK,
          opacity: ink,
          letterSpacing: "-0.01em",
        }}
      >
        {words.join(" ")}
      </span>
    </span>
  );
}

export function EditorialCaption({ beat, words }: { beat: Beat; words: TimedWord[] }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (frame < beat.start * fps || frame >= beat.end * fps) return null;
  const size = width * 0.064;
  const lines = captionLines(beat.text, beat.highlight, 19);
  const keys = new Set((beat.keys ?? []).map(clean));
  const bigWord = beat.big ? clean(beat.big) : null;
  const align = beat.place === "left" ? "flex-start" : beat.place === "right" ? "flex-end" : "center";
  const side = width * 0.08;
  const highlightWords = beat.highlight ? beat.highlight.split(" ") : [];
  // index of the first word of each line in the phrase
  const firsts = lines.map((_, i) => lines.slice(0, i).reduce((sum, line) => sum + line.length, 0));

  return (
    <div
      style={{
        position: "absolute",
        left: side,
        right: side,
        top: height * 0.53,
        display: "flex",
        flexDirection: "column",
        alignItems: align,
        textShadow: CAPTION_GHOST_SHADOW,
      }}
    >
      {lines.map((line, lineIndex) => {
        const first = firsts[lineIndex] ?? 0;
        const isHighlight = highlightWords.length > 0 && line.map(clean).join(" ") === highlightWords.join(" ");
        const startFrame = Math.round((words[first]?.start ?? beat.start) * fps);
        if (isHighlight) {
          return <HighlightLine key={lineIndex} words={line} startFrame={startFrame} size={size} />;
        }
        // staggered lines: every second line is pushed toward the open side
        const push = lineIndex % 2 === 1 ? size * (beat.place === "right" ? -1.6 : 1.6) : 0;
        return (
          <div key={lineIndex} style={{ display: "flex", gap: size * 0.24, transform: `translateX(${push}px)`, flexWrap: "nowrap" }}>
            {line.map((word, i) => {
              const index = first + i;
              const at = Math.round((words[index]?.start ?? beat.start) * fps);
              const isKey = keys.has(clean(word));
              const isBig = bigWord !== null && clean(word) === bigWord;
              if (isBig) return null;
              return (
                <WordIn
                  key={i}
                  word={word}
                  startFrame={at}
                  style={{
                    fontFamily: isKey ? fontFamily(SERIF) : fontFamily(SANS),
                    fontStyle: isKey ? "italic" : "normal",
                    fontSize: isKey ? size * 1.18 : size,
                    lineHeight: 1.12,
                    letterSpacing: isKey ? "-0.01em" : "-0.035em",
                    color: CAPTION_INK,
                  }}
                />
              );
            })}
          </div>
        );
      })}
      {bigWord ? <BigWord word={beat.big ?? ""} words={words} size={size} /> : null}
    </div>
  );
}

// A3: the key word alone, 2.6× bigger in serif italic, with a small dot.
function BigWord({ word, words, size }: { word: string; words: TimedWord[]; size: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = words.find((w) => clean(w.text) === clean(word));
  if (!at) return null;
  const start = Math.round(at.start * fps);
  const p = interpolate(frame, [start, start + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: settle });
  const dot = interpolate(frame, [start + 4, start + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(3)) });
  return (
    <div style={{ position: "relative", marginTop: -size * 0.2, opacity: p, transform: `translateY(${(1 - p) * size * 0.35}px) scale(${0.94 + 0.06 * p})`, transformOrigin: "0% 50%" }}>
      <span style={{ fontFamily: fontFamily(SERIF), fontStyle: "italic", fontSize: size * 2.6, lineHeight: 1, color: CAPTION_INK, letterSpacing: "-0.02em" }}>
        {clean(word)}
      </span>
      <span
        style={{
          position: "absolute",
          right: -size * 0.32,
          top: size * 0.35,
          width: size * 0.22,
          height: size * 0.22,
          borderRadius: "50%",
          backgroundColor: CAPTION_INK,
          transform: `scale(${dot})`,
        }}
      />
    </div>
  );
}
