"use client";

import { ArrowRight, Check, Gauge, PenLine, RefreshCw, Save, Sparkles, Wand2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";

import { approveScript, saveScriptEdit, startForgeJob, unapproveScript } from "../actions";
import { countWords, estimateSeconds, wordBudget } from "../pacing";
import type { RewriteMode } from "../prompts";
import type { Beat, ScriptVersion } from "../schemas";
import { Done, ErrorText, fieldClass, isActive, JobStatus, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

const QUICK_MODES: RewriteMode[] = ["hook", "shorter", "longer", "emotional", "suspense", "conversational", "pacing", "regenerate"];

function average(version: ScriptVersion | undefined): number | null {
  const scores = version?.evaluation?.scores ?? [];
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((sum, one) => sum + one.score, 0) / scores.length) * 10) / 10;
}

// Step 4: the script — written by the AI from the analysis, graded on named criteria, rewritten on
// demand, edited by hand, and approved explicitly before anything is narrated or produced.
export function StepScript({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.script");
  const locale = useLocale();
  const job = data.jobs.forge_script;
  const busyJob = isActive(job);
  const [versionId, setVersionId] = useState<string | null>(data.approved?.versionId ?? data.scripts[0]?.id ?? null);
  const version = data.scripts.find((one) => one.id === versionId) ?? data.scripts[0];
  const [beats, setBeats] = useState<Beat[]>(version?.beats ?? []);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState("");
  const [customText, setCustomText] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestId = data.scripts[0]?.id;

  // a new version from the AI becomes the one shown; another version shown → its text
  const [seenLatest, setSeenLatest] = useState(latestId);
  if (seenLatest !== latestId) {
    setSeenLatest(latestId);
    if (latestId && !dirty) setVersionId(latestId);
  }
  const [seenVersion, setSeenVersion] = useState(version?.id);
  if (seenVersion !== version?.id) {
    setSeenVersion(version?.id);
    if (!dirty) setBeats(version?.beats ?? []);
  }

  const budget = wordBudget(data.settings.durationS, data.settings.language, data.voice.speed);
  const words = useMemo(() => beats.reduce((sum, beat) => sum + countWords(beat.text), 0), [beats]);
  const seconds = estimateSeconds(beats, data.settings.language, data.voice.speed);
  const approvedHere = !!data.approved && data.approved.versionId === version?.id && !dirty;
  const explainIn = locale === "fr" ? "French" : "English";

  async function run(options: Record<string, unknown>, tag: string) {
    setBusy(tag);
    setError(null);
    const result = await startForgeJob(data.project.id, "forge_script", { explainIn, ...options });
    setBusy(null);
    if (!result.ok) setError(result.code);
    else setDirty(false);
    refresh();
  }

  async function saveEdits(): Promise<string | null> {
    if (!version) return null;
    setBusy("save");
    setError(null);
    const result = await saveScriptEdit(data.project.id, version.id, beats);
    setBusy(null);
    if (!result.ok) {
      setError(result.code);
      return null;
    }
    setDirty(false);
    setVersionId(result.data.versionId);
    refresh();
    return result.data.versionId;
  }

  async function approve() {
    let id = version?.id ?? null;
    if (dirty) id = await saveEdits();
    if (!id) return;
    setBusy("approve");
    const result = await approveScript(data.project.id, id);
    setBusy(null);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    refresh();
    go(5);
  }

  const editBeat = (index: number, text: string) => {
    setBeats((current) => current.map((beat, k) => (k === index ? { ...beat, text } : beat)));
    setDirty(true);
  };

  if (data.scripts.length === 0) {
    return (
      <div className="grid gap-5">
        <Panel title={t("startTitle")} description={t("startText", { seconds: data.settings.durationS, words: budget.target })}>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton busy={busy === "draft" || busyJob} onClick={() => void run({ mode: "draft" }, "draft")}>
              <Wand2 className="size-4" aria-hidden />
              {t("generate")}
            </PrimaryButton>
            <SecondaryButton onClick={() => setShowCustom((open) => !open)}>
              <PenLine className="size-4" aria-hidden />
              {t("ownText")}
            </SecondaryButton>
          </div>
          {!data.analysis ? <p className="text-text-2 mt-3 text-sm">{t("noAnalysisHint")}</p> : null}
        </Panel>
        {showCustom ? <CustomText value={customText} onChange={setCustomText} busy={busy === "custom" || busyJob} onUse={() => void run({ mode: "custom", customText }, "custom")} /> : null}
        <JobStatus job={job} runningLabel={t("writing")} />
        <ErrorText code={error} />
      </div>
    );
  }

  const score = average(version);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 content-start gap-5">
        <JobStatus job={job} runningLabel={t("writing")} />
        <Panel
          title={version?.title || t("untitled")}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <Pill tone={Math.abs(seconds - data.settings.durationS) <= data.settings.durationS * 0.12 ? "success" : "warning"}>
                {t("length", { words, seconds: Math.round(seconds), target: data.settings.durationS })}
              </Pill>
              <Pill>{t("budget", { min: budget.min, max: budget.max })}</Pill>
              {approvedHere ? <Pill tone="success">{t("approved")}</Pill> : null}
              {dirty ? <Pill tone="warning">{t("unsaved")}</Pill> : null}
            </span>
          }
          actions={
            <label className="flex items-center gap-2 text-sm">
              <span className="text-text-2">{t("version")}</span>
              <select
                value={version?.id}
                onChange={(event) => {
                  setDirty(false);
                  setVersionId(event.target.value);
                }}
                className={`${fieldClass} w-auto py-1.5`}
              >
                {data.scripts.map((one, index) => (
                  <option key={one.id} value={one.id}>
                    {`${data.scripts.length - index}. ${t(`origins.${one.origin}`)}${average(one) !== null ? ` — ${average(one)}/10` : ""}`}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          <ol className="grid gap-3">
            {beats.map((beat, index) => (
              <li key={beat.id} className="border-border rounded-xl border p-3 focus-within:border-[var(--brand-border)]">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <Pill tone={beat.purpose === "hook" || beat.purpose === "payoff" ? "brand" : "neutral"}>{t(`purposes.${beat.purpose}`)}</Pill>
                  <button
                    type="button"
                    disabled={busyJob || dirty}
                    onClick={() => void run({ mode: "beat", baseVersionId: version?.id, note: `Beat id: ${beat.id}. ${note || "Make it stronger and more natural."}` }, `beat-${beat.id}`)}
                    className="text-brand-text focus-visible:ring-focus inline-flex items-center gap-1 rounded-md text-xs font-medium outline-none hover:underline focus-visible:ring-2 disabled:opacity-40"
                  >
                    <RefreshCw className="size-3.5" aria-hidden />
                    {t("rewriteBeat")}
                  </button>
                </div>
                <label className="sr-only" htmlFor={`beat-${beat.id}`}>
                  {t("beatLabel", { number: index + 1 })}
                </label>
                <textarea
                  id={`beat-${beat.id}`}
                  value={beat.text}
                  rows={Math.max(2, Math.ceil(beat.text.length / 70))}
                  onChange={(event) => editBeat(index, event.target.value)}
                  className="text-text w-full resize-y bg-transparent text-[15px] leading-relaxed outline-none"
                />
                {beat.visual ? <p className="text-text-3 mt-1 text-xs">🎬 {beat.visual}</p> : null}
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {dirty ? (
              <SecondaryButton onClick={() => void saveEdits()} disabled={busy !== null}>
                <Save className="size-4" aria-hidden />
                {t("saveEdits")}
              </SecondaryButton>
            ) : null}
            {!dirty && version && !version.evaluation ? (
              <SecondaryButton disabled={busyJob} onClick={() => void run({ mode: "grade", baseVersionId: version.id }, "grade")}>
                <Gauge className="size-4" aria-hidden />
                {t("grade")}
              </SecondaryButton>
            ) : null}
            {approvedHere ? (
              <SecondaryButton onClick={() => void unapproveScript(data.project.id).then(refresh)}>{t("unapprove")}</SecondaryButton>
            ) : null}
            <PrimaryButton busy={busy === "approve" || busy === "save"} disabled={busyJob || beats.some((beat) => !beat.text.trim())} onClick={() => void approve()}>
              <Check className="size-4" aria-hidden />
              {approvedHere ? t("continue") : t("approve")}
              {approvedHere ? <ArrowRight className="size-4 rtl:rotate-180" aria-hidden /> : null}
            </PrimaryButton>
          </div>
          <ErrorText code={error} />
        </Panel>

        {version && version.hookAlternatives.length > 0 ? (
          <Panel title={t("hooksTitle")} description={t("hooksText")}>
            <ul className="grid gap-2">
              {version.hookAlternatives.map((hook, index) => (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => {
                      const at = Math.max(0, beats.findIndex((beat) => beat.purpose === "hook"));
                      editBeat(at, hook);
                    }}
                    className="border-border hover:border-brand-border focus-visible:ring-focus text-text w-full rounded-xl border px-3 py-2 text-start text-sm outline-none focus-visible:ring-2"
                  >
                    {hook}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </div>

      <aside className="grid content-start gap-5">
        <Panel title={t("rewriteTitle")}>
          <label className="text-text-2 mb-1 block text-xs" htmlFor="forge-note">
            {t("noteLabel")}
          </label>
          <textarea id="forge-note" value={note} maxLength={1200} rows={3} onChange={(event) => setNote(event.target.value)} placeholder={t("notePlaceholder")} className={fieldClass} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {QUICK_MODES.map((mode) => (
              <SecondaryButton
                key={mode}
                disabled={busyJob || dirty}
                onClick={() => void run({ mode, baseVersionId: version?.id, note }, mode)}
                className={cn("text-xs", mode === "regenerate" && "col-span-2")}
              >
                {mode === "regenerate" ? <Sparkles className="size-3.5" aria-hidden /> : null}
                {t(`modes.${mode}`)}
              </SecondaryButton>
            ))}
            <SecondaryButton disabled={busyJob || dirty || !note.trim()} onClick={() => void run({ mode: "tone", baseVersionId: version?.id, note }, "tone")} className="col-span-2 text-xs">
              {t("modes.tone")}
            </SecondaryButton>
          </div>
          {dirty ? <p className="text-text-3 mt-2 text-xs">{t("saveFirst")}</p> : null}
          <button type="button" onClick={() => setShowCustom((open) => !open)} className="text-brand-text mt-4 text-sm font-medium hover:underline">
            {t("ownText")}
          </button>
        </Panel>
        {showCustom ? <CustomText value={customText} onChange={setCustomText} busy={busy === "custom" || busyJob} onUse={() => void run({ mode: "custom", customText }, "custom")} /> : null}

        <Panel title={t("scoreTitle")} description={t("scoreText")}>
          {version?.evaluation ? (
            <div className="grid gap-3">
              <p className="text-text text-3xl font-bold tabular-nums">
                {score}
                <span className="text-text-3 text-base font-medium">/10</span>
              </p>
              <ul className="grid gap-3">
                {version.evaluation.scores.map((one) => (
                  <li key={one.criterion}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-text font-medium">{t(`criteria.${one.criterion}`)}</span>
                      <span className="text-text-2 tabular-nums">{one.score}</span>
                    </div>
                    <div className="bg-surface-2 mt-1 h-1.5 overflow-hidden rounded-full" aria-hidden>
                      <div
                        className={cn("h-full rounded-full", one.score >= 8 ? "bg-success" : one.score >= 6 ? "bg-brand" : "bg-warning")}
                        style={{ width: `${one.score * 10}%` }}
                      />
                    </div>
                    <p className="text-text-2 mt-1 text-xs">{one.explanation}</p>
                  </li>
                ))}
              </ul>
              {version.evaluation.improvements.length > 0 ? (
                <div>
                  <p className="text-text text-sm font-semibold">{t("improvements")}</p>
                  <ul className="text-text-2 mt-1 grid gap-1 text-xs">
                    {version.evaluation.improvements.map((item, index) => (
                      <li key={index}>• {item}</li>
                    ))}
                  </ul>
                  <SecondaryButton disabled={busyJob || dirty} onClick={() => void run({ mode: "improve", baseVersionId: version.id }, "improve")} className="mt-3 w-full text-xs">
                    <Wand2 className="size-3.5" aria-hidden />
                    {t("modes.improve")}
                  </SecondaryButton>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-text-2 text-sm">{t("noScore")}</p>
          )}
          <p className="text-text-3 mt-4 text-xs">{t("noPromise")}</p>
        </Panel>
        {approvedHere ? <Done>{t("approvedNote")}</Done> : null}
      </aside>
    </div>
  );
}

function CustomText({ value, onChange, onUse, busy }: { value: string; onChange: (value: string) => void; onUse: () => void; busy: boolean }) {
  const t = useTranslations("forge.script");
  return (
    <Panel title={t("ownTitle")} description={t("ownHelp")}>
      <textarea value={value} maxLength={8000} rows={8} onChange={(event) => onChange(event.target.value)} className={fieldClass} placeholder={t("ownPlaceholder")} />
      <div className="mt-3 flex justify-end">
        <PrimaryButton busy={busy} disabled={value.trim().length < 20} onClick={onUse}>
          {t("useOwn")}
        </PrimaryButton>
      </div>
    </Panel>
  );
}
