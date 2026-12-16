"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { ForgeWorkspace } from "../service";

export type Job = ForgeWorkspace["jobs"][string];

export function isActive(job: Job | undefined): boolean {
  return !!job && (job.status === "queued" || job.status === "running");
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-border bg-surface rounded-2xl border p-4 shadow-sm sm:p-6", className)}>
      {title || actions ? (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="font-heading text-text text-lg font-bold tracking-tight">{title}</h2> : null}
            {description ? <p className="text-text-2 mt-1 text-sm">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "success" | "warning" | "danger" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-surface-2 text-text-2",
        tone === "brand" && "bg-[color-mix(in_oklab,var(--brand)_14%,transparent)] text-brand-text",
        tone === "success" && "bg-[color-mix(in_oklab,var(--success)_15%,transparent)] text-success",
        tone === "warning" && "bg-[color-mix(in_oklab,var(--warning)_18%,transparent)] text-warning",
        tone === "danger" && "bg-[color-mix(in_oklab,var(--danger)_14%,transparent)] text-danger",
      )}
    >
      {children}
    </span>
  );
}

// The state of a background job: progress while it runs, its error when it failed.
export function JobStatus({ job, runningLabel }: { job: Job | undefined; runningLabel: string }) {
  const t = useTranslations("forge.errors");
  if (!job) return null;
  if (isActive(job)) {
    return (
      <div role="status" className="bg-surface-2 flex items-center gap-3 rounded-xl px-4 py-3">
        <Loader2 className="text-brand-text size-5 animate-spin" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-text text-sm font-medium">{runningLabel}</p>
          <div className="bg-border mt-2 h-1.5 overflow-hidden rounded-full" aria-hidden>
            <div className="bg-brand h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(4, job.progress)}%` }} />
          </div>
        </div>
        <span className="text-text-2 text-sm tabular-nums">{job.progress}%</span>
      </div>
    );
  }
  if (job.status === "failed") {
    const code = job.error_code ?? "unknown";
    return (
      <p role="alert" className="text-danger flex items-start gap-2 rounded-xl bg-[color-mix(in_oklab,var(--danger)_8%,transparent)] px-4 py-3 text-sm">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t.has(code) ? t(code) : t("unknown")}
      </p>
    );
  }
  return null;
}

export function ErrorText({ code }: { code: string | null }) {
  const t = useTranslations("forge.errors");
  if (!code) return null;
  return (
    <p role="alert" className="text-danger mt-2 flex items-center gap-2 text-sm">
      <AlertCircle className="size-4 shrink-0" aria-hidden />
      {t.has(code) ? t(code) : t("unknown")}
    </p>
  );
}

export function Done({ children }: { children: ReactNode }) {
  return (
    <p className="text-success flex items-center gap-2 text-sm font-medium">
      <CheckCircle2 className="size-4" aria-hidden />
      {children}
    </p>
  );
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const fieldClass =
  "border-border bg-bg text-text placeholder:text-text-3 focus-visible:ring-focus w-full rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2";

export function Chip({
  selected,
  onClick,
  children,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "focus-visible:ring-focus rounded-full border px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
        selected
          ? "border-brand bg-brand text-on-brand"
          : "border-border bg-surface text-text-2 hover:border-brand-border hover:text-text",
      )}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  busy,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        "bg-brand text-on-brand focus-visible:ring-focus inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-[0_6px_18px_-8px_var(--brand)] transition-[transform,opacity] outline-none hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  className,
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "border-border bg-surface text-text hover:border-brand-border focus-visible:ring-focus inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
    >
      {children}
    </button>
  );
}
