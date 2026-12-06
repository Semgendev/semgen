"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import { FONT_CHOICES, FONT_GROUPS, FONT_NAMES } from "./font-choices";
import { loadPreviewFont, previewFamily } from "./fonts";
import type { FontId } from "./style";

// One font of the picker, written in itself. Its letters are only fetched once the button scrolls
// into view: opening the picker never downloads the whole library.
function FontButton({
  id,
  chosen,
  onPick,
}: {
  id: FontId;
  chosen: boolean;
  onPick: (id: FontId) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = button.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      loadPreviewFont(id);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadPreviewFont(id);
        observer.disconnect();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);
  return (
    <button
      ref={button}
      type="button"
      role="radio"
      aria-checked={chosen}
      onClick={() => onPick(id)}
      className={cn(
        "focus-visible:ring-focus min-h-12 truncate rounded-xl border px-3 py-2 text-center text-base transition-colors outline-none focus-visible:ring-2",
        chosen
          ? "border-brand bg-brand/10 text-text"
          : "border-border text-text-2 hover:border-brand-border hover:text-text",
      )}
      style={{ fontFamily: previewFamily(id), fontWeight: 700 }}
    >
      {FONT_NAMES[id]}
    </button>
  );
}

// The font library, by family (serif, sans, display, handwritten, mono).
export function FontPicker({
  value,
  onPick,
  label,
}: {
  value: FontId | undefined;
  onPick: (id: FontId) => void;
  label: string;
}) {
  const t = useTranslations("captions.fontGroups");
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-3">
      {FONT_GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <p className="text-text-3 text-xs font-medium tracking-wide uppercase">{t(group)}</p>
          <div className="grid grid-cols-2 gap-2">
            {FONT_CHOICES.filter((choice) => choice.group === group).map((choice) => (
              <FontButton
                key={choice.id}
                id={choice.id}
                chosen={value === choice.id}
                onPick={onPick}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
