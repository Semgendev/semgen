import { AbsoluteFill } from "remotion";

import { fontFamily } from "../fonts";
import { WATERMARK_SHADOW, WATERMARK_TEXT_COLOR } from "../presets";

// The small SemGen logo of free exports (docs/DECISIONS.md D21), in the bottom-right corner, away
// from the captions. Sized on the short side of the frame, so it looks the same in every format
// and quality. Drawn on the video, not part of the app's interface: its colors live with the presets.

export function Watermark({ width, height }: { width: number; height: number }) {
  const short = Math.min(width, height);
  const margin = Math.round(short * 0.04);
  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "flex-end",
        padding: margin,
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          fontFamily: fontFamily({ font: "inter", weight: 800, italic: false }),
          fontWeight: 800,
          fontSize: Math.round(short * 0.03),
          letterSpacing: "-0.01em",
          lineHeight: 1,
          color: WATERMARK_TEXT_COLOR,
          textShadow: WATERMARK_SHADOW,
        }}
      >
        SemGen
      </span>
    </AbsoluteFill>
  );
}
