"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { CaptionPlayer } from "@/features/captions/caption-player";
import { paginate } from "@/features/captions/paginate";
import { CAPTION_PRESETS, DEFAULT_PRESET } from "@/features/captions/presets";
import { editPlanSchema } from "@/features/edit/plan";
import { PlayerProvider } from "@/features/projects/player";

const DURATION_MS = 57_000;

// one word every 400 ms, and (with cuts) 400 ms cut every 2.5 s: like a 1-minute auto-edit
export function PlayerLab() {
  const params = useSearchParams();
  const src = params.get("src") ?? "/_dev/test.mp4";
  const withCuts = params.get("cuts") !== "0";
  const style = CAPTION_PRESETS[DEFAULT_PRESET];
  const pages = useMemo(() => {
    const words = Array.from({ length: DURATION_MS / 400 }, (_, index) => ({
      text: `mot${index}${index % 6 === 5 ? "." : ""}`,
      start: index * 400,
      end: index * 400 + 350,
      confidence: null,
      speaker: null,
    }));
    return paginate(words, style);
  }, [style]);
  const editPlan = useMemo(
    () =>
      editPlanSchema.parse({
        analyzed: true,
        zoom: "dynamic",
        transitions: "auto",
        cuts: withCuts
          ? Array.from({ length: 22 }, (_, index) => ({
              start: 2000 + index * 2500,
              end: 2400 + index * 2500,
              kind: "manual",
              confidence: 1,
              on: true,
            }))
          : [],
      }),
    [withCuts],
  );
  return (
    <PlayerProvider>
      <CaptionPlayer src={src} style={style} pages={pages} editPlan={editPlan} />
    </PlayerProvider>
  );
}
