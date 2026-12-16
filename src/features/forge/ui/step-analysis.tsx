"use client";

import { ArrowRight, Eye, Lightbulb, Music2, Sparkles, Target, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { formatTime, isActive, JobStatus, Panel, Pill, PrimaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

function List({ items, icon }: { items: readonly string[]; icon: ReactNode }) {
  if (items.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {items.map((item, index) => (
        <li key={index} className="text-text flex gap-2 text-sm">
          <span className="text-brand-text mt-0.5 shrink-0" aria-hidden>
            {icon}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Moments({ title, items }: { title: string; items: readonly { at: number; label: string; why: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="text-text-2 mb-2 text-xs font-semibold tracking-wider uppercase">{title}</h4>
      <ul className="grid gap-2">
        {items.map((moment, index) => (
          <li key={index} className="flex gap-3 text-sm">
            <span className="bg-surface-2 text-brand-text h-fit rounded-md px-1.5 py-0.5 font-mono text-xs tabular-nums">{formatTime(moment.at)}</span>
            <span className="min-w-0">
              <span className="text-text font-medium">{moment.label}</span>
              {moment.why ? <span className="text-text-2 block text-xs">{moment.why}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Step 2: what the AI understood — first all references together, then each one scene by scene.
export function StepAnalysis({ data, go }: StepProps) {
  const t = useTranslations("forge.analysis");
  const job = data.jobs.forge_analyze;
  const analysis = data.analysis;

  return (
    <div className="grid gap-5">
      <JobStatus job={job} runningLabel={t("running")} />
      {!analysis && !isActive(job) ? (
        <Panel>
          <p className="text-text-2 text-sm">{t("none")}</p>
          <div className="mt-4">
            <PrimaryButton onClick={() => go(1)}>{t("backToReferences")}</PrimaryButton>
          </div>
        </Panel>
      ) : null}

      {analysis ? (
        <Panel title={t("overviewTitle")}>
          <p className="text-text text-sm leading-relaxed sm:text-base">{analysis.overview}</p>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="text-text mb-2 flex items-center gap-2 text-sm font-semibold">
                <Zap className="text-brand-text size-4" aria-hidden />
                {t("openings")}
              </h3>
              <List items={analysis.strongestOpenings} icon="•" />
            </div>
            <div>
              <h3 className="text-text mb-2 flex items-center gap-2 text-sm font-semibold">
                <Target className="text-brand-text size-4" aria-hidden />
                {t("retention")}
              </h3>
              <List items={analysis.retentionOpportunities} icon="•" />
            </div>
            <div>
              <h3 className="text-text mb-2 flex items-center gap-2 text-sm font-semibold">
                <Eye className="text-brand-text size-4" aria-hidden />
                {t("patterns")}
              </h3>
              <List items={analysis.commonPatterns} icon="•" />
            </div>
            <div>
              <h3 className="text-text mb-2 flex items-center gap-2 text-sm font-semibold">
                <Music2 className="text-brand-text size-4" aria-hidden />
                {t("music")}
              </h3>
              <p className="text-text text-sm">{analysis.musicMood}</p>
            </div>
          </div>
          {analysis.angles.length > 0 ? (
            <div className="mt-6">
              <h3 className="text-text mb-3 flex items-center gap-2 text-sm font-semibold">
                <Lightbulb className="text-brand-text size-4" aria-hidden />
                {t("angles")}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {analysis.angles.map((angle, index) => (
                  <li key={index} className="bg-surface-2 rounded-xl p-3">
                    <p className="text-text text-sm font-semibold">{angle.title}</p>
                    <p className="text-text-2 mt-1 text-sm">{angle.pitch}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      ) : null}

      {data.references
        .filter((reference) => reference.analysis)
        .map((reference) => {
          const one = reference.analysis!;
          return (
            <Panel
              key={reference.id}
              title={t("referenceTitle", { number: reference.position + 1 })}
              description={reference.title ?? undefined}
              actions={
                <>
                  {one.hasSpeech ? <Pill tone="brand">{t("speech", { language: (one.speechLanguage ?? "?").toUpperCase() })}</Pill> : <Pill>{t("noSpeech")}</Pill>}
                  {reference.metadata.durationS ? <Pill>{formatTime(reference.metadata.durationS)}</Pill> : null}
                </>
              }
            >
              <p className="text-text text-sm leading-relaxed">{one.summary}</p>

              {reference.frames.length > 0 ? (
                <div className="-mx-1 mt-4 overflow-x-auto pb-2">
                  <ol className="flex gap-2 px-1" aria-label={t("timeline")}>
                    {reference.frames.map((frame, index) => (
                      <li key={index} className="w-20 shrink-0 sm:w-24">
                        <div className="bg-surface-2 aspect-[9/16] overflow-hidden rounded-lg">
                          {frame.url ? (
                            // eslint-disable-next-line @next/next/no-img-element -- signed storage link
                            <img src={frame.url} alt={t("frameAt", { time: formatTime(frame.at) })} loading="lazy" className="size-full object-cover" />
                          ) : null}
                        </div>
                        <p className="text-text-2 mt-1 text-center font-mono text-[11px] tabular-nums">{formatTime(frame.at)}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {one.stages.length > 0 ? (
                <div className="mt-5">
                  <h3 className="text-text mb-2 text-sm font-semibold">{t("stages")}</h3>
                  <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {one.stages.map((stage, index) => (
                      <li key={index} className="border-border rounded-xl border p-3">
                        <p className="text-brand-text text-xs font-semibold tracking-wider uppercase">
                          {index + 1}. {stage.name}
                        </p>
                        <p className="text-text-2 font-mono text-xs tabular-nums">
                          {formatTime(stage.start)}–{formatTime(stage.end)}
                        </p>
                        <ul className="text-text mt-2 grid gap-1 text-xs">
                          {stage.details.map((detail, k) => (
                            <li key={k}>• {detail}</li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {one.scenes.length > 0 ? (
                <details className="mt-5">
                  <summary className="text-text cursor-pointer text-sm font-semibold">{t("scenes", { count: one.scenes.length })}</summary>
                  <ol className="mt-3 grid gap-2">
                    {one.scenes.map((scene, index) => (
                      <li key={index} className="bg-surface-2 rounded-xl p-3 text-sm">
                        <span className="text-brand-text me-2 font-mono text-xs tabular-nums">
                          {formatTime(scene.start)}–{formatTime(scene.end)}
                        </span>
                        <span className="text-text">{scene.description}</span>
                        {scene.actions.length > 0 || scene.camera ? (
                          <span className="text-text-2 mt-1 block text-xs">
                            {[...scene.actions, scene.camera, scene.emotion].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}

              <div className="mt-5 grid gap-5 md:grid-cols-3">
                <Moments title={t("satisfying")} items={one.satisfyingMoments} />
                <Moments title={t("hooks")} items={one.hookOpportunities} />
                <Moments title={t("keyMoments")} items={one.keyMoments} />
              </div>
              {one.retentionMechanisms.length > 0 || one.storytellingAngles.length > 0 ? (
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  <div>
                    <h4 className="text-text-2 mb-2 text-xs font-semibold tracking-wider uppercase">{t("mechanisms")}</h4>
                    <List items={one.retentionMechanisms} icon={<Sparkles className="size-3.5" />} />
                  </div>
                  <div>
                    <h4 className="text-text-2 mb-2 text-xs font-semibold tracking-wider uppercase">{t("referenceAngles")}</h4>
                    <List items={one.storytellingAngles} icon={<Lightbulb className="size-3.5" />} />
                  </div>
                </div>
              ) : null}
            </Panel>
          );
        })}

      {analysis ? (
        <div className="flex justify-end">
          <PrimaryButton onClick={() => go(3)}>
            {t("next")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </PrimaryButton>
        </div>
      ) : null}
    </div>
  );
}
