import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { toOutput, type KeptSegment } from "../../edit/timeline";
import {
  BROLL_BACKDROP,
  BROLL_CARD_PAPER,
  BROLL_CARD_SHADOW,
  BROLL_DIM,
  BROLL_SPLIT_LINE,
} from "../../edit/video-colors";
import type { BrollLayout, BrollMedia, BrollPlacement } from "../plan";

// The user's b-roll over the video, under the captions: each photo / clip at its moment, with the
// layout and the motion of a professional edit. Same code in the preview and the export.

// what the layer needs of each media: its file and its shape
export type BrollSource = Pick<BrollMedia, "kind" | "width" | "height"> & { src: string };

export type BrollProps = {
  placements: readonly BrollPlacement[];
  sources: Readonly<Record<string, BrollSource>>;
};

const IN_MS = 320;
const OUT_MS = 240;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);

function Media({ source, style }: { source: BrollSource; style: CSSProperties }) {
  return source.kind === "video" ? (
    <OffthreadVideo src={source.src} muted style={style} />
  ) : (
    <Img src={source.src} style={style} />
  );
}

function Shot({
  source,
  layout,
  index,
  totalMs,
}: {
  source: BrollSource;
  layout: BrollLayout;
  index: number;
  totalMs: number;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const enter = interpolate(ms, [0, IN_MS], [0, 1], { ...clamp, easing: easeOut });
  const leave = interpolate(ms, [totalMs - OUT_MS, totalMs], [1, 0], clamp);
  const life = Math.min(1, Math.max(0, ms / Math.max(1, totalMs)));
  const tall = height > width;
  const cover: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

  if (layout === "card" || (layout === "split" && !tall)) {
    // a photo card over the speaker: it pops in slightly turned, settles, drifts, then lifts away
    const ratio = source.width / source.height;
    const maxW = width * (tall ? 0.74 : 0.4);
    const maxH = height * (tall ? 0.42 : 0.62);
    const inner = ratio > maxW / maxH ? { w: maxW, h: maxW / ratio } : { w: maxH * ratio, h: maxH };
    const pad = Math.max(6, inner.w * 0.035);
    const side = index % 2 === 0 ? -1 : 1;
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
    // the media in the top half, the speaker stays below; a thin line slides in between
    const drop = interpolate(enter, [0, 1], [-height * 0.5, 0]);
    const lift = interpolate(leave, [0, 1], [-height * 0.5, 0]);
    const line = interpolate(ms, [IN_MS * 0.6, IN_MS * 1.6], [0, 1], { ...clamp, easing: easeOut });
    return (
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: "50%",
            overflow: "hidden",
            backgroundColor: BROLL_BACKDROP,
            transform: `translateY(${leave < 1 ? lift : drop}px)`,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: `scale(${1.03 + life * 0.05})` }}>
            <Media source={source} style={cover} />
          </div>
          <div
            style={{
              position: "absolute",
              left: 0,
              bottom: 0,
              height: Math.max(2, height * 0.0025),
              width: `${line * 100}%`,
              backgroundColor: BROLL_SPLIT_LINE,
            }}
          />
        </div>
      </AbsoluteFill>
    );
  }

  // full screen, two entrances in turn: a zoom out of a blur, or a wipe from the bottom; then a slow
  // push-in (Ken Burns) and a soft fade back to the speaker
  const wipe = index % 2 === 1;
  const zoom = (wipe ? 1.06 : interpolate(enter, [0, 1], [1.18, 1.06])) + life * 0.06;
  return (
    <AbsoluteFill
      style={{
        opacity: wipe ? leave : Math.min(enter * 1.6, leave),
        clipPath: wipe ? `inset(${(1 - enter) * 100}% 0 0 0)` : undefined,
        backgroundColor: BROLL_BACKDROP,
      }}
    >
      <AbsoluteFill
        style={{
          transform: `scale(${zoom})`,
          filter: !wipe && enter < 1 ? `blur(${(1 - enter) * 16}px)` : undefined,
        }}
      >
        <Media source={source} style={cover} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// segments: parts of the source kept by the auto-edit (placements are in source time)
export function BrollLayer({
  placements,
  sources,
  segments,
}: BrollProps & { segments?: KeptSegment[] }) {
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
            />
          </Sequence>
        );
      })}
    </>
  );
}
