"use client";

import { ArrowRight, Check, ExternalLink, Info, Pause, Play, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { withBasePath } from "@/lib/base-path";
import type { SoundResult } from "@/lib/freesound";

import { chooseMusic, findSounds, saveAudio } from "../actions";
import type { AudioChoice } from "../schemas";
import { ErrorText, fieldClass, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

// mood words → a first search, from the analysis and the chosen tone
const TONE_QUERIES: Record<string, string> = {
  energetic: "upbeat energetic",
  calm: "calm ambient",
  suspenseful: "suspense cinematic",
  emotional: "emotional piano",
  conversational: "light background",
  authoritative: "corporate cinematic",
  playful: "playful quirky",
};

// Step 7: music and sound effects, each with its licence shown. Only licences that allow a
// commercial video are offered (CC0 and CC BY). Trending songs are not offered: their rights belong
// to labels, they are added inside TikTok / Instagram / YouTube when posting.
export function StepAudio({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.audio");
  const [query, setQuery] = useState(TONE_QUERIES[data.settings.tone] ?? "cinematic");
  const [results, setResults] = useState<SoundResult[] | null>(null);
  const [audio, setAudio] = useState<AudioChoice>(data.audio);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<number | string | null>(null);
  const music = data.assets.find((asset) => asset.id === audio.musicAssetId) ?? null;

  useEffect(() => () => player.current?.pause(), []);
  const [seenMusic, setSeenMusic] = useState(data.audio.musicAssetId);
  if (seenMusic !== data.audio.musicAssetId) {
    setSeenMusic(data.audio.musicAssetId);
    setAudio((current) => ({ ...current, musicAssetId: data.audio.musicAssetId }));
  }

  const toggle = (id: number | string, url: string | null) => {
    if (!url) return;
    player.current?.pause();
    if (playing === id) {
      setPlaying(null);
      return;
    }
    player.current = new Audio(url);
    player.current.onended = () => setPlaying(null);
    void player.current.play();
    setPlaying(id);
  };

  async function search(text = query) {
    setBusy("search");
    setError(null);
    const result = await findSounds(text, "music");
    setBusy(null);
    if (result.ok) setResults(result.data);
    else setError(result.code);
  }

  // a first list right away, from the tone of the video
  useEffect(() => {
    let alive = true;
    void findSounds(TONE_QUERIES[data.settings.tone] ?? "cinematic", "music").then((result) => {
      if (alive && result.ok) setResults(result.data);
    });
    return () => {
      alive = false;
    };
  }, [data.settings.tone]);

  async function choose(sound: SoundResult) {
    setBusy(`pick-${sound.id}`);
    setError(null);
    const result = await chooseMusic(data.project.id, sound.id);
    setBusy(null);
    if (!result.ok) setError(result.code);
    else setAudio((current) => ({ ...current, musicAssetId: result.data.assetId }));
    refresh();
  }

  async function next() {
    setBusy("save");
    const result = await saveAudio(data.project.id, audio);
    setBusy(null);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    refresh();
    go(8);
  }

  const suggestions = [data.analysis?.musicMood ? data.analysis.musicMood.split(/[,.;]/)[0]!.slice(0, 40) : null, TONE_QUERIES[data.settings.tone], "lofi chill", "cinematic build", "acoustic happy"].filter(
    (value, index, all): value is string => !!value && all.indexOf(value) === index,
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid min-w-0 content-start gap-5">
        <Panel title={t("musicTitle")} description={data.analysis?.musicMood ? t("moodHint", { mood: data.analysis.musicMood }) : undefined}>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void search();
            }}
          >
            <label className="sr-only" htmlFor="forge-music-search">
              {t("search")}
            </label>
            <input id="forge-music-search" value={query} onChange={(event) => setQuery(event.target.value)} className={fieldClass} />
            <PrimaryButton busy={busy === "search"} onClick={() => void search()}>
              <Search className="size-4" aria-hidden />
              <span className="sr-only sm:not-sr-only">{t("search")}</span>
            </PrimaryButton>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  setQuery(suggestion);
                  void search(suggestion);
                }}
                className="bg-surface-2 text-text-2 hover:text-text rounded-full px-3 py-1 text-xs font-medium"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <ErrorText code={error} />
          <ul className="mt-4 grid gap-2">
            {(results ?? []).map((sound) => {
              const chosen = music?.title === sound.title && music.url === sound.previewUrl;
              return (
                <li key={sound.id} className="border-border flex items-center gap-3 rounded-xl border p-3">
                  <button
                    type="button"
                    onClick={() => toggle(sound.id, sound.previewUrl)}
                    aria-label={playing === sound.id ? t("pause") : t("listen", { title: sound.title })}
                    className="bg-surface-2 text-text focus-visible:ring-focus flex size-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2"
                  >
                    {playing === sound.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-text truncate text-sm font-semibold">{sound.title}</p>
                    <p className="text-text-2 truncate text-xs">
                      {sound.author} · {Math.round(sound.durationS)} s
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Pill tone={sound.license.code === "cc0" ? "success" : "brand"}>{sound.license.label}</Pill>
                      <a href={sound.pageUrl} target="_blank" rel="noreferrer" className="text-text-3 hover:text-text inline-flex items-center gap-1 text-xs">
                        Freesound
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </div>
                  </div>
                  <SecondaryButton disabled={chosen || busy !== null} onClick={() => void choose(sound)}>
                    {chosen ? <Check className="size-4" aria-hidden /> : null}
                    {chosen ? t("chosen") : t("choose")}
                  </SecondaryButton>
                </li>
              );
            })}
            {results && results.length === 0 ? <li className="text-text-2 text-sm">{t("noResult")}</li> : null}
          </ul>
        </Panel>

        <Panel>
          <p className="text-text-2 flex gap-2 text-sm">
            <Info className="text-brand-text mt-0.5 size-4 shrink-0" aria-hidden />
            {t("trendingNote", { country: data.settings.country })}
          </p>
        </Panel>
      </div>

      <aside className="grid content-start gap-5">
        <Panel title={t("mixTitle")}>
          {music ? (
            <div className="bg-surface-2 mb-4 rounded-xl p-3">
              <p className="text-text text-sm font-semibold">{music.title}</p>
              <p className="text-text-2 mt-1 text-xs">{music.license}</p>
              {music.attribution ? <p className="text-text-3 mt-1 text-xs break-words">{t("credit", { text: music.attribution })}</p> : null}
              <button type="button" onClick={() => setAudio({ ...audio, musicAssetId: null })} className="text-brand-text mt-2 text-xs font-medium hover:underline">
                {t("noMusic")}
              </button>
            </div>
          ) : (
            <p className="text-text-2 mb-4 text-sm">{t("noneChosen")}</p>
          )}
          <div className="grid gap-4">
            <label className="grid gap-1 text-sm">
              <span className="text-text flex justify-between font-medium">
                {t("musicVolume")}
                <span className="text-text-2 tabular-nums">{Math.round(audio.musicVolume * 100)}%</span>
              </span>
              <input type="range" min={0} max={0.6} step={0.02} value={audio.musicVolume} onChange={(event) => setAudio({ ...audio, musicVolume: Number(event.target.value) })} className="accent-[var(--brand)]" />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-text flex justify-between font-medium">
                {t("voiceVolume")}
                <span className="text-text-2 tabular-nums">{Math.round(audio.voiceVolume * 100)}%</span>
              </span>
              <input type="range" min={0.5} max={1.5} step={0.05} value={audio.voiceVolume} onChange={(event) => setAudio({ ...audio, voiceVolume: Number(event.target.value) })} className="accent-[var(--brand)]" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={audio.ducking} onChange={(event) => setAudio({ ...audio, ducking: event.target.checked })} className="accent-[var(--brand)]" />
              <span className="text-text">{t("ducking")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={audio.sfx} onChange={(event) => setAudio({ ...audio, sfx: event.target.checked })} className="accent-[var(--brand)]" />
              <span className="text-text">{t("sfx")}</span>
            </label>
            {audio.sfx ? (
              <label className="grid gap-1 text-sm">
                <span className="text-text flex justify-between font-medium">
                  {t("sfxVolume")}
                  <span className="text-text-2 tabular-nums">{Math.round(audio.sfxVolume * 100)}%</span>
                </span>
                <input type="range" min={0.1} max={1} step={0.05} value={audio.sfxVolume} onChange={(event) => setAudio({ ...audio, sfxVolume: Number(event.target.value) })} className="accent-[var(--brand)]" />
              </label>
            ) : null}
            <p className="text-text-3 text-xs">{t("sfxNote")}</p>
            <div className="flex flex-wrap gap-2">
              {["whoosh", "pop", "hit", "riser", "swell", "ding"].map((family) => (
                <button
                  key={family}
                  type="button"
                  onClick={() => toggle(family, withBasePath(`/sfx/${family}-1.mp3`))}
                  className="bg-surface-2 text-text-2 hover:text-text inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs"
                >
                  {playing === family ? <Pause className="size-3" aria-hidden /> : <Play className="size-3" aria-hidden />}
                  {t(`families.${family}`)}
                </button>
              ))}
            </div>
          </div>
        </Panel>
        <PrimaryButton busy={busy === "save"} onClick={() => void next()}>
          {t("next")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </PrimaryButton>
      </aside>
    </div>
  );
}
