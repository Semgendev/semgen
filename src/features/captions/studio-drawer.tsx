"use client";

import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "@/lib/utils";

// On a phone the panel is a drawer at the bottom of the screen. Closed, only its tabs show and the
// video takes the screen; pulled up (or a tab touched), it stops at a little more than half the
// screen and the video above shrinks to stay whole, so every change is seen at once. Pulled down,
// the video grows back. On a computer it is the plain panel beside the video.
//
// The height lives in a CSS variable (--sheet-h) on the studio: the drawer and the video size
// follow it, and a drag only writes that variable (no React render per finger move).

// closed: the handle and the row of tabs
const CLOSED_REM = 5.5;
// open: share of the screen height
const OPEN_SHARE = 0.56;
const MAX_SHARE = 0.8;
// a move shorter than this is a tap (a tab), not a drag
const DRAG_START_PX = 6;
const SNAP_MS = 200;

const PHONE = "(max-width: 1023px)";

function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

function sizes() {
  const closed = CLOSED_REM * remPx();
  return {
    closed,
    open: Math.max(closed + 120, window.innerHeight * OPEN_SHARE),
    max: window.innerHeight * MAX_SHARE,
  };
}

type Ref<T> = { current: T };

function writeHeight(root: RefObject<HTMLElement | null>, height: Ref<number>, px: number) {
  height.current = px;
  root.current?.style.setProperty("--sheet-h", `${Math.round(px)}px`);
}

// eases the height to the open or closed size
function snapHeight(
  root: RefObject<HTMLElement | null>,
  height: Ref<number>,
  animation: Ref<number>,
  toOpen: boolean,
) {
  cancelAnimationFrame(animation.current);
  const target = toOpen ? sizes().open : sizes().closed;
  const from = height.current || target;
  const start = performance.now();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = (now: number) => {
    const t = reduce ? 1 : Math.min(1, (now - start) / SNAP_MS);
    const eased = 1 - (1 - t) ** 3;
    writeHeight(root, height, from + (target - from) * eased);
    if (t < 1) animation.current = requestAnimationFrame(step);
  };
  animation.current = requestAnimationFrame(step);
}

export function StudioDrawer({
  root,
  open,
  onOpenChange,
  className,
  bar,
  handleLabel,
  children,
}: {
  // the studio element that holds --sheet-h (the video reads it too)
  root: RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  // the tabs
  bar: ReactNode;
  handleLabel: string;
  children: ReactNode;
}) {
  const drag = useRef<{
    startY: number;
    startH: number;
    lastY: number;
    lastT: number;
    speed: number;
    moving: boolean;
  } | null>(null);
  const justDragged = useRef(false);
  const animation = useRef(0);
  const height = useRef(0);

  const write = (px: number) => writeHeight(root, height, px);
  const snap = (toOpen: boolean) => snapHeight(root, height, animation, toOpen);

  // follows the open state (a tab touched, a text picked on the video…) and the screen size
  useEffect(() => {
    if (!window.matchMedia(PHONE).matches) {
      root.current?.style.removeProperty("--sheet-h");
      height.current = 0;
      return;
    }
    snapHeight(root, height, animation, open);
  }, [open, root]);
  useEffect(() => {
    const onResize = () => {
      if (!window.matchMedia(PHONE).matches) {
        root.current?.style.removeProperty("--sheet-h");
        height.current = 0;
        return;
      }
      cancelAnimationFrame(animation.current);
      writeHeight(root, height, open ? sizes().open : sizes().closed);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, root]);
  useEffect(() => () => cancelAnimationFrame(animation.current), []);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!window.matchMedia(PHONE).matches || event.button !== 0) return;
    cancelAnimationFrame(animation.current);
    drag.current = {
      startY: event.clientY,
      startH: height.current || sizes().closed,
      lastY: event.clientY,
      lastT: performance.now(),
      speed: 0,
      moving: false,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    const dy = event.clientY - state.startY;
    if (!state.moving) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      state.moving = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const now = performance.now();
    // px per ms, up is positive
    state.speed = (state.lastY - event.clientY) / Math.max(1, now - state.lastT);
    state.lastY = event.clientY;
    state.lastT = now;
    const { closed, max } = sizes();
    write(Math.min(max, Math.max(closed, state.startH - dy)));
  }

  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    if (!state?.moving) return;
    // the tab under the finger must not take the end of a drag for a tap
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    const { closed, open: openPx } = sizes();
    const toOpen =
      Math.abs(state.speed) > 0.5 ? state.speed > 0 : height.current > (closed + openPx) / 2;
    if (toOpen === open) snap(toOpen);
    else onOpenChange(toOpen);
  }

  return (
    <div
      data-studio-drawer
      className={cn(
        "max-lg:bg-surface/80 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:h-(--sheet-h,5.5rem) max-lg:rounded-b-none max-lg:border-x-0 max-lg:border-b-0 max-lg:pb-[env(safe-area-inset-bottom)] max-lg:shadow-[0_-8px_30px_-12px_var(--overlay)] max-lg:backdrop-blur-xl",
        className,
      )}
    >
      {/* the handle and the tabs: pulled to open or close (a tap on a tab opens) */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(event) => {
          if (justDragged.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        className="shrink-0 max-lg:touch-none"
      >
        <button
          type="button"
          aria-label={handleLabel}
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
          className="focus-visible:ring-focus flex h-5 w-full items-center justify-center outline-none focus-visible:ring-2 lg:hidden"
        >
          <span aria-hidden="true" className="bg-border-strong h-1.5 w-11 rounded-full" />
        </button>
        {bar}
      </div>
      {children}
    </div>
  );
}
