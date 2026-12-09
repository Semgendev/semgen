"use client";

import { AlertCircle, Link2, Minus, Plus, Scissors } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";

import { requestClips, type RequestClipsResult } from "./actions";
import { CLIP_LENGTHS, directDownloadUrl, MAX_CLIPS } from "./plan";

type ErrorCode = Extract<RequestClipsResult, { ok: false }>["code"];

// Paste a link, choose how many clips and how long: the AI does the rest (make-clips task).
export function ClipForm() {
  const t = useTranslations("clips");
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [count, setCount] = useState(5);
  const [lengthS, setLengthS] = useState<number>(30);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const supported = url.trim() === "" || directDownloadUrl(url) !== null;

  async function submit() {
    if (!directDownloadUrl(url)) {
      setError("unsupported_link");
      return;
    }
    setSending(true);
    setError(null);
    const result = await requestClips({
      url: url.trim(),
      count,
      lengthS,
      title: t("defaultTitle", { count }),
      language: null,
    });
    if (result.ok) {
      router.push(`/projects/${result.projectId}`);
      return;
    }
    setError(result.code);
    setSending(false);
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="clip-url">{t("link")}</Label>
        <div className="relative">
          <Link2
            className="text-text-3 pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            id="clip-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://youtube.com/watch?v=…"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError(null);
            }}
            aria-invalid={!supported}
            aria-describedby="clip-url-help"
            className="ps-9"
          />
        </div>
        <p id="clip-url-help" className={cn("text-sm", supported ? "text-text-2" : "text-danger")}>
          {supported ? t("linkHelp") : t("errors.unsupported_link")}
        </p>
        <p className="text-text-3 text-xs">{t("rightsHelp")}</p>
      </div>

      <div className="flex flex-col gap-2">
        <span id="clip-count-label" className="text-sm font-medium">
          {t("count")}
        </span>
        <div className="flex items-center gap-3" role="group" aria-labelledby="clip-count-label">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("fewer")}
            disabled={count <= 1}
            onClick={() => setCount((value) => Math.max(1, value - 1))}
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <output className="min-w-8 text-center text-lg font-semibold tabular-nums" aria-live="polite">
            {count}
          </output>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("more")}
            disabled={count >= MAX_CLIPS}
            onClick={() => setCount((value) => Math.min(MAX_CLIPS, value + 1))}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span id="clip-length-label" className="text-sm font-medium">
          {t("length")}
        </span>
        <div
          role="radiogroup"
          aria-labelledby="clip-length-label"
          className="bg-surface-2 grid grid-cols-5 gap-1 rounded-lg p-1"
        >
          {CLIP_LENGTHS.map((one) => (
            <button
              key={one}
              type="button"
              role="radio"
              aria-checked={lengthS === one}
              onClick={() => setLengthS(one)}
              className={cn(
                "focus-visible:ring-focus min-h-10 rounded-md text-sm tabular-nums outline-none focus-visible:ring-2",
                lengthS === one
                  ? "bg-surface text-text font-semibold shadow-sm"
                  : "text-text-2 hover:text-text",
              )}
            >
              {t("seconds", { value: one })}
            </button>
          ))}
        </div>
      </div>

      <p className="text-text-2 text-sm">{t("costHelp")}</p>

      {error && error !== "unsupported_link" ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(`errors.${error}`)}
        </p>
      ) : null}

      <Button type="submit" disabled={sending || url.trim() === "" || !supported}>
        <Scissors className="size-4" aria-hidden="true" />
        {sending ? t("sending") : t("submit", { count })}
      </Button>
    </form>
  );
}
