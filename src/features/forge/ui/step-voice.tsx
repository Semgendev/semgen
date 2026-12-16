"use client";

import { ArrowRight, Loader2, Mic, Pause, Play, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { VoiceOption } from "@/lib/elevenlabs";
import { cn } from "@/lib/utils";

import { fetchVoices, saveVoice, startForgeJob } from "../actions";
import { staleBeats } from "../pacing";
import type { VoiceSettings } from "../schemas";
import { ErrorText, formatTime, isActive, JobStatus, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

function usePlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = (id: string, url: string | null) => {
    if (!url) return;
    if (playing === id) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    audio.current?.pause();
    audio.current = new Audio(url);
    audio.current.onended = () => setPlaying(null);
    void audio.current.play();
    setPlaying(id);
  };
  return { playing, toggle };
}

function Slider({ label, value, min, max, step, onChange, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; hint: string }) {
  return (
    <label className="grid gap-1">
      <span className="flex justify-between text-sm">
        <span className="text-text font-medium">{label}</span>
        <span className="text-text-2 tabular-nums">{value.toFixed(2)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="accent-[var(--brand)]" />
      <span className="text-text-3 text-xs">{hint}</span>
    </label>
  );
}

function VoiceList({
  label,
  options,
  voice,
  playing,
  toggle,
  onPick,
}: {
  label: string;
  options: VoiceOption[];
  voice: VoiceSettings;
  playing: string | null;
  toggle: (id: string, url: string | null) => void;
  onPick: (option: VoiceOption) => void;
}) {
  const t = useTranslations("forge.voice");
  const known = (group: "genders" | "moods" | "accents", value: string | null) => (value && t.has(`${group}.${value}`) ? t(`${group}.${value}`) : value);
  return (
    <ul role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const selected = voice.voiceId === option.id;
        const gender = known("genders", option.gender);
        const accent = known("accents", option.accent);
        return (
          <li key={option.id}>
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 transition-colors",
                selected ? "border-brand bg-[color-mix(in_oklab,var(--brand)_8%,var(--surface))]" : "border-border bg-surface hover:border-brand-border",
              )}
            >
              <button
                type="button"
                onClick={() => toggle(option.id, option.previewUrl)}
                disabled={!option.previewUrl}
                aria-label={playing === option.id ? t("pause") : t("listen", { name: option.name })}
                className={cn(
                  "focus-visible:ring-focus flex size-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40",
                  playing === option.id ? "bg-brand text-on-brand" : "bg-surface-2 text-text",
                )}
              >
                {playing === option.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onPick(option)}
                className="focus-visible:ring-focus min-w-0 flex-1 rounded-md text-start outline-none focus-visible:ring-2"
              >
                <span className="text-text block truncate text-sm font-semibold">{option.name}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {option.curated && option.mood ? <Pill tone="brand">{known("moods", option.mood)}</Pill> : option.native ? <Pill tone="brand">{t("native")}</Pill> : <Pill>{t("multilingual")}</Pill>}
                  {gender ? <Pill>{gender}</Pill> : null}
                  {accent ? <Pill>{accent}</Pill> : null}
                  {!option.curated
                    ? option.traits.slice(0, 1).map((trait) => <Pill key={trait}>{trait.replace(/_/g, " ")}</Pill>)
                    : null}
                </span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Step 6: an ElevenLabs voice in the narration language (native voices first), its settings, and
// the narration itself, generated beat by beat so one sentence can be redone alone.
export function StepVoice({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.voice");
  const [loaded, setLoaded] = useState<{ language: string; list: VoiceOption[] } | null>(null);
  const [voice, setVoice] = useState<VoiceSettings>(data.voice);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { playing, toggle } = usePlayer();
  const job = data.jobs.forge_voice;
  const language = data.settings.language;
  // the task swaps a library voice for its copy in the account
  const [seenVoiceId, setSeenVoiceId] = useState(data.voice.voiceId);
  if (seenVoiceId !== data.voice.voiceId) {
    setSeenVoiceId(data.voice.voiceId);
    setVoice(data.voice);
  }
  const voices = loaded?.language === language ? loaded.list : null;
  const [showMore, setShowMore] = useState(false);
  const pick = (option: VoiceOption) => setVoice({ ...voice, voiceId: option.id, voiceName: option.name, sharedOwnerId: null });

  useEffect(() => {
    let alive = true;
    void fetchVoices(language).then((result) => {
      if (!alive) return;
      if (result.ok) setLoaded({ language, list: result.data });
      else setError(result.code);
    });
    return () => {
      alive = false;
    };
  }, [language]);

  const beats = data.approved?.beats ?? [];
  const stale = voice.voiceId ? staleBeats(beats, data.narration, voice.voiceId) : beats.map((beat) => beat.id);
  const characters = beats.filter((beat) => stale.includes(beat.id)).reduce((sum, beat) => sum + beat.text.length, 0);
  const ready = !!data.narration && data.narration.scriptVersionId === data.approved?.versionId && stale.length === 0 && data.narration.voiceId === voice.voiceId;

  async function generate(beatIds?: string[]) {
    setBusy(true);
    setError(null);
    const saved = await saveVoice(data.project.id, voice);
    if (!saved.ok) {
      setBusy(false);
      setError(saved.code);
      return;
    }
    const result = await startForgeJob(data.project.id, "forge_voice", beatIds ? { beatIds } : {});
    setBusy(false);
    if (!result.ok) setError(result.code);
    refresh();
  }

  if (!data.approved) {
    return (
      <Panel>
        <p className="text-text-2 text-sm">{t("needScript")}</p>
        <div className="mt-4">
          <PrimaryButton onClick={() => go(4)}>{t("toScript")}</PrimaryButton>
        </div>
      </Panel>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid min-w-0 content-start gap-5">
        <Panel title={t("chooseTitle")} description={t("chooseText", { language: t(`languages.${language}`) })}>
          {!voices && !error ? (
            <p className="text-text-2 flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t("loading")}
            </p>
          ) : null}
          {voices ? (
            <div className="grid gap-4">
              <VoiceList label={t("curatedTitle")} options={voices.filter((option) => option.curated)} voice={voice} playing={playing} toggle={toggle} onPick={pick} />
              {voices.some((option) => !option.curated) ? (
                <div>
                  <button
                    type="button"
                    aria-expanded={showMore}
                    onClick={() => setShowMore(!showMore)}
                    className="text-brand-text focus-visible:ring-focus rounded-md text-sm font-medium outline-none hover:underline focus-visible:ring-2"
                  >
                    {showMore ? t("lessVoices") : t("moreVoices", { count: voices.filter((option) => !option.curated).length })}
                  </button>
                  {showMore ? (
                    <div className="mt-3">
                      <VoiceList label={t("moreTitle")} options={voices.filter((option) => !option.curated)} voice={voice} playing={playing} toggle={toggle} onPick={pick} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <ErrorText code={error} />
        </Panel>

        <Panel
          title={t("narrationTitle")}
          description={data.narration ? t("narrationLength", { time: formatTime(data.narration.totalMs / 1000), target: data.settings.durationS }) : t("narrationNone")}
        >
          <JobStatus job={job} runningLabel={t("generating")} />
          <ol className="mt-3 grid gap-2">
            {beats.map((beat) => {
              const section = data.narration?.sections.find((one) => one.beatId === beat.id);
              const url = data.narration?.urls[beat.id] ?? null;
              const fresh = !stale.includes(beat.id) && !!section;
              return (
                <li key={beat.id} className="border-border flex items-start gap-3 rounded-xl border p-3">
                  <button
                    type="button"
                    onClick={() => toggle(beat.id, url)}
                    disabled={!fresh || !url}
                    aria-label={playing === beat.id ? t("pause") : t("listenBeat")}
                    className="bg-surface-2 text-text focus-visible:ring-focus flex size-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40"
                  >
                    {playing === beat.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  </button>
                  <p className="text-text min-w-0 flex-1 text-sm">{beat.text}</p>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {section && fresh ? <span className="text-text-2 font-mono text-xs tabular-nums">{(section.durationMs / 1000).toFixed(1)} s</span> : <Pill tone="warning">{t("toGenerate")}</Pill>}
                    {fresh ? (
                      <button
                        type="button"
                        disabled={isActive(job) || busy}
                        onClick={() => void generate([beat.id])}
                        className="text-brand-text inline-flex items-center gap-1 text-xs font-medium hover:underline disabled:opacity-40"
                      >
                        <RefreshCw className="size-3" aria-hidden />
                        {t("redo")}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {!ready ? <span className="text-text-2 text-xs">{t("cost", { characters, credits: Math.ceil(characters / 700) })}</span> : null}
            <PrimaryButton busy={busy || isActive(job)} disabled={!voice.voiceId || (ready && stale.length === 0)} onClick={() => void generate()}>
              <Mic className="size-4" aria-hidden />
              {data.narration ? t("regenerateChanged") : t("generate")}
            </PrimaryButton>
            {ready ? (
              <SecondaryButton onClick={() => go(7)}>
                {t("next")}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </SecondaryButton>
            ) : null}
          </div>
        </Panel>
      </div>

      <aside className="grid content-start gap-5">
        <Panel title={t("settingsTitle")}>
          <div className="grid gap-4">
            <Slider label={t("stability")} hint={t("stabilityHint")} value={voice.stability} min={0} max={1} step={0.05} onChange={(stability) => setVoice({ ...voice, stability })} />
            <Slider label={t("similarity")} hint={t("similarityHint")} value={voice.similarity} min={0} max={1} step={0.05} onChange={(similarity) => setVoice({ ...voice, similarity })} />
            <Slider label={t("style")} hint={t("styleHint")} value={voice.style} min={0} max={1} step={0.05} onChange={(style) => setVoice({ ...voice, style })} />
            <Slider label={t("speed")} hint={t("speedHint")} value={voice.speed} min={0.7} max={1.2} step={0.05} onChange={(speed) => setVoice({ ...voice, speed })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={voice.speakerBoost} onChange={(event) => setVoice({ ...voice, speakerBoost: event.target.checked })} className="accent-[var(--brand)]" />
              <span className="text-text">{t("boost")}</span>
            </label>
            <p className="text-text-3 text-xs">{t("settingsNote")}</p>
          </div>
        </Panel>
      </aside>
    </div>
  );
}
