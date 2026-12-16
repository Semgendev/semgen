"use client";

import { ArrowRight, Film, Link2, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { addReferenceLink, removeReference, startForgeJob } from "../actions";
import { classifyLink } from "../links";
import { ErrorText, fieldClass, formatTime, isActive, JobStatus, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";
import { UploadButton } from "./upload-button";

const MAX_REFERENCES = 4;

// Step 1: 1 to 4 references (YouTube, TikTok, or a file). They are studied, never reused as footage.
export function StepReferences({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.references");
  const tf = useTranslations("forge");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = data.jobs.forge_analyze;
  const full = data.references.length >= MAX_REFERENCES;
  const analysing = isActive(job);

  async function add() {
    if (!classifyLink(url)) {
      setError("unsupported_link");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await addReferenceLink(data.project.id, url);
    setBusy(false);
    if (!result.ok) setError(result.code);
    else setUrl("");
    refresh();
  }

  async function analyse() {
    setBusy(true);
    setError(null);
    const result = await startForgeJob(data.project.id, "forge_analyze");
    setBusy(false);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    refresh();
    go(2);
  }

  return (
    <div className="grid gap-5">
      <Panel title={t("addTitle")} description={t("addText", { max: MAX_REFERENCES })}>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <label className="sr-only" htmlFor="forge-ref-url">
            {t("linkLabel")}
          </label>
          <div className="relative flex-1">
            <Link2 className="text-text-3 pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" aria-hidden />
            <input
              id="forge-ref-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://www.tiktok.com/@… · https://youtube.com/shorts/…"
              inputMode="url"
              disabled={full || analysing}
              className={`${fieldClass} ps-9`}
            />
          </div>
          <PrimaryButton busy={busy} disabled={full || analysing || url.trim() === ""} onClick={() => void add()}>
            <Plus className="size-4" aria-hidden />
            {t("addLink")}
          </PrimaryButton>
          <UploadButton projectId={data.project.id} role="reference" label={t("upload")} disabled={full || analysing} onDone={refresh} />
        </form>
        <ErrorText code={error} />
        <p className="text-text-3 mt-3 text-xs">{t("rightsNote")}</p>
      </Panel>

      {data.references.length === 0 ? (
        <div className="border-border text-text-2 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
          <span className="bg-surface-2 flex size-12 items-center justify-center rounded-2xl">
            <Film className="text-brand-text size-6" aria-hidden />
          </span>
          <p className="text-text font-medium">{t("emptyTitle")}</p>
          <p className="max-w-md text-sm">{t("emptyText")}</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.references.map((reference) => (
            <li key={reference.id} className="border-border bg-surface flex gap-3 overflow-hidden rounded-2xl border p-3">
              <div className="bg-surface-2 relative aspect-[9/16] w-24 shrink-0 overflow-hidden rounded-xl">
                {reference.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a remote picture from the platform's oEmbed
                  <img src={reference.thumbnailUrl} alt="" className="size-full object-cover" />
                ) : reference.frames[0]?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage link
                  <img src={reference.frames[0].url} alt="" className="size-full object-cover" />
                ) : reference.videoUrl ? (
                  <video src={`${reference.videoUrl}#t=0.5`} muted playsInline preload="metadata" className="size-full object-cover" aria-hidden />
                ) : (
                  <Film className="text-text-3 absolute inset-0 m-auto size-6" aria-hidden />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-text line-clamp-2 text-sm font-semibold">{reference.title ?? t("untitled")}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Pill>{t(`source.${reference.source}`)}</Pill>
                  {reference.metadata.durationS ? <Pill>{formatTime(reference.metadata.durationS)}</Pill> : null}
                  {reference.metadata.width && reference.metadata.height ? (
                    <Pill>
                      {reference.metadata.width}×{reference.metadata.height}
                    </Pill>
                  ) : null}
                  {reference.analysis?.speechLanguage ? <Pill>{reference.analysis.speechLanguage.toUpperCase()}</Pill> : null}
                </div>
                <div>
                  <Pill tone={reference.status === "done" ? "success" : reference.status === "failed" ? "danger" : reference.status === "analyzing" ? "brand" : "neutral"}>
                    {t(`status.${reference.status}`)}
                  </Pill>
                </div>
                {reference.status === "failed" && reference.errorCode ? <ErrorText code={reference.errorCode} /> : null}
                <div className="mt-auto flex justify-end">
                  <SecondaryButton
                    label={t("remove")}
                    disabled={analysing}
                    onClick={() => void removeReference(reference.id).then(refresh)}
                    className="min-h-8 px-2"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </SecondaryButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <JobStatus job={job} runningLabel={tf("analysis.running")} />
      <div className="flex flex-wrap justify-end gap-2">
        {data.analysis ? (
          <SecondaryButton onClick={() => go(2)}>
            {t("seeReport")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </SecondaryButton>
        ) : null}
        <PrimaryButton busy={busy || analysing} disabled={data.references.length === 0} onClick={() => void analyse()}>
          {data.analysis ? t("reanalyse") : t("analyse", { count: data.references.length })}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </PrimaryButton>
      </div>
    </div>
  );
}
