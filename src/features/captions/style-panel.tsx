"use client";

import { ArrowLeft, Eye, EyeOff, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { CARD_LIGHTS, PRESET_IDS, type LabPresetId, type PresetId } from "./presets";
import { StyleCard, StyleStage } from "./style-card";
import type { CaptionStyle } from "./style";

// The rounded card that holds the left panel (the style panel, and the tabs around it in the studio).
export const PANEL_CARD =
  "bg-surface border-border flex min-h-0 flex-col overflow-hidden rounded-2xl border lg:h-full";

export type StylePanelText = {
  title: string;
  reset: string;
  settings: string;
  back: string;
  openSettings: string;
  livePreview: string;
  // the button next to "reset" that opens the settings of the chosen style
  personalize: string;
};

// The left panel: the gallery of styles, or (after the settings button) the settings of the chosen
// style. In the settings view the style's name and its looping animation stay pinned on top while
// only the settings below scroll.
export function StylePanel<Id extends LabPresetId = PresetId>({
  text,
  // the styles shown in the gallery (the lab also shows the ones still being reviewed)
  ids = PRESET_IDS as readonly LabPresetId[] as readonly Id[],
  selected,
  labelOf,
  styleOf,
  lightOf = (id) => CARD_LIGHTS[id],
  current,
  settingsOpen,
  onSettingsOpenChange,
  onSelect,
  onReset,
  resetDisabled,
  settings,
  replay = null,
}: {
  text: StylePanelText;
  ids?: readonly Id[];
  selected: Id;
  labelOf: (id: Id) => string;
  styleOf: (id: Id) => CaptionStyle;
  lightOf?: (id: Id) => string;
  current: CaptionStyle;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  onSelect: (id: Id) => void;
  onReset: () => void;
  resetDisabled: boolean;
  settings: ReactNode;
  // play the chosen animation once on the settings preview, then rest (id changes at each request)
  replay?: { id: number; mode: "once" | "stop" } | null;
}) {
  // in the settings the preview rests (it would hide what is being changed); it plays under the pointer
  const [previewHover, setPreviewHover] = useState(false);
  // eye closed: the preview rests and plays under the pointer; eye open: it plays on its own
  const [live, setLive] = useState(false);
  return (
    <div
      role="group"
      aria-labelledby="caption-styles-title"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {settingsOpen ? (
        <>
          {/* one short line: the colours and the other settings are in sight at once */}
          <div className="border-border flex shrink-0 items-center gap-2.5 border-b px-3 py-2.5">
            <button
              type="button"
              onClick={() => onSettingsOpenChange(false)}
              aria-label={text.back}
              title={text.back}
              className="border-border text-text-2 hover:text-text hover:border-brand-border focus-visible:ring-focus flex size-8 shrink-0 items-center justify-center rounded-full border outline-none focus-visible:ring-2"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </button>
            {/* the style in small: it plays under the pointer, with the eye, or once after a change */}
            <div
              className="w-24 shrink-0"
              onPointerEnter={() => setPreviewHover(true)}
              onPointerLeave={() => setPreviewHover(false)}
            >
              <StyleStage
                style={current}
                light={lightOf(selected)}
                playing={live || previewHover}
                replay={replay}
                resume
                className="border-border rounded-lg border"
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <h2
                id="caption-styles-title"
                className="truncate text-base leading-tight font-semibold"
              >
                {labelOf(selected)}
              </h2>
              <span className="text-text-3 text-xs font-medium">{text.settings}</span>
            </div>
            <button
              type="button"
              onClick={() => setLive((value) => !value)}
              aria-pressed={live}
              aria-label={text.livePreview}
              title={text.livePreview}
              className={cn(
                "focus-visible:ring-focus ms-auto flex size-8 shrink-0 items-center justify-center rounded-full border outline-none focus-visible:ring-2",
                live
                  ? "border-brand bg-brand text-on-brand"
                  : "border-border text-text-2 hover:text-text hover:border-brand-border",
              )}
            >
              {live ? (
                <Eye className="size-4" aria-hidden="true" />
              ) : (
                <EyeOff className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3 lg:p-4">
            {settings}
          </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
          {/* no title above the gallery: the styles themselves are the first thing in sight */}
          <h2 id="caption-styles-title" className="sr-only">
            {text.title}
          </h2>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => onSettingsOpenChange(true)}
              className="border-brand bg-brand/10 text-text hover:bg-brand/15 focus-visible:ring-focus flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 lg:min-h-9"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {text.personalize}
            </button>
            <button
              type="button"
              onClick={onReset}
              disabled={resetDisabled}
              aria-label={text.reset}
              title={text.reset}
              className="border-border text-text-2 hover:text-text hover:border-brand-border focus-visible:ring-focus flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 lg:size-9"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div
            role="radiogroup"
            aria-labelledby="caption-styles-title"
            className="-mx-1 grid min-h-0 auto-rows-max grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain p-1 xl:grid-cols-3"
          >
            {ids.map((id) => (
              <StyleCard
                key={id}
                style={styleOf(id)}
                name={labelOf(id)}
                light={lightOf(id)}
                selected={selected === id}
                settingsLabel={text.openSettings}
                onSelect={() => onSelect(id)}
                onOpenSettings={() => onSettingsOpenChange(true)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
