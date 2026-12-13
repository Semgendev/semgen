"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { usePlayerControls } from "@/features/projects/player";

// Exactly what a cut removes, in seconds of the source video.
export function cutWindowS(cut: { start: number; end: number }): { from: number; to: number } {
  return { from: cut.start / 1000, to: Math.max(cut.start, cut.end) / 1000 };
}

function makeHiddenVideo(): HTMLVideoElement {
  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  return video;
}

// The address in use for the preview (already in the browser's cache), at the start of the cut.
function startAt(video: HTMLVideoElement, src: string, fromS: number) {
  if (video.getAttribute("src") !== src) video.setAttribute("src", src);
  video.currentTime = fromS;
}

// "Listen" to one cut: plays only the removed passage (the edited preview skips it, so it is played
// from the source video in a hidden element), then stops. The video above waits at the cut.
export function useCutListener(src: string) {
  const player = usePlayerControls();
  const element = useRef<HTMLVideoElement | null>(null);
  const frame = useRef<number | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    element.current?.pause();
    setPlayingId(null);
  }, []);

  const listen = useCallback(
    (id: string, cut: { start: number; end: number }) => {
      if (playingId === id) {
        stop();
        return;
      }
      stop();
      // the video above stops at the place of the cut (where its join is seen)
      player.seek(cut.start, false);
      let video = element.current;
      if (!video) {
        video = makeHiddenVideo();
        element.current = video;
      }
      const { from, to } = cutWindowS(cut);
      startAt(video, src, from);
      setPlayingId(id);
      // stops right at the end of the cut (checked at every screen frame, finer than "timeupdate")
      const watch = () => {
        const current = element.current;
        if (!current || current.currentTime >= to || current.ended) {
          stop();
          return;
        }
        frame.current = requestAnimationFrame(watch);
      };
      void video.play().then(
        () => {
          frame.current = requestAnimationFrame(watch);
        },
        () => stop(),
      );
    },
    [playingId, player, src, stop],
  );

  // leaving the panel stops the sound and lets the browser free the element
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      const video = element.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    },
    [],
  );

  return { playingId, listen, stop };
}
