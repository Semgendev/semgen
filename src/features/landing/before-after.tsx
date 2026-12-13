"use client";

import { useEffect, useRef, useState } from "react";

import { withBasePath } from "@/lib/base-path";

import { MEDIA_INK, MEDIA_SCRIM, ON_MEDIA } from "./landing-colors";

const CHIP = { background: MEDIA_SCRIM, color: ON_MEDIA };

type Props = { beforeLabel: string; afterLabel: string; handleLabel: string };

// The same clip twice, stacked: the edited one is cut by a handle the visitor drags (or moves with
// the arrow keys). Both videos are kept in step so the comparison stays honest.
export function BeforeAfter({ beforeLabel, afterLabel, handleLabel }: Props) {
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const a = after.current;
    const b = before.current;
    const root = box.current;
    if (!a || !b || !root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sync = () => {
      if (Math.abs(a.currentTime - b.currentTime) > 0.12) b.currentTime = a.currentTime;
    };
    a.addEventListener("timeupdate", sync);
    const observer = new IntersectionObserver(([entry]) => {
      for (const v of [a, b]) {
        if (entry?.isIntersecting) {
          v.preload = "auto";
          void v.play().catch(() => undefined);
        } else v.pause();
      }
    });
    observer.observe(root);
    return () => {
      a.removeEventListener("timeupdate", sync);
      observer.disconnect();
    };
  }, []);

  const moveTo = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.min(100, Math.max(0, ratio)));
  };

  return (
    <div
      ref={box}
      dir="ltr"
      className="relative mx-auto aspect-[9/16] w-full max-w-[22rem] touch-pan-y overflow-hidden rounded-[2rem] select-none"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <video
        ref={before}
        src={withBasePath("/landing/before.mp4")}
        poster={withBasePath("/landing/before-poster.jpg")}
        muted
        loop
        playsInline
        preload="none"
        aria-label={beforeLabel}
        className="absolute inset-0 size-full object-cover"
      />
      <video
        ref={after}
        src={withBasePath("/landing/after.mp4")}
        poster={withBasePath("/landing/after-poster.jpg")}
        muted
        loop
        playsInline
        preload="none"
        aria-label={afterLabel}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 0 0 ${split}%)` }}
      />
      <span
        style={CHIP}
        className="absolute start-3 top-3 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur"
      >
        {beforeLabel}
      </span>
      <span
        style={CHIP}
        className="absolute end-3 top-3 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur"
      >
        {afterLabel}
      </span>
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5"
        style={{ left: `${split}%`, background: ON_MEDIA }}
      />
      <button
        type="button"
        role="slider"
        aria-label={handleLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setSplit((s) => Math.max(0, s - 5));
          if (e.key === "ArrowRight") setSplit((s) => Math.min(100, s + 5));
        }}
        className="focus-visible:ring-focus absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full shadow-lg focus-visible:ring-4 focus-visible:outline-none"
        style={{ left: `${split}%`, background: ON_MEDIA, color: MEDIA_INK }}
      >
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
          <path
            d="M9 6l-6 6 6 6M15 6l6 6-6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
