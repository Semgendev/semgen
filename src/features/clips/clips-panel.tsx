"use client";

import { AlertCircle, CheckCircle2, Film, Loader2, Scissors } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";

import type { Clipping } from "./plan";

const STEPS = ["downloading", "transcribing", "choosing", "cutting"] as const;

function clock(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// The page of a clipping request: where it stands (refreshed every few seconds while it works),
// then the clips, each an ordinary project to open, edit and export.
export function ClipsPanel({
  clipping,
  job,
  previews,
}: {
  clipping: Clipping;
  job: { status: string; progress: number; error_code: string | null } | null;
  previews: Readonly<Record<string, string>>;
}) {
  const t = useTranslations("clips");
  const router = useRouter();
  const working = clipping.step !== "ready" && clipping.step !== "failed";

  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [working, router]);

  const current = STEPS.indexOf(clipping.step as (typeof STEPS)[number]);
  const errorCode = job?.error_code ?? "unknown";
  const knownErrors = [
    "unsupported_link",
    "not_public",
    "youtube_blocked",
    "too_large",
    "too_long",
    "no_audio",
    "no_speech",
    "not_a_video",
    "insufficient_credits",
  ];

  return (
    <section className="flex flex-col gap-6" aria-labelledby="clips-title">
      <header className="flex flex-col gap-1">
        <h1 id="clips-title" className="flex items-center gap-2 text-2xl font-bold">
          <Scissors className="text-brand size-6" aria-hidden="true" />
          {t("pageTitle", { count: clipping.count })}
        </h1>
        <p className="text-text-2 text-sm break-all">{clipping.url}</p>
      </header>

      {working ? (
        <div className="bg-surface border-border flex flex-col gap-4 rounded-xl border p-4">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={job?.progress ?? 0}
            aria-label={t("progress")}
            className="bg-surface-2 h-2 overflow-hidden rounded-full"
          >
            <div
              className="bg-brand h-full rounded-full transition-[width] duration-700"
              style={{ width: `${Math.max(4, job?.progress ?? 0)}%` }}
            />
          </div>
          <ol className="flex flex-col gap-2">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-2 text-sm">
                {index < current ? (
                  <CheckCircle2 className="text-success size-4" aria-hidden="true" />
                ) : index === current ? (
                  <Loader2 className="text-brand size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <span className="border-border size-4 rounded-full border" aria-hidden="true" />
                )}
                <span className={index === current ? "text-text font-medium" : "text-text-2"}>
                  {t(`steps.${step}`)}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-text-2 text-sm">{t("waitHelp")}</p>
        </div>
      ) : null}

      {clipping.step === "failed" ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(`errors.${knownErrors.includes(errorCode) ? errorCode : "unknown"}`)}
        </p>
      ) : null}

      {clipping.clips.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {clipping.clips.map((clip, index) => (
            <li
              key={clip.projectId}
              className="bg-surface border-border hover:border-brand-border overflow-hidden rounded-xl border transition-colors"
            >
              <Link
                href={`/projects/${clip.projectId}`}
                className="focus-visible:ring-ring flex flex-col focus-visible:ring-2 focus-visible:outline-none"
              >
                <div className="bg-surface-2 relative flex aspect-[9/16] items-center justify-center">
                  {previews[clip.projectId] ? (
                    <video
                      src={`${previews[clip.projectId]}#t=0.5`}
                      preload="metadata"
                      muted
                      playsInline
                      aria-hidden
                      className="absolute inset-0 size-full object-cover"
                    />
                  ) : (
                    <Film className="text-text-3 size-8" aria-hidden="true" />
                  )}
                  <span className="bg-background/80 absolute start-2 top-2 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                    #{index + 1} · {clock(clip.end - clip.start)}
                  </span>
                </div>
                <span className="line-clamp-2 p-2 text-sm font-medium">{clip.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {clipping.step === "ready" || clipping.step === "failed" ? (
        <Link href="/projects/new?mode=clips" className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          {t("again")}
        </Link>
      ) : null}
    </section>
  );
}
