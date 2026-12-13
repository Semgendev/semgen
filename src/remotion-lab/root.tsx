import { Composition } from "remotion";

import { MOTION_DEMO_ID, MotionDemo } from "../features/motion/remotion/motion-demo";

export function LabRoot() {
  return <Composition id={MOTION_DEMO_ID} component={MotionDemo} fps={30} width={1080} height={1920} durationInFrames={Math.round(25.4 * 30)} />;
}
