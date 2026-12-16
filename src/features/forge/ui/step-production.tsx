"use client";

import { AlertTriangle, CheckCircle2, Clapperboard, Film, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { removeAsset, startForgeJob } from "../actions";
import { canProduce, complianceChecklist } from "../compliance";
import { textHash } from "../pacing";
import { ErrorText, isActive, JobStatus, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";
import { UploadButton } from "./upload-button";

const STEPS_ORDER = ["checking", "footage", "editing", "rendering", "mixing", "publishing", "done"] as const;

// Step 8: the footage that will really be shown (the user's own clips, each with its rights), the
// compliance checklist, then the automatic edit and render.
export function StepProduction({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.production");
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = data.jobs.forge_produce;
  const videos = data.assets.filter((asset) => asset.kind === "video");
  const music = data.assets.find((asset) => asset.id === data.audio.musicAssetId) ?? null;
  const narrationReady =
    !!data.approved &&
    !!data.narration &&
    data.approved.beats.every((beat) => data.narration!.sections.some((section) => section.beatId === beat.id && section.textHash === textHash(beat.text)));
  const checklist = complianceChecklist({
    scriptApproved: !!data.approved,
    narrationReady,
    assets: videos.map((asset) => ({ kind: asset.kind, rights: asset.rights, storageKey: asset.storageKey })),
    referenceKeys: data.references.flatMap((reference) => (reference.storageKey ? [reference.storageKey] : [])),
    musicRights: music?.rights ?? null,
  });
  const ready = canProduce(checklist);
  const totalS = data.narration ? data.narration.totalMs / 1000 + 0.6 : data.settings.durationS;
  const cost = Math.max(1, Math.ceil(totalS / 60)) * 2;
  const running = isActive(job) || data.production.status === "running";
  const currentStep = STEPS_ORDER.indexOf((data.production.step || "checking") as (typeof STEPS_ORDER)[number]);

  async function produce() {
    setBusy(true);
    setError(null);
    const result = await startForgeJob(data.project.id, "forge_produce");
    setBusy(false);
    if (!result.ok) setError(result.code);
    refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 content-start gap-5">
        <Panel
          title={t("footageTitle")}
          description={t("footageText")}
          actions={
            declared ? (
              <UploadButton projectId={data.project.id} role="asset" label={t("upload")} disabled={running} onDone={refresh} />
            ) : null
          }
        >
          <label className="bg-surface-2 flex items-start gap-3 rounded-xl p-3 text-sm">
            <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} className="mt-0.5 accent-[var(--brand)]" />
            <span className="text-text">{t("declaration")}</span>
          </label>
          {videos.length === 0 ? (
            <div className="border-border text-text-2 mt-4 flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center text-sm">
              <Film className="text-brand-text size-6" aria-hidden />
              {t("noFootage")}
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {videos.map((asset) => (
                <li key={asset.id} className="border-border overflow-hidden rounded-xl border">
                  <div className="bg-surface-2 aspect-video">
                    {asset.videoUrl ? <video src={`${asset.videoUrl}#t=0.5`} muted playsInline preload="metadata" controls className="size-full object-cover" /> : null}
                  </div>
                  <div className="flex items-start justify-between gap-2 p-2">
                    <div className="min-w-0">
                      <p className="text-text truncate text-xs font-semibold">{asset.title}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Pill tone={asset.rights === "owned" || asset.rights === "licensed" ? "success" : "danger"}>{t(`rights.${asset.rights}`)}</Pill>
                        {asset.analysis ? <Pill>{t("shots", { count: asset.analysis.shots.length })}</Pill> : null}
                      </div>
                    </div>
                    <SecondaryButton label={t("remove")} disabled={running} onClick={() => void removeAsset(asset.id).then(refresh)} className="min-h-7 px-1.5">
                      <Trash2 className="size-3.5" aria-hidden />
                    </SecondaryButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-text-3 mt-3 text-xs">{t("referenceRule")}</p>
        </Panel>

        {running || data.production.status === "failed" || data.production.status === "ready" ? (
          <Panel title={t("progressTitle")}>
            <JobStatus job={job} runningLabel={t(`stage.${STEPS_ORDER[Math.max(0, currentStep)]}`)} />
            <ol className="mt-4 grid gap-2 sm:grid-cols-3">
              {STEPS_ORDER.slice(0, -1).map((name, index) => (
                <li
                  key={name}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                    data.production.status === "ready" || index < currentStep ? "text-success" : index === currentStep && running ? "text-brand-text bg-surface-2 font-semibold" : "text-text-3",
                  )}
                >
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                  {t(`stage.${name}`)}
                </li>
              ))}
            </ol>
            {data.production.status === "ready" ? (
              <div className="mt-4 flex justify-end">
                <PrimaryButton onClick={() => go(9)}>{t("seeResult")}</PrimaryButton>
              </div>
            ) : null}
          </Panel>
        ) : null}
      </div>

      <aside className="grid content-start gap-5">
        <Panel title={t("checklistTitle")}>
          <ul className="grid gap-2">
            {checklist.map((item) => (
              <li key={item.id} className="flex items-start gap-2 text-sm">
                {item.ok ? (
                  <CheckCircle2 className="text-success mt-0.5 size-4 shrink-0" aria-hidden />
                ) : item.blocking ? (
                  <XCircle className="text-danger mt-0.5 size-4 shrink-0" aria-hidden />
                ) : (
                  <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" aria-hidden />
                )}
                <span className={item.ok ? "text-text" : "text-text-2"}>
                  {t(`checks.${item.id}`)}
                  <span className="sr-only">{item.ok ? t("ok") : t("missing")}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-text-3 mt-4 flex gap-2 text-xs">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            {t("noGuarantee")}
          </p>
        </Panel>
        <Panel>
          <p className="text-text-2 text-sm">{t("costLine", { credits: cost })}</p>
          <PrimaryButton busy={busy || running} disabled={!ready} onClick={() => void produce()} className="mt-3 w-full">
            <Clapperboard className="size-4" aria-hidden />
            {data.production.status === "ready" ? t("produceAgain") : t("produce")}
          </PrimaryButton>
          <ErrorText code={error ?? (data.production.status === "failed" ? data.production.errorCode : null)} />
        </Panel>
      </aside>
    </div>
  );
}
