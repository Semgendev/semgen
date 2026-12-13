import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { cropAround, trackAt, type FaceTrack } from "../../reframe/track";
import type { EditedTimeline } from "../edited";
import { transitionAt, zoomAt, type TransitionLook } from "../motion-plan";
import { sfxFile } from "../sounds";
import { FLASH_LIGHT, GLITCH_LINES } from "../video-colors";

// The video layers of the preview and of the export: the source video, cut and played segment after
// segment, with the zoom, the transitions and the sounds of the auto-edit on top. Without an edit it
// is the plain video in one piece (switching format never reloads it).

// the zoom grows from a little above the centre, where faces usually are
const ZOOM_ORIGIN = "50% 40%";
// how long before its turn a segment's video is loaded (the cut then plays without a wait)
const PREMOUNT_S = 1.2;
const NO_LOOK: TransitionLook = { scale: 1, blurPx: 0, shiftX: 0, flash: 0, glitch: 0 };

export type EditedVideoProps = {
  src: string;
  edit: EditedTimeline | null;
  // the video is shown whole on a blurred, enlarged copy of itself (another format)
  blur: boolean;
  // the preview waits for the video when it buffers (ignored at export)
  pauseWhenBuffering?: boolean;
  // the URL of a sound effect file (public/sfx)
  soundUrl: (file: string) => string;
  // auto-reframe: the frame (of another shape) is cut around the person, following them
  reframe?: Reframe | null;
};

// A phone browser may refuse to play a video with its sound (autoplay rules: the video that takes
// over at a cut was not started by a touch). Remotion would then mute it for the rest of the session:
// the person talks, nothing is heard (Ashanti, 2026-12-13). Instead it is played on without sound
// and the preview offers to bring the sound back with one touch (caption-player.tsx).
export const SOUND_BLOCKED_EVENT = "semgen:sound-blocked";

function playWithoutSound() {
  for (const video of document.querySelectorAll<HTMLVideoElement>("video[data-voice]")) {
    if (!video.paused || video.muted) continue;
    video.muted = true;
    void video.play().catch(() => {});
  }
  window.dispatchEvent(new Event(SOUND_BLOCKED_EVENT));
}

export type Reframe = { track: FaceTrack; source: { width: number; height: number } };

function VideoLayers({
  src,
  blur,
  trimBefore,
  volume,
  pauseWhenBuffering,
  frontStyle,
  reframe,
}: {
  src: string;
  blur: boolean;
  trimBefore?: number;
  volume?: (frame: number) => number;
  pauseWhenBuffering?: boolean;
  frontStyle: CSSProperties;
  reframe?: Reframe | null;
}) {
  // inside a segment the frame counts from the segment's start: the source moment adds its trim
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  // Preview: Remotion adds "#t=<start>,<end>" to the address of each segment's video. The 2 reused
  // <video> elements would then get a new address at every cut, and the browser loads the whole
  // file again (blank picture, then the player jumps back: a word heard several times). An address
  // that already has a "#" is left as it is, so it never changes. The export renders frames: untouched.
  const shownSrc = pauseWhenBuffering && !src.includes("#") ? `${src}#t=0` : src;
  const crop =
    reframe && !blur
      ? cropAround(
          trackAt(reframe.track, (((trimBefore ?? 0) + frame) / fps) * 1000),
          reframe.source,
          { width, height },
        )
      : null;
  return (
    <>
      {blur ? (
        <AbsoluteFill>
          <OffthreadVideo
            src={shownSrc}
            muted
            trimBefore={trimBefore}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(40px) brightness(0.7)",
              transform: "scale(1.15)",
            }}
          />
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill
        // the zoom of the auto-edit grows from the face followed
        style={
          crop && frontStyle.transform
            ? { ...frontStyle, transformOrigin: `${crop.originX}% ${crop.originY}%` }
            : frontStyle
        }
      >
        <OffthreadVideo
          src={shownSrc}
          trimBefore={trimBefore}
          volume={volume}
          pauseWhenBuffering={pauseWhenBuffering}
          data-voice="true"
          onAutoPlayError={pauseWhenBuffering ? playWithoutSound : undefined}
          style={{
            width: "100%",
            height: "100%",
            objectFit: blur ? "contain" : "cover",
            objectPosition: crop?.objectPosition,
          }}
        />
      </AbsoluteFill>
    </>
  );
}

