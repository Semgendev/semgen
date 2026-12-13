"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SectionTab<Id extends string> = {
  id: Id;
  label: string;
  // a small dot: this group holds a change (or something is on)
  marked?: boolean;
};

// The groups of a panel side by side (Colours, Font, Size… or Cuts, Zoom, Transitions…): one row of
// small pills that scrolls sideways, the chosen one filled. Only the chosen group is shown below, so
// the panel stays short and nothing is lost far down a long column.
export function SectionTabs<Id extends string>({
  tabs,
  value,
  onChange,
  label,
  children,
  className,
}: {
  tabs: SectionTab<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  label: string;
  // the chosen group
  children: ReactNode;
  className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const baseId = useId();

  // the chosen pill is always in view
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    chosen?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [value]);

  // arrows move between the pills (the usual keyboard rule of tabs)
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const index = tabs.findIndex((tab) => tab.id === value);
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = (event.key === "ArrowRight") !== rtl;
    const next = tabs[(index + (forward ? 1 : tabs.length - 1)) % tabs.length];
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    row.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div
        ref={row}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="-mx-1 flex snap-x [scrollbar-width:none] gap-1.5 overflow-x-auto overscroll-x-contain px-1 py-0.5 [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-tab={tab.id}
              id={`${baseId}-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                "focus-visible:ring-focus relative flex min-h-9 shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 max-lg:min-h-10",
                selected
                  ? "bg-text text-surface border-text"
                  : "border-border text-text-2 hover:text-text hover:border-brand-border",
              )}
            >
              {tab.label}
              {tab.marked ? (
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", selected ? "bg-surface" : "bg-brand")}
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-${value}`}
        className="flex min-w-0 flex-col gap-3"
      >
        {children}
      </div>
    </div>
  );
}
