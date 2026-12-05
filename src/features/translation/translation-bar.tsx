"use client";

import { Check, Globe2, Languages, Loader2, Search, Sparkles, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import {
  JOB_COLUMNS,
  transcriptionJobSchema,
  type TranscriptionJob,
} from "../transcription/queries";
import { startTranslation } from "./actions";
import {
  BETA_LANGUAGES,
  LANGUAGES_BY_REGION,
  PACK_IDS,
  REGION_IDS,
  isOffered,
  packLanguages,
  searchLanguages,
  type PackId,
} from "./languages";
import { MAX_TARGET_LANGUAGES, translationCost } from "./logic";

const POLL_MS = 2500;
const KNOWN_ERRORS = new Set([
  "insufficient_credits",
  "provider_failed",
  "provider_not_configured",
  "queue_unavailable",
  "no_transcript",
  "same_language",
  "already_running",
  "limit",
  "invalid",
  "unauthorized",
]);

type Props = {
  projectId: string;
  sourceLanguage: string;
  // languages that already have a translated track
  languages: string[];
  // the language shown in the editor (null = original)
  current: string | null;
  durationSeconds: number | null;
  balance: number;
  initialJob: TranscriptionJob | null;
};

// Language bar of the editor: switches the captions between the original and its translations, and
// asks for new translations (several languages at once, one click).
export function TranslationBar({
  projectId,
  sourceLanguage,
  languages,
  current,
  durationSeconds,
  balance,
  initialJob,
}: Props) {
  const t = useTranslations("translation");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [job, setJob] = useState<TranscriptionJob | null>(initialJob);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, startTransition] = useTransition();

  const active = job?.status === "queued" || job?.status === "running";
  const jobId = job?.id;

  const names = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "language" });
    } catch {
      return null;
    }
  }, [locale]);
  const english = useMemo(() => {
    try {
      return new Intl.DisplayNames(["en"], { type: "language" });
    } catch {
      return null;
    }
  }, []);
  const nameOf = (code: string) => {
    const name = names?.of(code.split("_")[0] ?? code) ?? code;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  };
  // searched in the page language and in English ("Yoruba" is found from any page)
  const namesOf = (code: string) => [nameOf(code), english?.of(code) ?? code];

  // Live progress, like the transcription: read the job until it reaches a final state.
  useEffect(() => {
    if (!active || !jobId) return;
    const supabase = createSupabaseBrowserClient();
    let cancelled = false;
    const timer = setInterval(async () => {
      const { data } = await supabase.from("jobs").select(JOB_COLUMNS).eq("id", jobId).single();
      const parsed = transcriptionJobSchema.safeParse(data);
      if (cancelled || !parsed.success) return;
      setJob(parsed.data);
      if (parsed.data.status !== "queued" && parsed.data.status !== "running") router.refresh();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, jobId, router]);

  function show(language: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (language) params.set("lang", language);
    else params.delete("lang");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function toggle(code: string) {
    setPicked((list) =>
      list.includes(code)
        ? list.filter((item) => item !== code)
        : list.length < MAX_TARGET_LANGUAGES
          ? [...list, code]
          : list,
    );
  }

  const cost =
    durationSeconds && picked.length > 0 ? translationCost(durationSeconds, picked.length) : null;
  const notEnoughCredits = cost !== null && balance < cost;
  const sourceBase = sourceLanguage.split("_")[0] ?? sourceLanguage;
  const notSource = (code: string) => code !== sourceBase;
  const found = query.trim() ? searchLanguages(query, namesOf).filter(notSource) : null;
  const full = picked.length >= MAX_TARGET_LANGUAGES;

  // one click: the whole pack (clicking the pack already chosen empties the choice)
  function pickPack(pack: PackId) {
    const next = packLanguages(pack, sourceLanguage, MAX_TARGET_LANGUAGES);
    setPicked((list) =>
      list.length === next.length && next.every((code) => list.includes(code)) ? [] : next,
    );
  }
  const packOn = (pack: PackId) => {
    const next = packLanguages(pack, sourceLanguage, MAX_TARGET_LANGUAGES);
    return picked.length === next.length && next.every((code) => picked.includes(code));
  };

  function start() {
    setStartError(null);
    startTransition(async () => {
      const result = await startTranslation(projectId, picked);
      if (result.ok) {
        setJob({ id: result.jobId, status: "queued", progress: 0, error_code: null });
        setOpen(false);
        setPicked([]);
      } else {
        setStartError(result.code);
      }
    });
  }

  const failedCode = job?.status === "failed" ? job.error_code : null;
  const errorCode = startError ?? failedCode;
  const errorMessage = errorCode
    ? t(`errors.${KNOWN_ERRORS.has(errorCode) ? errorCode : "unknown"}`)
    : null;

  const chip = (selected: boolean) =>
    cn(
      "focus-visible:ring-ring/50 inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm outline-none focus-visible:ring-3",
      selected
        ? "border-primary bg-primary text-primary-foreground"
        : "bg-background hover:bg-muted",
    );

  return (
    <section aria-labelledby="translation-title" className="flex flex-col gap-3">
      <h2 id="translation-title" className="flex items-center gap-2 text-sm font-semibold">
        <Languages className="size-4" aria-hidden="true" />
        {t("title")}
      </h2>

      <div role="group" aria-label={t("switchLabel")} className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={current === null}
          onClick={() => show(null)}
          className={chip(current === null)}
        >
          {t("original", { language: nameOf(sourceLanguage) })}
        </button>
        {languages.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={current === code}
            onClick={() => show(code)}
            className={chip(current === code)}
          >
            {nameOf(code)}
          </button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          disabled={active}
        >
          <Sparkles aria-hidden="true" />
          {t("translate")}
        </Button>
      </div>

      {active ? (
        <div className="flex flex-col gap-1.5" role="status">
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {t("progress", { progress: job?.progress ?? 0 })}
          </p>
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div
              className="bg-primary h-full transition-[width]"
              style={{ width: `${job?.progress ?? 0}%` }}
            />
          </div>
        </div>
      ) : null}

      {errorMessage && !open ? (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage}
        </p>
      ) : null}

      {open ? (
        <div className="bg-card flex flex-col gap-3 rounded-xl border p-3 sm:p-4">
          <p className="text-muted-foreground text-sm">
            {t("pickIntro", { max: MAX_TARGET_LANGUAGES })}
          </p>

          {/* the one-click packs */}
          <div role="group" aria-label={t("packsTitle")} className="flex flex-wrap gap-2">
            {PACK_IDS.map((pack) => (
              <button
                key={pack}
                type="button"
                aria-pressed={packOn(pack)}
                onClick={() => pickPack(pack)}
                className={cn(chip(packOn(pack)), "min-h-11 font-medium lg:min-h-9")}
              >
                <Globe2 className="size-4" aria-hidden="true" />
                {t(`packs.${pack}`)}
              </button>
            ))}
          </div>

          <label className="relative block">
            <span className="sr-only">{t("search")}</span>
            <Search
              className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder", { count: 100 })}
              className="bg-background focus-visible:ring-ring/50 min-h-11 w-full rounded-lg border ps-9 pe-3 text-sm outline-none focus-visible:ring-3 lg:min-h-9"
            />
          </label>

          {/* the languages, by region (or the search results); a language without its font yet is
              shown but cannot be picked */}
          <div className="-mx-1 flex max-h-72 flex-col gap-3 overflow-y-auto overscroll-contain px-1">
            {(found
              ? [{ id: "found", title: null, codes: found }]
              : REGION_IDS.map((region) => ({
                  id: region,
                  title: t(`regions.${region}`),
                  codes: LANGUAGES_BY_REGION[region].filter(notSource),
                }))
            ).map((group) => (
              <div key={group.id} className="flex flex-col gap-2">
                {group.title ? (
                  <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    {group.title}
                  </h3>
                ) : null}
                {group.codes.length === 0 ? (
                  <p className="text-muted-foreground text-sm">{t("noMatch")}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {group.codes.map((code) => {
                      const selected = picked.includes(code);
                      const done = languages.includes(code);
                      const offered = isOffered(code);
                      const beta = BETA_LANGUAGES.has(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          aria-pressed={selected}
                          disabled={!offered || (full && !selected)}
                          onClick={() => toggle(code)}
                          className={cn(chip(selected), "disabled:opacity-50")}
                          title={
                            !offered
                              ? t("soonHelp")
                              : done
                                ? t("alreadyDone")
                                : beta
                                  ? t("betaHelp")
                                  : undefined
                          }
                        >
                          {selected ? <Check className="size-3.5" aria-hidden="true" /> : null}
                          {nameOf(code)}
                          {!offered ? (
                            <span className="text-xs opacity-80">{t("soon")}</span>
                          ) : beta ? (
                            <span className="text-xs opacity-80">{t("beta")}</span>
                          ) : null}
                          {done && !selected ? (
                            <span className="text-muted-foreground text-xs">✓</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-medium tabular-nums">
              {t("pickedCount", { count: picked.length, max: MAX_TARGET_LANGUAGES })}
            </span>
            <span>
              {cost !== null ? t("cost", { count: cost }) : t("pickOne")}
              <span className="text-muted-foreground"> · {t("balance", { count: balance })}</span>
            </span>
            {picked.length > 0 ? (
              <button
                type="button"
                onClick={() => setPicked([])}
                className="text-muted-foreground hover:text-foreground ms-auto inline-flex min-h-11 items-center gap-1 text-xs underline-offset-2 hover:underline lg:min-h-0"
              >
                <X className="size-3.5" aria-hidden="true" />
                {t("clear")}
              </button>
            ) : null}
          </div>
          {picked.some((code) => BETA_LANGUAGES.has(code)) ? (
            <p className="text-muted-foreground text-xs">{t("betaHelp")}</p>
          ) : null}
          {notEnoughCredits ? (
            <p role="alert" className="text-destructive text-sm">
              {t("notEnoughCredits")}
            </p>
          ) : null}
          {errorMessage ? (
            <p role="alert" className="text-destructive text-sm">
              {errorMessage}
            </p>
          ) : null}
          <Button
            type="button"
            onClick={start}
            disabled={starting || picked.length === 0 || notEnoughCredits}
            className="max-lg:min-h-11"
          >
            {starting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles aria-hidden="true" />
            )}
            {picked.length > 0 ? t("start", { count: picked.length }) : t("translate")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
