"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { WORD_COLOR_SWATCHES } from "./presets";

// The colour of one word, opened by a double tap on the word on the video. The swatches are video
// colours (like the styles), not interface colours.
export function WordColorPanel({
  word,
  color,
  onColor,
  onDone,
}: {
  word: string;
  // the word's own colour, undefined = the style's colour
  color: string | undefined;
  onColor: (color: string | undefined) => void;
  onDone: () => void;
}) {
  const t = useTranslations("captions.wordColor");
  const current = color?.toUpperCase();
  return (
    <div className="flex flex-col gap-4" data-testid="word-color-panel">
      <div>
        <h3 className="text-foreground text-base font-semibold">{t("title", { word })}</h3>
        <p className="text-muted-foreground mt-1 text-sm">{t("hint")}</p>
      </div>
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t("title", { word })}>
        {WORD_COLOR_SWATCHES.map((swatch) => {
          const chosen = current === swatch;
          return (
            <button
              key={swatch}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={t("swatch", { color: swatch })}
              onClick={() => onColor(swatch)}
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
        {t("custom")}
        <input
          type="color"
          value={(color ?? WORD_COLOR_SWATCHES[0]).slice(0, 7)}
          onChange={(event) => onColor(event.target.value.toUpperCase())}
          className="border-border h-9 w-14 cursor-pointer rounded-md border bg-transparent"
        />
      </label>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={!color}
          onClick={() => onColor(undefined)}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("reset")}
        </Button>
        <Button type="button" className="flex-1" onClick={onDone}>
          {t("done")}
        </Button>
      </div>
    </div>
  );
}
