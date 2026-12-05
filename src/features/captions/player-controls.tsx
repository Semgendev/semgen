"use client";

import type { PlayerRef } from "@remotion/player";
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// 0:07.35 : minutes, seconds and hundredths, like the time of a video editor; short = 0:07.
export function formatClock(seconds: number, short = false): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  if (short) return `${minutes}:${String(Math.floor(safe - minutes * 60)).padStart(2, "0")}`;
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, "0")}`;
}

// The timeline under the video, as wide as the card: the video above it can be made smaller or
// larger without touching it. Play, time, sound and full screen, like the player's own controls.
export function PlayerControls({
  player,
  durationInFrames,
  fps,
  fullscreen,
}: {
  player: RefObject<PlayerRef | null>;
  durationInFrames: number;
  fps: number;
  fullscreen: boolean;
}) {
  const t = useTranslations("captions.player");
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  // iPhones have no fullscreen for page elements (only for a bare video, without the captions)
  const [canFullscreen, setCanFullscreen] = useState(true);
  useEffect(() => {
    const doc = document as Document & { webkitFullscreenEnabled?: boolean };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the browser
    setCanFullscreen(Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled));
  }, []);

  // The player tells what it does; the controls only show it. The frame is shown at most about
  // every 60 ms: the bar does not need all 60 images per second.
  useEffect(() => {
    const current = player.current;
    if (!current) return;
    let last = 0;
    const onFrame = (event: { detail: { frame: number } }) => {
      const now = performance.now();
      if (now - last < 60) return;
      last = now;
      setFrame(event.detail.frame);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setFrame(current.getCurrentFrame());
    };
    const onMute = () => setMuted(current.isMuted());
    current.addEventListener("frameupdate", onFrame);
    current.addEventListener("play", onPlay);
    current.addEventListener("pause", onPause);
    current.addEventListener("ended", onPause);
    current.addEventListener("seeked", onPause);
    current.addEventListener("mutechange", onMute);
    return () => {
      current.removeEventListener("frameupdate", onFrame);
      current.removeEventListener("play", onPlay);
      current.removeEventListener("pause", onPause);
      current.removeEventListener("ended", onPause);
      current.removeEventListener("seeked", onPause);
      current.removeEventListener("mutechange", onMute);
    };
  }, [player]);

  const last = Math.max(1, durationInFrames - 1);
  const safeFrame = Math.min(frame, last);

  return (
    // One thin line under the video (play, time, timeline, sound, full screen): the picture keeps
    // the height. The timeline reads left to right, also on Arabic pages.
    <div dir="ltr" className="flex w-full shrink-0 items-center gap-1 sm:gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-text hover:bg-surface-2 max-lg:size-11"
        aria-label={playing ? t("pause") : t("play")}
        title={playing ? t("pause") : t("play")}
        onClick={() => player.current?.toggle()}
      >
        {playing ? (
          <Pause className="fill-current" aria-hidden="true" />
        ) : (
          <Play className="fill-current" aria-hidden="true" />
        )}
      </Button>
      <p className="text-text-3 shrink-0 text-xs tabular-nums">
        <span className="text-text font-medium">{formatClock(safeFrame / fps, true)}</span>
        <span className="max-sm:hidden">
          {" / "}
          {formatClock(durationInFrames / fps, true)}
        </span>
      </p>
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={safeFrame}
        aria-label={t("seek")}
        onChange={(event) => {
          const next = Number(event.target.value);
          setFrame(next);
          player.current?.seekTo(next);
        }}
        className="accent-brand focus-visible:ring-focus h-11 min-w-0 flex-1 cursor-pointer rounded-full outline-none focus-visible:ring-2 lg:h-8"
      />
      <p className="text-text-3 shrink-0 text-xs tabular-nums sm:hidden">
        {formatClock(durationInFrames / fps, true)}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-text-2 hover:bg-surface-2 max-lg:size-11"
        aria-label={muted ? t("unmute") : t("mute")}
        title={muted ? t("unmute") : t("mute")}
        onClick={() => {
          const current = player.current;
          if (!current) return;
          if (current.isMuted()) current.unmute();
          else current.mute();
        }}
      >
        {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      </Button>
      {/* iPhones cannot put a page element in full screen (only a bare video): no button there */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("text-text-2 hover:bg-surface-2 max-lg:size-11", !canFullscreen && "hidden")}
        aria-label={fullscreen ? t("exitFullscreen") : t("enterFullscreen")}
        title={fullscreen ? t("exitFullscreen") : t("enterFullscreen")}
        onClick={() => {
          const current = player.current;
          if (!current) return;
          try {
            if (current.isFullscreen()) current.exitFullscreen();
            else current.requestFullscreen();
          } catch {
            // not supported by this browser: the button is hidden there
          }
        }}
      >
        {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      </Button>
    </div>
  );
}
