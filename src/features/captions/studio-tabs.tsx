"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

export type TabId = "styles" | "transcription" | "edit";

// The tabs of the editor: one frosted-glass capsule holding a bubble per tab, the chosen one in the
// brand colour. More tabs than room: the row scrolls sideways (finger or wheel), never a "⋯" menu.
export function StudioTabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: TabId; label: string }[];
  value: TabId;
  onChange: (id: TabId) => void;
  label: string;
}) {
  const row = useRef<HTMLDivElement>(null);

  // the chosen bubble is always in view
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    chosen?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [value]);

  return (
    <div className="shrink-0 px-3 pt-2 pb-2">
      <div
        ref={row}
        role="tablist"
        aria-label={label}
        className="border-border/60 bg-surface/55 flex snap-x [scrollbar-width:none] items-center gap-1.5 overflow-x-auto overscroll-x-contain rounded-full border p-1 shadow-sm backdrop-blur-xl [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={cn(
                "focus-visible:ring-focus min-h-10 shrink-0 snap-start rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow,border-color] duration-200 outline-none focus-visible:ring-2 max-lg:min-h-11",
                selected
                  ? "bg-brand text-on-brand border-brand shadow-md"
                  : "bg-surface/40 text-text-2 border-border/40 hover:text-text hover:bg-surface/80",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
