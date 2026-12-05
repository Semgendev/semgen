import { getRemotionEnvironment, staticFile } from "remotion";

import { withBasePath } from "../../lib/base-path";

import type { SoundId } from "./motion-plan";
import { SFX_MANIFEST } from "./sfx-manifest";

export type SfxFile = { file: string; leadMs: number; durationMs: number };

// One recording of a sound (public/sfx, CC0 sounds fetched by scripts/fetch-sfx.mjs).
export function sfxFile(id: SoundId, variant: number): SfxFile {
  const files = SFX_MANIFEST[id];
  return files[((variant % files.length) + files.length) % files.length]!;
}

// In a render (Lambda, Studio) the file comes from the Remotion bundle; in the app's player it is
// served by Next.js, under the app's folder (/semgen online), like the caption fonts.
export function previewSoundUrl(file: string): string {
  const env = getRemotionEnvironment();
  return env.isRendering || env.isStudio ? staticFile(`sfx/${file}`) : withBasePath(`/sfx/${file}`);
}
