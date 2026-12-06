"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { FontPicker } from "./font-picker";
import type { WordLook } from "./moves";
import { WORD_COLOR_SWATCHES } from "./presets";

export type WordScope = "word" | "caption";

// Round colour swatches (video colours, like the styles, not interface colours) and a free colour.
function Swatches({
  value,
  onPick,
  label,
  swatchLabel,
  customLabel,
}: {
  value: string | undefined;
  onPick: (color: string) => void;
  label: string;
  swatchLabel: (color: string) => string;
  customLabel: string;
}) {
  const current = value?.toUpperCase();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={label}>
        {WORD_COLOR_SWATCHES.map((swatch) => {
          const chosen = current === swatch;
          return (
            <button
              key={swatch}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={swatchLabel(swatch)}
              onClick={() => onPick(swatch)}
              className={cn(
                "border-border focus-visible:ring-ring size-9 rounded-full border outline-none focus-visible:ring-2",
                chosen && "ring-brand ring-2 ring-offset-2",
              )}
              // the swatch shows the video colour itself
              style={{ backgroundColor: swatch }}
            />
          );
        })}
      </div>
      <label className="text-foreground flex items-center justify-between gap-3 text-sm">
        {customLabel}
        <input
          type="color"
          value={(value ?? WORD_COLOR_SWATCHES[0]).slice(0, 7)}
          onChange={(event) => onPick(event.target.value.toUpperCase())}
          className="border-border h-9 w-14 cursor-pointer rounded-md border bg-transparent"
        />
      </label>
    </div>
  );
}

function ResetButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}>
      <RotateCcw className="size-4" aria-hidden="true" />
      {children}
    </Button>
  );
}

// The look of one word, or of its whole caption, opened by a double tap on the word on the video:
// its colour, its font, the colour of the band under it (styles with a band).
export function WordColorPanel({
  word,
  look,
  hasBand,
  scope,
  onScope,
  onChange,
  onDone,
}: {
  word: string;
  // what the user already changed on the word, undefined = all as the style draws it
  look: WordLook | undefined;
  // the word sits on a band or a box whose colour can change
  hasBand: boolean;
  scope: WordScope;
  onScope: (scope: WordScope) => void;
  onChange: (patch: Partial<Record<keyof WordLook, string | undefined>>) => void;
  onDone: () => void;
}) {
  const t = useTranslations("captions.wordColor");
  const swatchLabel = (color: string) => t("swatch", { color });
  return (
    <div className="flex flex-col gap-5" data-testid="word-color-panel">
      <div>
        <h3 className="text-foreground text-base font-semibold">{t("title", { word })}</h3>
        <p className="text-muted-foreground mt-1 text-sm">{t("hint")}</p>
      </div>

      <div
        role="radiogroup"
        aria-label={t("scopeLabel")}
        className="border-border grid grid-cols-2 gap-1 rounded-xl border p-1"
      >
        {(["word", "caption"] as const).map((one) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={scope === one}
            onClick={() => onScope(one)}
            className={cn(
              "focus-visible:ring-focus min-h-10 rounded-lg px-3 text-sm outline-none focus-visible:ring-2",
              scope === one ? "bg-brand/10 text-text font-semibold" : "text-text-2 hover:text-text",
            )}
          >
            {one === "word" ? t("scopeWord") : t("scopeCaption")}
          </button>
        ))}
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-foreground text-sm font-semibold">{t("colorTitle")}</h4>
          <ResetButton disabled={!look?.color} onClick={() => onChange({ color: undefined })}>
            {t("reset")}
          </ResetButton>
        </div>
        <Swatches
          value={look?.color}
          onPick={(color) => onChange({ color })}
          label={t("colorTitle")}
          swatchLabel={swatchLabel}
          customLabel={t("custom")}
        />
      </section>

      {hasBand ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-foreground text-sm font-semibold">{t("bandTitle")}</h4>
            <ResetButton disabled={!look?.band} onClick={() => onChange({ band: undefined })}>
              {t("reset")}
            </ResetButton>
          </div>
          <Swatches
            value={look?.band}
            onPick={(band) => onChange({ band })}
            label={t("bandTitle")}
            swatchLabel={swatchLabel}
            customLabel={t("custom")}
          />
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-foreground text-sm font-semibold">{t("fontTitle")}</h4>
          <ResetButton disabled={!look?.font} onClick={() => onChange({ font: undefined })}>
            {t("fontReset")}
          </ResetButton>
        </div>
        <FontPicker
          value={look?.font}
          onPick={(font) => onChange({ font })}
          label={t("fontTitle")}
        />
      </section>

      <Button type="button" onClick={onDone}>
        {t("done")}
      </Button>
    </div>
  );
}
