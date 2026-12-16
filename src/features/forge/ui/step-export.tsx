"use client";

import { Download, Mic, Music2, PenLine, Scissors, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";

import { formatTime, Panel, Pill, PrimaryButton, SecondaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

// Step 9: the finished video. Captions are styled and exported in the SemGen editor (same engine as
// every SemGen export); any part can be redone here without starting over.
export function StepExport({ data, go }: StepProps) {
  const t = useTranslations("forge.export");
  if (!data.outputProjectId) {
    return (
      <Panel>
        <p className="text-text-2 text-sm">{t("none")}</p>
        <div className="mt-4">
          <PrimaryButton onClick={() => go(8)}>{t("toProduction")}</PrimaryButton>
        </div>
      </Panel>
    );
  }
  const music = data.assets.find((asset) => asset.id === data.audio.musicAssetId) ?? null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <Panel className="p-3 sm:p-3">
        <div className="bg-pitch mx-auto aspect-[9/16] max-h-[72vh] overflow-hidden rounded-xl">
          {data.outputVideoUrl ? (
            <video src={data.outputVideoUrl} controls playsInline className="size-full object-contain">
              <track kind="captions" />
            </video>
          ) : null}
        </div>
        <p className="text-text-3 mt-2 text-center text-xs">{t("rawNote")}</p>
      </Panel>
      <div className="grid content-start gap-5">
        <Panel title={t("readyTitle")} description={t("readyText")}>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/projects/${data.outputProjectId}`}
              className="bg-brand text-on-brand focus-visible:ring-focus inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none focus-visible:ring-2"
            >
              <Wand2 className="size-4" aria-hidden />
              {t("openEditor")}
            </Link>
            {data.outputVideoUrl ? (
              <a
                href={data.outputVideoUrl}
                download
                className="border-border bg-surface text-text hover:border-brand-border inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 text-sm font-medium"
              >
                <Download className="size-4" aria-hidden />
                {t("downloadRaw")}
              </a>
            ) : null}
          </div>
          <ul className="text-text-2 mt-4 grid gap-1 text-sm">
            <li>• {t("editorCaptions")}</li>
            <li>• {t("editorExport")}</li>
          </ul>
        </Panel>

        <Panel title={t("changeTitle")} description={t("changeText")}>
          <div className="grid gap-2 sm:grid-cols-2">
            <SecondaryButton onClick={() => go(4)}>
              <PenLine className="size-4" aria-hidden />
              {t("changeScript")}
            </SecondaryButton>
            <SecondaryButton onClick={() => go(6)}>
              <Mic className="size-4" aria-hidden />
              {t("changeVoice")}
            </SecondaryButton>
            <SecondaryButton onClick={() => go(7)}>
              <Music2 className="size-4" aria-hidden />
              {t("changeMusic")}
            </SecondaryButton>
            <SecondaryButton onClick={() => go(8)}>
              <Scissors className="size-4" aria-hidden />
              {t("changeFootage")}
            </SecondaryButton>
          </div>
        </Panel>

        {data.production.shots.length > 0 ? (
          <Panel title={t("editTitle", { count: data.production.shots.length })}>
            <ol className="grid max-h-80 gap-1.5 overflow-y-auto pe-1">
              {data.production.shots.map((shot, index) => {
                const asset = data.assets.find((one) => one.id === shot.assetId);
                return (
                  <li key={index} className="bg-surface-2 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs">
                    <span className="text-text font-mono tabular-nums">{shot.duration.toFixed(1)} s</span>
                    <span className="text-text-2 truncate">{asset?.title ?? "—"}</span>
                    <span className="text-text-3 font-mono tabular-nums">
                      {formatTime(shot.in)}→{formatTime(shot.out)}
                    </span>
                    {shot.zoom !== "none" ? <Pill>{t(`zoom.${shot.zoom}`)}</Pill> : null}
                    {shot.transition !== "cut" ? <Pill>{t(`transition.${shot.transition}`)}</Pill> : null}
                    {shot.sfx ? <Pill tone="brand">♪ {shot.sfx}</Pill> : null}
                    {shot.reason ? <span className="text-text-3 w-full">{shot.reason}</span> : null}
                  </li>
                );
              })}
            </ol>
          </Panel>
        ) : null}

        {music?.attribution ? (
          <Panel title={t("creditsTitle")}>
            <p className="text-text-2 text-xs break-words">{music.attribution}</p>
            <p className="text-text-3 mt-2 text-xs">{t("creditsNote")}</p>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
