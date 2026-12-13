"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Combine,
  RotateCcw,
  SlidersHorizontal,
  SquareSplitHorizontal,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { MOVE_STEP_PCT, type PartId } from "./moves";

// Holding an arrow keeps moving the text: a first step at once, then a steady repeat.
const REPEAT_DELAY_MS = 350;
const REPEAT_EVERY_MS = 70;
// Shift + an arrow key moves five times further.
const BIG_STEP = 5;

function useRepeat(action: () => void) {
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  const timers = useRef<{
    wait?: ReturnType<typeof setTimeout>;
    every?: ReturnType<typeof setInterval>;
  }>({});
  const stop = () => {
    clearTimeout(timers.current.wait);
    clearInterval(timers.current.every);
    timers.current = {};
  };
  useEffect(() => stop, []);
  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      latest.current();
      stop();
      timers.current.wait = setTimeout(() => {
        timers.current.every = setInterval(() => latest.current(), REPEAT_EVERY_MS);
      }, REPEAT_DELAY_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // keyboard (Enter / Space on the focused arrow): one step
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        latest.current();
      }
    },
  };
}

function Arrow({
  label,
  onStep,
  className,
  children,
}: {
  label: string;
  onStep: () => void;
  className: string;
  children: ReactNode;
}) {
  const repeat = useRepeat(onStep);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...repeat}
      className={cn(
        "bg-surface border-border text-text hover:border-brand-border hover:text-brand focus-visible:ring-focus absolute flex size-11 touch-none items-center justify-center rounded-full border shadow-sm transition-colors outline-none select-none focus-visible:ring-2 active:scale-95",
        className,
      )}
    >
      {children}
    </button>
  );
}

