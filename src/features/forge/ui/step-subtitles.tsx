"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { CAPTION_PRESETS, CARD_LIGHTS, PRESET_IDS, type PresetId } from "@/features/captions/presets";
import { StyleCard } from "@/features/captions/style-card";

import { saveSubtitles } from "../actions";
import type { ForgeSubtitles } from "../schemas";
import { Chip, ErrorText, fieldClass, Panel, PrimaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

// Ten SemGen styles that cover the classic short-form looks (minimal, kinetic, word by word,
// cinematic, documentary, high contrast, gradient, emphasis, one line…); every other style stays
// one click away. They are the very components used by the export: the preview is the result.
const RECOMMENDED: PresetId[] = ["minimal", "impact", "pop", "cinema", "highlighter", "editorial", "dare", "prism", "burst", "whisper"];

// Step 5: automatic subtitles from the narration, or the user's own text; and their look.
export function StepSubtitles({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.subtitles");
  const tc = useTranslations("captions");
  const [value, setValue] = useState<ForgeSubtitles>(data.subtitles);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = all ? [...RECOMMENDED, ...PRESET_IDS.filter((id) => !RECOMMENDED.includes(id))] : RECOMMENDED;

  async function save(next: number) {
    setBusy(true);
    setError(null);
    const result = await saveSubtitles(data.project.id, value);
    setBusy(false);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    refresh();
    go(next);
  }

  return (
    <div className="grid gap-5">
      <Panel title={t("sourceTitle")}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("sourceTitle")}>
          <Chip selected={value.mode === "auto"} onClick={() => setValue({ ...value, mode: "auto" })}>
            {t("auto")}
          </Chip>
          <Chip selected={value.mode === "custom"} onClick={() => setValue({ ...value, mode: "custom" })}>
            {t("custom")}
          </Chip>
        </div>
        <p className="text-text-2 mt-3 text-sm">{value.mode === "auto" ? t("autoHelp") : t("customHelp")}</p>
        {value.mode === "custom" ? (
          <textarea
            value={value.customText}
            maxLength={8000}
            rows={6}
            onChange={(event) => setValue({ ...value, customText: event.target.value })}
            placeholder={t("customPlaceholder")}
            className={`${fieldClass} mt-3`}
          />
        ) : null}
      </Panel>

      <Panel title={t("styleTitle")} description={t("styleText")}>
        <div role="radiogroup" aria-label={t("styleTitle")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ids.map((id) => (
            <StyleCard
              key={id}
              style={CAPTION_PRESETS[id]}
              name={tc(`styles.${id}`)}
              light={CARD_LIGHTS[id]}
              selected={value.preset === id}
              settingsLabel={t("editLater")}
              onSelect={() => setValue({ ...value, preset: id })}
              onOpenSettings={() => undefined}
            />
          ))}
        </div>
        <button type="button" onClick={() => setAll((open) => !open)} className="text-brand-text mt-4 text-sm font-medium hover:underline">
          {all ? t("fewer") : t("more", { count: PRESET_IDS.length })}
        </button>
        <p className="text-text-3 mt-3 text-xs">{t("fineTune")}</p>
      </Panel>

      <ErrorText code={error} />
      <div className="flex justify-end">
        <PrimaryButton busy={busy} onClick={() => void save(6)}>
          {t("next")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </PrimaryButton>
      </div>
    </div>
  );
}
