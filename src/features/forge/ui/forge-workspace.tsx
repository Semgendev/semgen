"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";

import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";

import { saveStep } from "../actions";
import type { ForgeWorkspace as Data } from "../service";
import { isActive } from "./common";
import { StepAnalysis } from "./step-analysis";
import { StepAudio } from "./step-audio";
import { StepDirection } from "./step-direction";
import { StepExport } from "./step-export";
import { StepProduction } from "./step-production";
import { StepReferences } from "./step-references";
import { StepScript } from "./step-script";
import { StepSubtitles } from "./step-subtitles";
import { StepVoice } from "./step-voice";

const STEPS = ["references", "analysis", "direction", "script", "subtitles", "voice", "audio", "production", "export"] as const;

// Which steps are finished: drives the check marks of the step bar.
function completed(data: Data): boolean[] {
  return [
    data.references.length > 0,
    !!data.analysis,
    data.settings.niche.length > 0 || data.scripts.length > 0,
    !!data.approved,
    !!data.approved,
    !!data.narration && !!data.approved && data.narration.scriptVersionId === data.approved.versionId,
    !!data.audio.musicAssetId,
    data.production.status === "ready",
    !!data.outputProjectId,
  ];
}

// The ClipForge workspace: 9 steps, each saved as it goes. While a background job runs, the page
// reloads its data every few seconds (the user may leave and come back: nothing is lost).
export function ForgeWorkspace({ data }: { data: Data }) {
  const t = useTranslations("forge");
  const router = useRouter();
  const [step, setStep] = useState(Math.min(9, Math.max(1, data.step)));
  const [, startTransition] = useTransition();
  const done = completed(data);
  const running = Object.values(data.jobs).some((job) => isActive(job)) || data.production.status === "running";

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => startTransition(() => router.refresh()), 3000);
    return () => window.clearInterval(timer);
  }, [running, router]);

  const go = (next: number) => {
    const bounded = Math.min(9, Math.max(1, next));
    setStep(bounded);
    void saveStep(data.project.id, bounded);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const refresh = () => startTransition(() => router.refresh());
  const props = { data, go, refresh };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-24 sm:px-6 lg:px-8">
      <nav aria-label={t("stepsLabel")} className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ol className="flex min-w-max gap-1.5 sm:min-w-0 sm:flex-wrap lg:flex-nowrap">
          {STEPS.map((name, index) => {
            const number = index + 1;
            const current = number === step;
            return (
              <li key={name} className="lg:flex-1">
                <button
                  type="button"
                  onClick={() => go(number)}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "focus-visible:ring-focus flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-start text-sm transition-colors outline-none focus-visible:ring-2",
                    current
                      ? "border-brand bg-[color-mix(in_oklab,var(--brand)_10%,var(--surface))] text-text"
                      : "border-border bg-surface text-text-2 hover:border-brand-border hover:text-text",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      done[index] ? "bg-success text-on-brand" : current ? "bg-brand text-on-brand" : "bg-surface-2 text-text-2",
                    )}
                    aria-hidden
                  >
                    {done[index] ? <Check className="size-3.5" /> : number}
                  </span>
                  <span className="truncate font-medium">{t(`steps.${name}`)}</span>
                  {done[index] ? <span className="sr-only">{t("stepDone")}</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mb-5">
        <p className="text-brand-text text-xs font-semibold tracking-widest uppercase">
          {t("stepOf", { step, total: STEPS.length })}
        </p>
        <h1 className="font-heading text-text mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          {t(`steps.${STEPS[step - 1]!}`)}
        </h1>
        <p className="text-text-2 mt-1 max-w-3xl text-sm sm:text-base">{t(`intro.${STEPS[step - 1]!}`)}</p>
      </div>

      {step === 1 ? <StepReferences {...props} /> : null}
      {step === 2 ? <StepAnalysis {...props} /> : null}
      {step === 3 ? <StepDirection {...props} /> : null}
      {step === 4 ? <StepScript {...props} /> : null}
      {step === 5 ? <StepSubtitles {...props} /> : null}
      {step === 6 ? <StepVoice {...props} /> : null}
      {step === 7 ? <StepAudio {...props} /> : null}
      {step === 8 ? <StepProduction {...props} /> : null}
      {step === 9 ? <StepExport {...props} /> : null}
    </div>
  );
}

export type StepProps = { data: Data; go: (step: number) => void; refresh: () => void };
