"use client";

import { Headphones, Scissors, Sparkles, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { usePlayerControls } from "@/features/projects/player";
import type { TranscriptWord } from "@/features/transcription/types";

import { AccordionSection } from "../captions/accordion-section";
import { AUTO_CUT_KINDS, PACES, type Pace } from "./detect";
import {
  SOUND_DESIGN_ENABLED,
  TEXT_MOTIONS,
  TRANSITION_MODES,
  ZOOM_MODES,
  type EditCut,
  type EditPlan,
} from "./plan";
import {
  analyze,
  cutId,
  formatClock,
  magicEdit,
  summarize,
  toggleCut,
  toggleKind,
} from "./plan-ops";

// The cuts shown before "show all" (a long video can have hundreds).
const LIST_STEP = 40;
// "listen" starts this long before the cut, to hear the join
const LISTEN_BEFORE_MS = 1500;

type WordTiming = Pick<TranscriptWord, "text" | "start" | "end">;

// The "Edit" tab: the automatic cuts (each one can be turned off), the zoom, the transitions, the
// sound design and the motion of the texts. Every change shows at once on the video.
export function EditPanel({
  plan,
  onChange,
  words,
  durationMs,
  saveState,
  onMagicWithoutText,
}: {
  plan: EditPlan;
  onChange: (plan: EditPlan) => void;
  // the words of the original transcript (the cuts are found on them)
  words: WordTiming[];
  durationMs: number;
  saveState: "idle" | "saving" | "saved" | "error";
  // no transcript yet: the one-click edit starts the transcription, then edits when the text is
  // there (null while that is under way); without it, the button waits for the text
  onMagicWithoutText?: (() => void) | null;
}) {
  const t = useTranslations("edit");
  const player = usePlayerControls();
  const [shown, setShown] = useState(LIST_STEP);
  const summary = useMemo(() => summarize(plan, durationMs), [plan, durationMs]);
  const analyzed = plan.analyzed || plan.cuts.length > 0;
  const canAnalyze = words.length > 0 && durationMs > 0;
  const magicFirstTranscribes = !canAnalyze && onMagicWithoutText !== undefined;

  function listen(cut: EditCut) {
    player.seek(Math.max(0, cut.start - LISTEN_BEFORE_MS), true);
  }

  const seconds = (ms: number) => t("seconds", { value: (ms / 1000).toFixed(1) });

  return (
    <div className="flex flex-col gap-3">
      {/* one click does everything; each part can then be changed below */}
      <div className="border-brand-border bg-brand/5 flex flex-col gap-3 rounded-2xl border p-4">
        <div className="flex items-start gap-3">
          <Sparkles className="text-brand mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 className="text-text text-base font-semibold">{t("magicTitle")}</h2>
            <p className="text-text-2 text-sm">{t("magicHelp")}</p>
          </div>
        </div>
        <Button
          type="button"
          disabled={magicFirstTranscribes ? !onMagicWithoutText : !canAnalyze}
          onClick={() =>
            magicFirstTranscribes
              ? onMagicWithoutText?.()
              : onChange(magicEdit(plan, words, durationMs))
          }
          className="min-h-11"
        >
          <Wand2 className="size-4" aria-hidden="true" />
          {magicFirstTranscribes && !onMagicWithoutText ? t("magicWaiting") : t("magicButton")}
        </Button>
        {!canAnalyze ? (
          <p className="text-text-3 text-xs">
            {magicFirstTranscribes ? t("magicTranscribesFirst") : t("needsText")}
          </p>
        ) : null}
        <p aria-live="polite" className="text-text-3 min-h-4 text-xs">
          {saveState === "saving"
            ? t("saving")
            : saveState === "saved"
              ? t("saved")
              : saveState === "error"
                ? t("saveFailed")
                : ""}
        </p>
      </div>

      <AccordionSection
        title={t("cutsTitle")}
        summary={
          !analyzed
            ? t("notAnalyzed")
            : plan.cuts.length === 0
              ? t("noCutsNeeded")
              : t("cutsSummary", { count: summary.on, saved: seconds(summary.savedMs) })
        }
        help={t("cutsHelp")}
        defaultOpen
      >
        <div className="flex flex-col gap-4">
          <ChoiceGroup label={t("paceTitle")}>
            {PACES.map((pace) => (
              <Choice
                key={pace}
                chosen={plan.pace === pace}
                onClick={() =>
                  onChange(
                    analyzed && canAnalyze
                      ? analyze(plan, words, durationMs, pace)
                      : { ...plan, pace: pace as Pace },
                  )
                }
              >
                {t(`paces.${pace}`)}
              </Choice>
            ))}
          </ChoiceGroup>
          <Button
            type="button"
            variant="outline"
            disabled={!canAnalyze}
            onClick={() => onChange(analyze(plan, words, durationMs, plan.pace))}
            className="min-h-11"
          >
            <Scissors className="size-4" aria-hidden="true" />
            {analyzed ? t("analyzeAgain") : t("analyze")}
          </Button>

          {analyzed ? (
            <>
              <p className="text-text-2 text-sm">
                {t("durationLine", {
                  before: formatClock(durationMs),
                  after: formatClock(summary.outputMs),
                  saved: seconds(summary.savedMs),
                })}
              </p>
              <ul className="flex flex-col gap-2">
                {[...AUTO_CUT_KINDS, "manual" as const]
                  .filter((kind) => summary.byKind[kind].total > 0)
                  .map((kind) => {
                    const { on, total } = summary.byKind[kind];
                    return (
                      <li key={kind}>
                        <Toggle
                          checked={on > 0}
                          onChange={(next) => onChange(toggleKind(plan, kind, next))}
                          label={t(`kinds.${kind}`)}
                          detail={t("kindCount", { on, total })}
                        />
                      </li>
                    );
                  })}
              </ul>

              <div className="flex flex-col gap-1">
                <h4 className="text-text-2 text-xs font-semibold tracking-wide uppercase">
                  {t("listTitle")}
                </h4>
                <ul className="divide-border flex flex-col divide-y">
                  {plan.cuts.slice(0, shown).map((cut) => {
                    const id = cutId(cut);
                    return (
                      <li key={id} className="flex items-center gap-2 py-1.5">
                        <input
                          type="checkbox"
                          checked={cut.on}
                          onChange={(event) => onChange(toggleCut(plan, id, event.target.checked))}
                          aria-label={t("cutToggle", {
                            kind: t(`kinds.${cut.kind}`),
                            at: formatClock(cut.start),
                          })}
                          className="accent-brand size-5 shrink-0 cursor-pointer"
                        />
                        <span
                          className={cn(
                            "min-w-0 flex-1 text-sm",
                            cut.on ? "text-text" : "text-text-3 line-through",
                          )}
                        >
                          <span className="font-medium">{t(`kinds.${cut.kind}`)}</span>{" "}
                          <span className="text-text-3 tabular-nums">
                            {formatClock(cut.start)} · {seconds(cut.end - cut.start)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => listen(cut)}
                          aria-label={t("listen", { at: formatClock(cut.start) })}
                          title={t("listenHint")}
                          className="text-text-2 hover:text-text focus-visible:ring-focus flex size-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 max-lg:size-11"
                        >
                          <Headphones className="size-4" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {plan.cuts.length > shown ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShown(plan.cuts.length)}
                  >
                    {t("showAll", { count: plan.cuts.length })}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </AccordionSection>

      <AccordionSection
        title={t("zoomTitle")}
        summary={t(`zooms.${plan.zoom}`)}
        help={t("zoomHelp")}
      >
        <ChoiceGroup label={t("zoomTitle")}>
          {ZOOM_MODES.map((zoom) => (
            <Choice
              key={zoom}
              chosen={plan.zoom === zoom}
              onClick={() => onChange({ ...plan, zoom })}
            >
              {t(`zooms.${zoom}`)}
            </Choice>
          ))}
        </ChoiceGroup>
      </AccordionSection>

      <AccordionSection
        title={t("transitionsTitle")}
        summary={t(`transitions.${plan.transitions}`)}
        help={t("transitionsHelp")}
      >
        <ChoiceGroup label={t("transitionsTitle")} columns={2}>
          {TRANSITION_MODES.map((mode) => (
            <Choice
              key={mode}
              chosen={plan.transitions === mode}
              onClick={() => onChange({ ...plan, transitions: mode })}
            >
              {t(`transitions.${mode}`)}
            </Choice>
          ))}
        </ChoiceGroup>
      </AccordionSection>

      {SOUND_DESIGN_ENABLED ? (
        <>
          <AccordionSection
            title={t("soundTitle")}
            summary={plan.sound.on ? t("on") : t("off")}
            help={t("soundHelp")}
          >
            <div className="flex flex-col gap-3">
              <Toggle
                checked={plan.sound.on}
                onChange={(on) => onChange({ ...plan, sound: { ...plan.sound, on } })}
                label={t("soundToggle")}
              />
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between">
                  <span className="text-text-2 text-sm font-medium">{t("soundVolume")}</span>
                  <output className="text-text text-sm font-semibold tabular-nums">
                    {Math.round(plan.sound.volume * 100)} %
                  </output>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!plan.sound.on}
                  value={Math.round(plan.sound.volume * 100)}
                  onChange={(event) =>
                    onChange({
                      ...plan,
                      sound: { ...plan.sound, volume: Number(event.target.value) / 100 },
                    })
                  }
                  className="accent-brand h-11 w-full cursor-pointer disabled:opacity-50"
                />
              </label>
            </div>
          </AccordionSection>
        </>
      ) : null}

      <AccordionSection
        title={t("textMotionTitle")}
        summary={t(`textMotions.${plan.textMotion}`)}
        help={t("textMotionHelp")}
      >
        <ChoiceGroup label={t("textMotionTitle")}>
          {TEXT_MOTIONS.map((motion) => (
            <Choice
              key={motion}
              chosen={plan.textMotion === motion}
              onClick={() => onChange({ ...plan, textMotion: motion })}
            >
              {t(`textMotions.${motion}`)}
            </Choice>
          ))}
        </ChoiceGroup>
      </AccordionSection>
    </div>
  );
}

function ChoiceGroup({
  label,
  columns = 3,
  children,
}: {
  label: string;
  columns?: 2 | 3;
  children: ReactNode;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid gap-2", columns === 2 ? "grid-cols-2" : "grid-cols-3")}
    >
      {children}
    </div>
  );
}

function Choice({
  chosen,
  onClick,
  children,
}: {
  chosen: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      onClick={onClick}
      className={cn(
        "focus-visible:ring-focus flex min-h-11 items-center justify-center rounded-xl border px-2 py-2 text-center text-sm transition-colors outline-none focus-visible:ring-2",
        chosen
          ? "border-brand bg-brand/10 text-text font-semibold"
          : "border-border text-text-2 hover:border-brand-border hover:text-text",
      )}
    >
      {children}
    </button>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  detail,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="focus-visible:ring-focus flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-start outline-none focus-visible:ring-2"
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative h-6 w-10 shrink-0 rounded-full transition-colors",
          checked ? "bg-brand" : "bg-border",
        )}
      >
        <span
          className={cn(
            "bg-surface absolute top-0.5 size-5 rounded-full shadow-sm transition-transform",
            checked ? "translate-x-[1.125rem]" : "translate-x-0.5",
          )}
        />
      </span>
      <span className="text-text flex-1 text-sm">{label}</span>
      {detail ? <span className="text-text-3 text-xs tabular-nums">{detail}</span> : null}
    </button>
  );
}
