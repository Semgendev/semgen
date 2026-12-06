"use client";

import { ImagePlus, Loader2, Play, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { usePlayerControls, usePlayerTime } from "@/features/projects/player";
import { cn } from "@/lib/utils";

import {
  addBrollMedia,
  removeBrollMedia,
  requestBrollPlacement,
  setBrollPlacements,
} from "./actions";
import {
  BROLL_IMAGE_TYPES,
  BROLL_LAYOUTS,
  BROLL_VIDEO_TYPES,
  MAX_BROLL_MEDIA,
  placeByHand,
  type Broll,
  type BrollLayout,
  type BrollPlacement,
} from "./plan";
import { prepareBrollFile, uploadBrollFile, type BrollFileError } from "./upload";
import type { BrollUrls } from "./urls";

const ACCEPT = [
  ...new Set([...Object.values(BROLL_IMAGE_TYPES), ...Object.values(BROLL_VIDEO_TYPES)]),
].join(",");

// Reports the player's time to the panel without redrawing it at every frame.
function TimeReporter({ onTime }: { onTime: (ms: number) => void }) {
  const timeMs = usePlayerTime();
  useEffect(() => onTime(timeMs), [onTime, timeMs]);
  return null;
}

function clock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 100) / 10);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, "0")}`;
}

// The user's photos and clips (b-roll) and where they go: added here, placed by Claude in one
// click, then changed by hand (layout, removed, one more at the current moment).
export function BrollPanel({
  projectId,
  broll,
  urls,
  onChange,
}: {
  projectId: string;
  broll: Broll;
  urls: BrollUrls;
  onChange: (broll: Broll, urls?: BrollUrls) => void;
}) {
  const t = useTranslations("broll");
  const player = usePlayerControls();
  const timeMs = useRef(0);
  const rememberTime = useCallback((ms: number) => {
    timeMs.current = ms;
  }, []);
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const placing = broll.status === "placing";
  const full = broll.media.length >= MAX_BROLL_MEDIA;

  async function addFiles(files: File[]) {
    const room = MAX_BROLL_MEDIA - broll.media.length;
    const chosen = files.slice(0, Math.max(0, room));
    if (chosen.length === 0) return;
    setMessage(files.length > chosen.length ? t("limit", { max: MAX_BROLL_MEDIA }) : null);
    setSending({ done: 0, total: chosen.length });
    let latest: { broll: Broll; urls: BrollUrls } | null = null;
    const errors: BrollFileError[] = [];
    for (const [index, file] of chosen.entries()) {
      const prepared = await prepareBrollFile(file);
      if (!prepared.ok) {
        errors.push(prepared.error);
      } else {
        try {
          await uploadBrollFile(projectId, prepared.prepared);
          const result = await addBrollMedia(projectId, prepared.prepared.media);
          if (result.ok) {
            latest = { broll: result.broll, urls: result.urls };
            onChange(result.broll, result.urls);
          } else errors.push(result.code === "limit" ? "too_large" : "unsupported_type");
        } catch {
          errors.push("unreadable");
        }
      }
      setSending({ done: index + 1, total: chosen.length });
    }
    setSending(null);
    if (errors[0]) setMessage(t(`errors.${errors[0]}`));
    return latest;
  }

  async function savePlacements(placements: BrollPlacement[]) {
    onChange({ ...broll, placements });
    const result = await setBrollPlacements(projectId, placements);
    if (result.ok) onChange(result.broll);
    else setMessage(t("errors.save"));
  }

  async function remove(id: string) {
    const result = await removeBrollMedia(projectId, id);
    if (result.ok) onChange(result.broll);
    else setMessage(t("errors.save"));
  }

  async function place() {
    setMessage(null);
    const result = await requestBrollPlacement(projectId);
    if (result.ok) onChange(result.broll);
    else setMessage(result.code === "limit" ? t("errors.daily") : t("errors.place"));
  }

  const byId = new Map(broll.media.map((one) => [one.id, one]));

  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="broll-title"
      data-testid="broll-panel"
    >
      <TimeReporter onTime={rememberTime} />
      <div className="flex flex-col gap-1">
        <h2 id="broll-title" className="text-text text-base font-semibold">
          {t("title")}
        </h2>
        <p className="text-text-2 text-sm">{t("help")}</p>
      </div>

      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void addFiles(files);
        }}
      />

      {broll.media.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2" aria-label={t("mediaList")}>
          {broll.media.map((item) => {
            const thumb =
              urls[item.id]?.thumb ?? (item.kind === "image" ? urls[item.id]?.src : null);
            const used = broll.placements.some((one) => one.media === item.id);
            return (
              <li
                key={item.id}
                className={cn(
                  "border-border bg-surface-2 relative aspect-square overflow-hidden rounded-xl border",
                  used && "border-brand",
                )}
              >
                {thumb ? (
                  // a signed link to the user's own picture: Next's image optimiser is not used
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt={item.name} className="size-full object-cover" />
                ) : (
                  <span className="text-text-3 flex size-full items-center justify-center text-xs">
                    {item.name}
                  </span>
                )}
                {item.kind === "video" ? (
                  <Play
                    className="text-text bg-surface/80 absolute bottom-1.5 left-1.5 size-5 rounded-full p-1"
                    aria-hidden="true"
                  />
                ) : null}
                <button
                  type="button"
                  aria-label={t("remove", { name: item.name })}
                  onClick={() => void remove(item.id)}
                  className="bg-surface/90 text-text focus-visible:ring-focus absolute top-1 right-1 flex size-8 items-center justify-center rounded-full outline-none focus-visible:ring-2"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={t("placeHere", { name: item.name })}
                  title={t("placeHere", { name: item.name })}
                  onClick={() =>
                    void savePlacements(placeByHand(broll.placements, item, timeMs.current, "full"))
                  }
                  className="bg-brand text-on-brand focus-visible:ring-focus absolute right-1 bottom-1 flex size-8 items-center justify-center rounded-full outline-none focus-visible:ring-2"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={full || sending !== null}
          onClick={() => input.current?.click()}
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="size-4" aria-hidden="true" />
          )}
          {sending ? t("sending", { done: sending.done, total: sending.total }) : t("add")}
        </Button>
        <Button
          type="button"
          className="flex-1"
          disabled={broll.media.length === 0 || placing || sending !== null}
          onClick={() => void place()}
        >
          {placing ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="size-4" aria-hidden="true" />
          )}
          {placing ? t("placing") : t("place")}
        </Button>
      </div>

      {message || broll.status === "failed" ? (
        <p role="status" className="text-text-2 text-sm">
          {message ?? t("errors.place")}
        </p>
      ) : null}

      {broll.placements.length > 0 ? (
        <ol className="flex flex-col gap-2" aria-label={t("placements")}>
          {broll.placements.map((placement, index) => {
            const item = byId.get(placement.media);
            if (!item) return null;
            const thumb = urls[item.id]?.thumb ?? urls[item.id]?.src;
            return (
              <li
                key={`${placement.media}-${placement.start}`}
                className="border-border flex flex-col gap-2 rounded-xl border p-2"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => player.seek(Math.max(0, placement.start - 600), true)}
                    aria-label={t("watch", { time: clock(placement.start) })}
                    className="focus-visible:ring-focus relative size-11 shrink-0 overflow-hidden rounded-lg outline-none focus-visible:ring-2"
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt="" className="size-full object-cover" />
                    ) : null}
                    <Play
                      className="text-text bg-surface/80 absolute inset-0 m-auto size-5 rounded-full p-1"
                      aria-hidden="true"
                    />
                  </button>
                  <span className="text-text min-w-0 flex-1 truncate text-sm tabular-nums">
                    {clock(placement.start)} → {clock(placement.end)}
                  </span>
                  <button
                    type="button"
                    aria-label={t("removePlacement", { time: clock(placement.start) })}
                    onClick={() =>
                      void savePlacements(broll.placements.filter((_, at) => at !== index))
                    }
                    className="text-text-2 hover:text-text focus-visible:ring-focus flex size-10 items-center justify-center rounded-lg outline-none focus-visible:ring-2"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div
                  role="radiogroup"
                  aria-label={t("layout")}
                  className="bg-surface-2 grid grid-cols-3 gap-1 rounded-lg p-1"
                >
                  {BROLL_LAYOUTS.map((layout: BrollLayout) => (
                    <button
                      key={layout}
                      type="button"
                      role="radio"
                      aria-checked={placement.layout === layout}
                      onClick={() =>
                        void savePlacements(
                          broll.placements.map((one, at) =>
                            at === index ? { ...one, layout } : one,
                          ),
                        )
                      }
                      className={cn(
                        "focus-visible:ring-focus min-h-9 rounded-md px-2 text-xs outline-none focus-visible:ring-2",
                        placement.layout === layout
                          ? "bg-surface text-text font-semibold shadow-sm"
                          : "text-text-2 hover:text-text",
                      )}
                    >
                      {t(`layouts.${layout}`)}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
