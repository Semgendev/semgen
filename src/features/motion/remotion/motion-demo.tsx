import { useMemo } from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

import { beatWords, DEMO_BEATS, type Beat, type Framing, type TimedWord } from "../demo-script";

import { EditorialCaption } from "./editorial-captions";
import { BW_BACKDROP, FILM_FLASH_CORE, FILM_FLASH_EDGE, OBJECT_SHADOW } from "./motion-colors";
import { asset, CounterPage, MintPage, PinsPage, StepPage } from "./motion-pages";

// Motion design v3 demo: a stock talking-head clip (no burned-in text) edited with the techniques of
// docs/features/motion-catalogue-v3.md, sound effects placed with the measured rules (§D):
// impact in sync with a hard cut to a page, click in sync with a UI element, pop ~60 ms after an
// object is born, whoosh/riser starting ~100 ms before the cut.

export const MOTION_DEMO_ID = "MotionDemo";

type Cue = { at: number; file: string; volume: number };

const FRAMINGS: Record<Framing, { scale: number; x: number; y: number }> = {
  wide: { scale: 1, x: 0, y: 0 },
  tight: { scale: 1.24, x: 0, y: 0.06 },
  tightLeft: { scale: 1.3, x: 0.07, y: 0.07 },
  tightRight: { scale: 1.3, x: -0.07, y: 0.07 },
};

function wordStart(words: TimedWord[], text: string): number | null {
  const hit = words.find((w) => w.text === text);
  return hit ? hit.start : null;
}

