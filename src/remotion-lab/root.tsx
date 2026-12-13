import { Composition } from "remotion";

import { FR_DEMO_DURATION_S, FR_DEMO_ID, FrDemo } from "../features/motion/remotion/fr-demo";
import {
  FR_DEMO_V3_DURATION_S,
  FR_DEMO_V3_ID,
  FrDemoV3,
} from "../features/motion/remotion/fr-demo-v3";
import { MOTION_DEMO_ID, MotionDemo } from "../features/motion/remotion/motion-demo";

export function LabRoot() {
  return (
    <>
      <Composition
        id={FR_DEMO_V3_ID}
        component={FrDemoV3}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={Math.round(FR_DEMO_V3_DURATION_S * 30)}
      />
      <Composition
        id={FR_DEMO_ID}
        component={FrDemo}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={Math.round(FR_DEMO_DURATION_S * 30)}
      />
      <Composition
        id={MOTION_DEMO_ID}
        component={MotionDemo}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={Math.round(25.4 * 30)}
      />
    </>
  );
}
