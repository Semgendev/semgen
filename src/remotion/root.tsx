import { useMemo } from "react";
import { AbsoluteFill, Composition, type CalculateMetadataFunction } from "remotion";

import { CaptionLayer } from "../features/captions/remotion/captioned-video";
import {
  EXPORT_COMPOSITION_ID,
  EXPORT_FPS,
  exportCaptions,
  exportDurationS,
  exportPropsSchema,
  sameShape,
  type ExportProps,
} from "../features/captions/remotion/export-props";
import { Watermark } from "../features/captions/remotion/watermark";
import { EditedVideo } from "../features/edit/remotion/edited-video";
import { previewSoundUrl } from "../features/edit/sounds";
import { brollPlacementSchema } from "../features/broll/plan";
import { BrollLayer, CaptionVeil } from "../features/broll/remotion/broll-layer";
import { MotionLayer } from "../features/motion/remotion/motion-layer";
import { resolveSceneLuma } from "../features/captions/readable";
import { resolveFaceTrack } from "../features/reframe/track";

// The video rendered by the export: the project video with its captions, in the chosen format. When
// the format differs from the video's own shape, the video is either cut to fill the frame ("crop")
// or shown whole on a blurred, enlarged copy of itself ("blur"). The captions are laid out on the
// exported frame, like in the preview, unless the user asked for the video alone.
function ExportVideo(props: ExportProps) {
  const { style, pages, moves, edit } = useMemo(() => exportCaptions(props), [props]);
  const fills = sameShape(props, props.source);
  const blur = !fills && props.fit === "blur";
  const track = useMemo(
    () => (!fills && props.fit === "follow" ? resolveFaceTrack(props.faceTrack) : null),
    [fills, props.fit, props.faceTrack],
  );
  const scene = useMemo(() => resolveSceneLuma(props.sceneLuma), [props.sceneLuma]);
  const placements = useMemo(() => {
    const parsed = brollPlacementSchema.array().safeParse(props.broll?.placements);
    return parsed.success ? parsed.data : [];
  }, [props.broll?.placements]);
  // the words the text layouts of the b-roll write themselves (none when the video goes out alone)
  const spokenWords = useMemo(
    () => (props.captions === "none" ? [] : pages.flatMap((page) => page.words)),
    [props.captions, pages],
  );
  return (
    <AbsoluteFill>
      <EditedVideo
        src={props.videoSrc}
        edit={edit}
        blur={blur}
        soundUrl={previewSoundUrl}
        reframe={track && props.source ? { track, source: props.source } : null}
      />
      {props.broll && placements.length > 0 ? (
        <BrollLayer
          placements={placements}
          sources={props.broll.sources}
          segments={edit?.segments}
          words={spokenWords}
        />
      ) : null}
      {edit && edit.blocks.length > 0 ? <MotionLayer blocks={edit.blocks} segments={edit.segments} /> : null}
      {props.captions === "none" ? null : (
        <CaptionVeil placements={placements} segments={edit?.segments} spans={edit?.fullScreen}>
          <CaptionLayer
            pages={pages}
            style={style}
            moves={moves}
            segments={edit?.segments}
            face={track && props.source ? { track, source: props.source } : null}
            scene={scene}
          />
        </CaptionVeil>
      )}
      {props.watermark ? <Watermark width={props.width} height={props.height} /> : null}
    </AbsoluteFill>
  );
}

const calculateMetadata: CalculateMetadataFunction<ExportProps> = ({ props }) => {
  const checked = exportPropsSchema.parse(props);
  return {
    props: checked,
    fps: checked.fps,
    width: checked.width,
    height: checked.height,
    durationInFrames: Math.max(1, Math.ceil(exportDurationS(checked) * checked.fps)),
  };
};

export function RemotionRoot() {
  return (
    <Composition
      id={EXPORT_COMPOSITION_ID}
      component={ExportVideo}
      calculateMetadata={calculateMetadata}
      // replaced by calculateMetadata from the real video
      fps={EXPORT_FPS}
      width={1080}
      height={1920}
      durationInFrames={1}
      defaultProps={{
        videoSrc: "",
        words: [],
        captionStyle: null,
        width: 1080,
        height: 1920,
        durationS: 1,
      }}
    />
  );
}