// A round pad: four arrows around a button that puts the text back in its place.
function DirectionPad({
  onShift,
  onReset,
  canReset,
}: {
  onShift: (dx: number, dy: number) => void;
  onReset: () => void;
  canReset: boolean;
}) {
  const t = useTranslations("captions.move");
  return (
    <div
      role="group"
      aria-label={t("pad")}
      className="border-border bg-surface-2 relative size-36 shrink-0 rounded-full border"
    >
      <Arrow
        label={t("up")}
        onStep={() => onShift(0, -MOVE_STEP_PCT)}
        className="top-1 left-1/2 -translate-x-1/2"
      >
        <ArrowUp className="size-5" aria-hidden="true" />
      </Arrow>
      <Arrow
        label={t("down")}
        onStep={() => onShift(0, MOVE_STEP_PCT)}
        className="bottom-1 left-1/2 -translate-x-1/2"
      >
        <ArrowDown className="size-5" aria-hidden="true" />
      </Arrow>
      <Arrow
        label={t("left")}
        onStep={() => onShift(-MOVE_STEP_PCT, 0)}
        className="top-1/2 left-1 -translate-y-1/2"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </Arrow>
      <Arrow
        label={t("right")}
        onStep={() => onShift(MOVE_STEP_PCT, 0)}
        className="top-1/2 right-1 -translate-y-1/2"
      >
        <ArrowRight className="size-5" aria-hidden="true" />
      </Arrow>
      <button
        type="button"
        aria-label={t("reset")}
        title={t("reset")}
        disabled={!canReset}
        onClick={onReset}
        className="bg-brand text-on-brand focus-visible:ring-focus absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-sm transition-opacity outline-none focus-visible:ring-2 disabled:opacity-35"
      >
        <RotateCcw className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

function Toggle({
  checked,
  disabled,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label
      className={cn(
        "border-border flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2",
        checked && "border-brand bg-brand/10",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-brand mt-0.5 size-5 shrink-0"
      />
      <span className="flex flex-col">
        <span className="text-text text-sm font-medium">{label}</span>
        {hint ? <span className="text-text-3 text-xs">{hint}</span> : null}
      </span>
    </label>
  );
}

// "Every block" / "This block only": a two-way switch at the very top of the move window, so the
// choice is seen at once. Every block is chosen by default (they all follow the one moved).
function Scope({
  all,
  disabled,
  onChange,
  labels,
}: {
  all: boolean;
  disabled: boolean;
  onChange: (all: boolean) => void;
  // [this one only, every one]
  labels: [string, string];
}) {
  return (
    <div
      role="radiogroup"
      className="bg-surface-2 border-border grid grid-cols-2 gap-1 rounded-2xl border p-1"
    >
      {([true, false] as const).map((value) => {
        const checked = (disabled ? false : all) === value;
        return (
          <button
            key={String(value)}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled && value}
            onClick={() => onChange(value)}
            className={cn(
              "focus-visible:ring-focus min-h-11 rounded-xl px-2 text-center text-sm leading-tight transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
              checked
                ? "bg-brand text-on-brand font-semibold shadow-sm"
                : "text-text-2 hover:text-text",
            )}
          >
            {value ? labels[1] : labels[0]}
          </button>
        );
      })}
    </div>
  );
}

// The scope labels of the picked text: [this one only, every one].
function useScopeLabels(kind: "block" | PartId): [string, string] {
  const t = useTranslations("captions.move");
  return kind === "block"
    ? [t("scopeOneBlock"), t("scopeAllBlocks")]
    : kind === "text"
      ? [t("scopeOneText"), t("scopeAllTexts")]
      : [t("scopeOneKeyWord"), t("scopeAllKeyWords")];
}

// On a phone, touching a text keeps the video big: only this bar shows, above the video, with the
// choice "every block / this block only" and a button for the other controls (the drawer).
export function MoveScopeBar({
  kind,
  everyBlock,
  apart,
  onEveryBlock,
  onMore,
}: {
  kind: "block" | PartId;
  everyBlock: boolean;
  apart: boolean;
  onEveryBlock: (everyBlock: boolean) => void;
  onMore: () => void;
}) {
  const t = useTranslations("captions.move");
  return (
    <div data-move-scope-bar className="flex w-full shrink-0 items-center gap-2 px-1 pb-1.5">
      <div className="min-w-0 flex-1">
        <Scope
          all={everyBlock}
          disabled={apart}
          onChange={onEveryBlock}
          labels={useScopeLabels(kind)}
        />
      </div>
      <button
        type="button"
        onClick={onMore}
        aria-label={t("more")}
        title={t("more")}
        className="bg-surface border-border text-text hover:text-brand focus-visible:ring-focus flex size-11 shrink-0 items-center justify-center rounded-full border shadow-sm outline-none focus-visible:ring-2"
      >
        <SlidersHorizontal className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

// A button of the window (large enough for a finger).
function Action({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "focus-visible:ring-focus border-border flex min-h-11 items-center gap-2 rounded-xl border px-3 text-start text-sm transition-colors outline-none focus-visible:ring-2",
        danger
          ? "text-danger hover:border-danger"
          : "text-text hover:border-brand-border hover:text-brand",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

// Moving the text picked on the video: arrows (or a drag on the video), and the choice between this
// block only and every block of the video. A whole block can also be removed from here.
export function MovePanel({
  text,
  kind,
  canSplit,
  canReset,
  everyBlock,
  apart,
  showApart,
  onShift,
  onReset,
  onSplit,
  onMerge,
  onDelete,
  onPart,
  onEveryBlock,
  onApart,
  onDone,
}: {
  // the words of the picked text, shown in the title
  text: string;
  // the whole block, or one of the two parts of a split block
  kind: "block" | PartId;
  // the block has a text and a key word: it can be split
  canSplit: boolean;
  canReset: boolean;
  everyBlock: boolean;
  apart: boolean;
  // "keep this block apart" only means something once a move applies to every block
  showApart: boolean;
  onShift: (dx: number, dy: number) => void;
  onReset: () => void;
  onSplit: () => void;
  onMerge: () => void;
  // remove the words of the block, or of the picked part, for good
  onDelete: () => void;
  onPart: (part: PartId) => void;
  onEveryBlock: (everyBlock: boolean) => void;
  onApart: (apart: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslations("captions.move");
  const scopeLabels = useScopeLabels(kind);

  // Arrow keys move the text while the panel is open (Shift = bigger steps), Escape closes it.
  const shift = useRef(onShift);
  const done = useRef(onDone);
  useEffect(() => {
    shift.current = onShift;
    done.current = onDone;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      // another window open on top (a dialog): its own Escape, not this one
      if (document.querySelector("[role=dialog]")) return;
      if (event.key === "Escape") {
        done.current();
        return;
      }
      const step = MOVE_STEP_PCT * (event.shiftKey ? BIG_STEP : 1);
      const moves: Record<string, [number, number]> = {
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
      };
      const move = moves[event.key];
      if (!move) return;
      event.preventDefault();
      shift.current(move[0], move[1]);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // the controls get the keyboard focus as soon as they open
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      ref={panel}
      aria-labelledby="move-panel-title"
      className="flex flex-col gap-3 lg:gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="move-panel-title" className="text-text text-base font-semibold">
            {kind === "block"
              ? t("titleBlock")
              : kind === "emphasis"
                ? t("titleKeyWord")
                : t("title")}
          </h3>
          <p className="text-text-2 truncate text-sm">« {text} »</p>
        </div>
        <button
          type="button"
          onClick={onDone}
          aria-label={t("done")}
          title={t("done")}
          className="text-text-2 hover:text-text hover:bg-surface-2 focus-visible:ring-focus flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <Scope all={everyBlock} disabled={apart} onChange={onEveryBlock} labels={scopeLabels} />

      {kind !== "block" ? (
        <div role="group" aria-label={t("titleBlock")} className="grid grid-cols-2 gap-2">
          {(
            [
              ["text", t("partText")],
              ["emphasis", t("partKeyWord")],
            ] as const
          ).map(([part, label]) => (
            <button
              key={part}
              type="button"
              aria-pressed={kind === part}
              onClick={() => onPart(part)}
              className={cn(
                "focus-visible:ring-focus min-h-11 rounded-xl border px-3 text-sm transition-colors outline-none focus-visible:ring-2",
                kind === part
                  ? "border-brand bg-brand/10 text-text font-semibold"
                  : "border-border text-text-2 hover:border-brand-border hover:text-text",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-row items-center gap-4 sm:gap-6">
        <DirectionPad onShift={onShift} onReset={onReset} canReset={canReset} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {kind === "block" ? (
            <>
              {canSplit ? (
                <Action icon={SquareSplitHorizontal} label={t("split")} onClick={onSplit} />
              ) : null}
              <Action icon={Trash2} label={t("deleteBlock")} onClick={onDelete} danger />
            </>
          ) : (
            <>
              <Action icon={Combine} label={t("merge")} onClick={onMerge} />
              <Action
                icon={Trash2}
                label={kind === "text" ? t("deleteText") : t("deleteKeyWord")}
                onClick={onDelete}
                danger
              />
            </>
          )}
        </div>
      </div>

      {showApart ? <Toggle checked={apart} onChange={onApart} label={t("apart")} /> : null}
    </section>
  );
}