// The speaker: jump-zoom at each phrase (C1) + slow push inside the phrase, black-and-white repeat
// that shrinks by steps (C3).
function Speaker({ beats, words }: { beats: Beat[]; words: TimedWord[][] }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const index = Math.max(0, beats.findIndex((b, i) => t >= b.start && t < (beats[i + 1]?.start ?? Infinity)));
  const beat = beats[index] ?? beats[0];
  if (!beat) return null;
  const framing = FRAMINGS[beat.framing];
  const push = 1 + 0.03 * interpolate(t, [beat.start, beat.end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  let frameScale = 1;
  let gray = 0;
  if (beat.scene?.kind === "repeat-bw") {
    const steps = beat.scene.shrinkAt.map((w) => wordStart(words[index] ?? [], w)).filter((s): s is number => s !== null);
    const passed = steps.filter((s) => t >= s).length;
    if (passed > 0) {
      gray = 1;
      frameScale = [1, 0.88, 0.76][passed] ?? 0.76;
    }
  }
  return (
    <AbsoluteFill style={{ backgroundColor: BW_BACKDROP }}>
      <AbsoluteFill style={{ transform: `scale(${frameScale})`, overflow: "hidden" }}>
        <OffthreadVideo
          src={staticFile("_dev/motion/speaker.mp4")}
          muted
          style={{
            width,
            height,
            objectFit: "cover",
            transformOrigin: "50% 30%",
            transform: `translate(${framing.x * width}px, ${framing.y * height}px) scale(${framing.scale * push})`,
            filter: gray ? "grayscale(1) contrast(1.12)" : undefined,
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// Film flash leaving the black-and-white repeat.
function FilmFlash({ at }: { at: number }) {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at - 3, at, at + 6], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (p <= 0) return null;
  return <AbsoluteFill style={{ background: `radial-gradient(circle at 70% 40%, ${FILM_FLASH_CORE} 0%, ${FILM_FLASH_EDGE} 75%)`, opacity: p, mixBlendMode: "screen" }} />;
}

// C5: a 3D object born next to the head on its word (scale 0 → 1.15 → 1), then drifting up.
function ObjectPop({ image, at, end }: { image: string; at: number; end: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (frame < at || frame >= end) return null;
  const pop = interpolate(frame, [at, at + 4, at + 7], [0, 1.15, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const rise = (frame - at) * 3.2;
  const fade = interpolate(frame, [end - 6, end], [1, 0], { extrapolateLeft: "clamp" });
  return (
    <Img
      src={asset(image)}
      style={{ position: "absolute", left: width * 0.6, top: height * 0.17 - rise, width: width * 0.26, transform: `scale(${pop}) rotate(${-8 + (frame - at) * 0.15}deg)`, filter: OBJECT_SHADOW, opacity: fade }}
    />
  );
}

export function MotionDemo() {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const beats = DEMO_BEATS;
  const words = useMemo(() => beats.map(beatWords), [beats]);
  const f = (s: number) => Math.round(s * fps);

  // sound cues from the measured rules
  const cues: Cue[] = [];
  const pageBeats = beats.filter((b) => b.scene && ["counter", "step", "pins", "mint"].includes(b.scene.kind));
  for (const b of pageBeats) {
    cues.push({ at: f(b.start) - 3, file: "sfx/swell-3.mp3", volume: 0.22 }); // riser ~100 ms before the cut
    cues.push({ at: f(b.start), file: "sfx/hit-1.mp3", volume: 0.35 }); // impact in sync with the cut
    cues.push({ at: f(b.end) - 3, file: "sfx/whoosh-1.mp3", volume: 0.3 }); // whoosh back to the speaker
  }
  for (const b of beats) {
    if (b.scene?.kind === "step") cues.push({ at: f(b.start) + 8, file: "sfx/tick-3.mp3", volume: 0.5 }); // pill is born
    if (b.scene?.kind === "pins") {
      cues.push({ at: f(b.start) + 2, file: "sfx/whoosh-2.mp3", volume: 0.3 });
      cues.push({ at: f(b.start) + 26, file: "sfx/pop-1.mp3", volume: 0.4 }); // plane appears
    }
    if (b.scene?.kind === "counter") {
      for (let k = 0; k < 6; k++) cues.push({ at: f(b.start) + 18 + k * 4, file: "sfx/tick-2.mp3", volume: 0.25 }); // counting
    }
    if (b.scene?.kind === "repeat-bw") {
      const ws = words[beats.indexOf(b)] ?? [];
      for (const w of b.scene.shrinkAt) {
        const s = wordStart(ws, w);
        if (s !== null) cues.push({ at: f(s), file: "sfx/hit-3.mp3", volume: 0.35 });
      }
      cues.push({ at: f(b.end) - 5, file: "sfx/swell-1.mp3", volume: 0.25 });
    }
    if (b.scene?.kind === "object") {
      const s = wordStart(words[beats.indexOf(b)] ?? [], b.scene.at);
      if (s !== null) cues.push({ at: f(s) + 2, file: "sfx/pop-2.mp3", volume: 0.45 });
    }
    if (b.highlight) {
      const first = b.highlight.split(" ")[0] ?? "";
      const hit = (words[beats.indexOf(b)] ?? []).find((w) => w.text.replace(/[?.,!…]+$/, "") === first);
      if (hit) cues.push({ at: f(hit.start), file: "sfx/tick-1.mp3", volume: 0.3 }); // the box opens
    }
  }

  const t = frame / fps;
  const active = beats.find((b) => t >= b.start && t < b.end);
  const onPage = active?.scene && ["counter", "step", "pins", "mint"].includes(active.scene.kind);

  return (
    <AbsoluteFill style={{ backgroundColor: BW_BACKDROP }}>
      <Speaker beats={beats} words={words} />
      {beats.map((b, i) =>
        b.scene?.kind === "object" ? (
          <ObjectPop key={`o${i}`} image={b.scene.image} at={f(wordStart(words[i] ?? [], b.scene.at) ?? b.start)} end={f(b.end)} />
        ) : null,
      )}
      {!onPage && active ? <EditorialCaption beat={active} words={words[beats.indexOf(active)] ?? []} /> : null}
      {beats.map((b, i) => {
        const scene = b.scene;
        if (!scene) return null;
        const from = f(b.start);
        const dur = f(b.end) - from;
        const ws = words[i] ?? [];
        if (scene.kind === "counter") {
          const label = wordStart(ws, scene.label.split(" ")[0] ?? "");
          return (
            <Sequence key={i} from={from} durationInFrames={dur}>
              <CounterLocal label={scene.label} value={scene.value} suffix={scene.suffix} labelStart={label !== null ? f(label) - from : 0} />
            </Sequence>
          );
        }
        if (scene.kind === "step") return <Sequence key={i} from={from} durationInFrames={dur}><StepLocal step={scene.step} text={scene.text} icon={scene.icon} /></Sequence>;
        if (scene.kind === "pins") return <Sequence key={i} from={from} durationInFrames={dur}><PinsLocal title={scene.title} from={scene.from} to={scene.to} /></Sequence>;
        if (scene.kind === "mint") {
          const second = wordStart(ws, scene.line2.split(" ")[0] ?? "");
          return (
            <Sequence key={i} from={from} durationInFrames={dur}>
              <MintLocal line1={scene.line1} line2={scene.line2} objects={scene.objects} line2Start={second !== null ? f(second) - from : 12} />
            </Sequence>
          );
        }
        if (scene.kind === "repeat-bw") return <FilmFlash key={i} at={f(b.end)} />;
        return null;
      })}
      {cues.map((cue, i) => (
        <Sequence key={`s${i}`} from={Math.max(0, cue.at)} durationInFrames={f(2.5)}>
          <Audio src={staticFile(cue.file)} volume={cue.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

// Sequence resets useCurrentFrame() to 0 at its start: these wrappers pass it on as `local`.
function CounterLocal(props: { label: string; value: number; suffix: string; labelStart: number }) {
  return <CounterPage local={useCurrentFrame()} {...props} />;
}
function StepLocal(props: { step: string; text: string; icon: string }) {
  return <StepPage local={useCurrentFrame()} {...props} />;
}
function PinsLocal(props: { title: string; from: string; to: string }) {
  return <PinsPage local={useCurrentFrame()} {...props} />;
}
function MintLocal(props: { line1: string; line2: string; objects: string[]; line2Start: number }) {
  return <MintPage local={useCurrentFrame()} {...props} />;
}
