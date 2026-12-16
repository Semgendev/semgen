"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { saveSettings } from "../actions";
import { wordBudget } from "../pacing";
import {
  DURATIONS_S,
  FORGE_COUNTRIES,
  FORGE_LANGUAGES,
  FORMATS,
  NARRATIVE_STYLES,
  TONES,
  type ForgeSettings,
} from "../schemas";
import { Chip, ErrorText, fieldClass, Panel, PrimaryButton } from "./common";
import type { StepProps } from "./forge-workspace";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="grid gap-2">
      <span className="text-text text-sm font-semibold">{label}</span>
      {children}
      {hint ? <span className="text-text-3 text-xs">{hint}</span> : null}
    </div>
  );
}

// Step 3: the creative brief the script is written from. Saved before going on.
export function StepDirection({ data, go, refresh }: StepProps) {
  const t = useTranslations("forge.direction");
  const [settings, setSettings] = useState<ForgeSettings>(data.settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ForgeSettings>(key: K, value: ForgeSettings[K]) => setSettings((current) => ({ ...current, [key]: value }));
  const budget = wordBudget(settings.durationS, settings.language, data.voice.speed);
  const custom = !(DURATIONS_S as readonly number[]).includes(settings.durationS);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await saveSettings(data.project.id, settings);
    setBusy(false);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    refresh();
    go(4);
  }

  return (
    <div className="grid gap-5">
      <Panel>
        <div className="grid gap-6 lg:grid-cols-2">
          <Field label={t("duration")} hint={t("budget", { words: budget.target })}>
            <div className="flex flex-wrap gap-2">
              {DURATIONS_S.map((seconds) => (
                <Chip key={seconds} selected={settings.durationS === seconds} onClick={() => set("durationS", seconds)}>
                  {seconds} s
                </Chip>
              ))}
              <label className="flex items-center gap-2">
                <span className="sr-only">{t("customDuration")}</span>
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={custom ? settings.durationS : ""}
                  placeholder={t("custom")}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value) && value >= 10 && value <= 180) set("durationS", Math.round(value));
                  }}
                  className={`${fieldClass} w-24`}
                />
              </label>
            </div>
          </Field>

          <Field label={t("language")}>
            <div className="flex flex-wrap gap-2">
              {FORGE_LANGUAGES.map((language) => (
                <Chip key={language} selected={settings.language === language} onClick={() => set("language", language)}>
                  {t(`languages.${language}`)}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label={t("country")}>
            <select
              value={settings.country}
              onChange={(event) => set("country", event.target.value as ForgeSettings["country"])}
              className={fieldClass}
            >
              {FORGE_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {t(`countries.${country}`)}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t("niche")} hint={t("nicheHint")}>
            <input
              value={settings.niche}
              maxLength={120}
              onChange={(event) => set("niche", event.target.value)}
              placeholder={t("nichePlaceholder")}
              className={fieldClass}
            />
          </Field>

          <Field label={t("style")}>
            <div className="flex flex-wrap gap-2">
              {NARRATIVE_STYLES.map((style) => (
                <Chip key={style} selected={settings.style === style} onClick={() => set("style", style)}>
                  {t(`styles.${style}`)}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label={t("tone")}>
            <div className="flex flex-wrap gap-2">
              {TONES.map((tone) => (
                <Chip key={tone} selected={settings.tone === tone} onClick={() => set("tone", tone)}>
                  {t(`tones.${tone}`)}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label={t("format")} hint={t("formatHint")}>
            <div className="flex flex-wrap gap-2">
              {FORMATS.map((format) => (
                <Chip key={format} selected={settings.format === format} onClick={() => set("format", format)}>
                  {format}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label={t("instructions")} hint={t("instructionsHint")}>
            <textarea
              value={settings.instructions}
              maxLength={2000}
              rows={4}
              onChange={(event) => set("instructions", event.target.value)}
              placeholder={t("instructionsPlaceholder")}
              className={fieldClass}
            />
          </Field>
        </div>
      </Panel>
      <ErrorText code={error} />
      <div className="flex justify-end">
        <PrimaryButton busy={busy} onClick={() => void save()}>
          {t("save")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </PrimaryButton>
      </div>
    </div>
  );
}
