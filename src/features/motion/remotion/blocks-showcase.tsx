import { useMemo } from "react";
import { staticFile } from "remotion";

import { CaptionedVideo } from "../../captions/remotion/captioned-video";
import { paginate } from "../../captions/paginate";
import { CAPTION_PRESETS, DEFAULT_PRESET } from "../../captions/presets";
import { editedTimeline } from "../../edit/edited";
import type { MotionBlock } from "../blocks";
import { FR_WORDS } from "../fr-demo-words";

// Lab only (src/remotion-lab): the motion design blocks of the product (blocks.ts, motion-layer.tsx)
// on the French demo clip, through the SAME player as the preview and the export (CaptionedVideo +
// editedTimeline). Checks that the blocks of the v3 demo work with their own words and timings.

export const BLOCKS_SHOWCASE_ID = "MotionBlocksShowcase";
export const BLOCKS_SHOWCASE_DURATION_S = 46.4;

const ms = (s: number) => Math.round(s * 1000);
const b = (block: Omit<MotionBlock, "items" | "beats"> & Partial<MotionBlock>): MotionBlock => ({
  items: [],
  beats: [],
  ...block,
});

const BLOCKS: MotionBlock[] = [
  b({ kind: "flash", start: 0, end: 250 }),
  b({ kind: "stamp", start: ms(0.6), end: ms(2.1), title: "Reporté" }),
  b({ kind: "bubbles", start: ms(2.15), end: ms(4.6), items: ["patati…", "patata…"], beats: [ms(2.22), ms(2.82)] }),
  b({
    kind: "list",
    start: ms(4.95),
    end: ms(10.0),
    title: "Mes excuses :",
    items: ["Le Covid", "Le confinement", "La crise"],
    beats: [ms(5.24), ms(6.34), ms(7.42)],
  }),
  b({ kind: "flash", start: ms(11.85), end: ms(12.1) }),
  b({ kind: "glitch", start: ms(14.0), end: ms(14.15) }),
  b({ kind: "notification", start: ms(15.1), end: ms(17.4), title: "Rappel", items: ["N'oublie pas une chose."] }),
  b({ kind: "counter", start: ms(17.55), end: ms(23.35), title: "Dans la vie, on a à peu près", value: 30_000, items: ["jours"] }),
  b({ kind: "calendar", start: ms(23.8), end: ms(25.4) }),
  b({
    kind: "roulette",
    start: ms(35.95),
    end: ms(37.86),
    items: ["demain", "lundi", "après les vacances", "l'an prochain", "un jour…"],
    beats: [ms(36.02), ms(36.36), ms(36.7), ms(37.1), ms(37.46)],
  }),
  b({ kind: "stamp", start: ms(38.3), end: ms(39.6), title: "Reporté" }),
  b({ kind: "black-word", start: ms(42.84), end: ms(43.66), title: "fini." }),
  b({
    kind: "end-card",
    start: ms(43.66),
    end: ms(46.4),
    title: "J'aurais pas eu le temps de…",
    items: ["faire ceci", "faire cela"],
    beats: [ms(44.45), ms(45.1)],
  }),
];

export function BlocksShowcase() {
  const style = CAPTION_PRESETS[DEFAULT_PRESET];
  const pages = useMemo(
    () =>
      paginate(
        FR_WORDS.map((w) => ({ text: w.w, start: ms(w.s), end: ms(w.e), confidence: null, speaker: null })),
        style,
      ),
    [style],
  );
  const edit = useMemo(
    () =>
      editedTimeline({
        editPlan: { sound: { on: true, volume: 0.7 }, motion: { on: true, blocks: BLOCKS } },
        durationMs: ms(BLOCKS_SHOWCASE_DURATION_S),
        pages,
        style,
      }),
    [pages, style],
  );
  return (
    <CaptionedVideo
      videoSrc={staticFile("_dev/motion/fr-speaker.mp4")}
      pages={pages}
      style={style}
      edit={edit}
      soundUrl={(file) => staticFile(`sfx/${file}`)}
    />
  );
}