export function EditedVideo({
  src,
  edit,
  blur,
  pauseWhenBuffering,
  soundUrl,
  reframe,
}: EditedVideoProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame / fps) * 1000;
  const motion = edit?.motion ?? null;
  const zoom = motion ? zoomAt(motion, t) : 1;
  const look = motion ? transitionAt(motion, t) : NO_LOOK;
  const scale = zoom * look.scale;
  const filters = [
    look.blurPx > 0.05 ? `blur(${look.blurPx.toFixed(2)}px)` : "",
    look.glitch > 0.01
      ? `contrast(${(1 + 0.6 * look.glitch).toFixed(3)}) saturate(${(1 + 1.8 * look.glitch).toFixed(3)}) hue-rotate(${Math.round(40 * look.glitch)}deg)`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const frontStyle: CSSProperties =
    scale !== 1 || look.shiftX !== 0 || filters
      ? {
          transform: `translateX(${look.shiftX.toFixed(3)}%) scale(${scale.toFixed(4)})`,
          transformOrigin: ZOOM_ORIGIN,
          filter: filters || undefined,
        }
      : {};

  const segments = edit?.segments;
  const cut = segments && !(segments.length === 1 && segments[0]!.srcStart === 0);
  let videos;
  if (!segments || !cut) {
    videos = (
      <VideoLayers
        src={src}
        blur={blur}
        pauseWhenBuffering={pauseWhenBuffering}
        frontStyle={frontStyle}
        reframe={reframe}
      />
    );
  } else {
    const spanOf = (index: number) => {
      const segment = segments[index]!;
      const from = Math.round((segment.outStart / 1000) * fps);
      const next = segments[index + 1];
      const end = next
        ? Math.round((next.outStart / 1000) * fps)
        : Math.round(((segment.outStart + segment.srcEnd - segment.srcStart) / 1000) * fps);
      return { from, length: Math.max(1, end - from) };
    };
    // The preview plays the cuts with 2 video elements only, used in turn: the one on screen and the
    // next segment's, already loaded and sought. A phone browser may refuse the sound of a newly made
    // element (Remotion then mutes it for good) and makes each new one load again: one per segment
    // gave silent stretches and captions frozen at every cut. The export renders frames, one each.
    let shown: number[];
    if (pauseWhenBuffering) {
      let current = segments.findIndex((_, index) => {
        const { from, length } = spanOf(index);
        return frame < from + length;
      });
      if (current < 0) current = segments.length - 1;
      // always slot 0 then slot 1 in the page: a <video> moved in the page is paused by the browser
      shown = [current, current + 1]
        .filter((index) => index < segments.length)
        .sort((a, b) => (a % 2) - (b % 2));
    } else {
      shown = segments.map((_, index) => index);
    }
    videos = shown.map((index) => {
      const segment = segments[index]!;
      const { from, length } = spanOf(index);
      // 2-frame fades at every cut: no click in the sound
      const volume = (f: number) => Math.max(0, Math.min(1, (f + 1) / 2, (length - f) / 2));
      return (
        <Sequence
          // preview: the same 2 slots (React keeps their <video>); export: one per segment
          key={pauseWhenBuffering ? `slot-${index % 2}` : `${segment.srcStart}-${segment.srcEnd}`}
          from={from}
          durationInFrames={length}
          // preview: the next segment stays mounted (hidden, sought to its start) until its turn
          premountFor={pauseWhenBuffering ? Math.max(1, from) : Math.round(PREMOUNT_S * fps)}
        >
          <VideoLayers
            src={src}
            blur={blur}
            trimBefore={Math.round((segment.srcStart / 1000) * fps)}
            volume={volume}
            pauseWhenBuffering={pauseWhenBuffering}
            frontStyle={frontStyle}
            reframe={reframe}
          />
        </Sequence>
      );
    });
  }

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {videos}
      {look.flash > 0.01 ? (
        <AbsoluteFill style={{ backgroundColor: FLASH_LIGHT, opacity: look.flash }} />
      ) : null}
      {look.glitch > 0.01 ? (
        <AbsoluteFill style={{ backgroundImage: GLITCH_LINES, opacity: look.glitch }} />
      ) : null}
      {motion?.sounds.map((sound) => {
        const sfx = sfxFile(sound.sound, sound.variant);
        // started early by its lead, so that its peak lands on the moment
        const from = Math.round((Math.max(0, sound.at - sfx.leadMs) / 1000) * fps);
        return (
          <Sequence
            key={`${sound.sound}-${sound.at}`}
            from={from}
            durationInFrames={Math.max(1, Math.ceil((sfx.durationMs / 1000) * fps))}
            premountFor={Math.round(PREMOUNT_S * fps)}
          >
            <Audio src={soundUrl(sfx.file)} volume={sound.volume} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
