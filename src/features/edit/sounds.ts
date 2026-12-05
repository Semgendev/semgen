import { getRemotionEnvironment, staticFile } from "remotion";

import { withBasePath } from "@/lib/base-path";

import type { SoundId } from "./motion-plan";

// The sound effects (public/sfx, made by scripts/make-sfx.mjs). In a render (Lambda, Studio) the
// file comes from the Remotion bundle; in the app's player it is served by Next.js, under the app's
// folder (/semgen online), like the caption fonts.
export function previewSoundUrl(id: SoundId): string {
  const env = getRemotionEnvironment();
  return env.isRendering || env.isStudio
    ? staticFile(`sfx/${id}.wav`)
    : withBasePath(`/sfx/${id}.wav`);
}
