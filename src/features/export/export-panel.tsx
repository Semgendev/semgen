"use client";

import {
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  Lock,
  ScanFace,
  TriangleAlert,
  X,
  Zap,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import type { PlanId } from "@/features/billing/plans";
import { planAllows } from "@/features/billing/plans";
import { cn } from "@/lib/utils";

import { startFaceTracking } from "../reframe/actions";
import type { FaceTrackState } from "../reframe/state";
import { getExportDownloadUrl, startExport } from "./actions";
import type { ExportPreview } from "./export-preview";
import {
  EXPORT_FITS,
  EXPORT_FPS_CHOICES,
  estimateSizeMb,
  exportCost,
  exportSize,
  exportWatermark,
  fitMatters,
  otherFormats,
  qualityState,
  ratioLabel,
  type ExportFormat,
  type ExportFps,
  type ExportOptions,
  type ExportQuality,
} from "./options";
import type { RenderJob } from "./queries";

const FORMAT_KEYS = {
  "9:16": "format916",
  "4:5": "format45",
  "1:1": "format11",
  "16:9": "format169",
} as const;

const QUALITY_KEYS = { "720p": "q720", "1080p": "q1080", "4k": "q4k" } as const;

const FIT_KEYS = {
  follow: { label: "fitFollow", hint: "fitFollowHint", short: "fitFollowShort" },
  crop: { label: "fitCrop", hint: "fitCropHint", short: "fitCropShort" },
  blur: { label: "fitBlur", hint: "fitBlurHint", short: "fitBlurShort" },
} as const;

const NO_FACE_TRACK: FaceTrackState = { status: null, track: null };

type Notice = "business" | "no_4k_source" | null;

// The settings, each one a line that opens its own menu in place (one at a time): the panel keeps
// its width and never spills over the video.
type Row = "format" | "quality" | "fps" | "captions";

// The outline of a frame of the given shape, fitted in a 16 px square.
function Shape({ width, height }: { width: number; height: number }) {
  const ratio = width / height;
  const box = 16;
  const size =
    ratio >= 1 ? { width: box, height: box / ratio } : { width: box * ratio, height: box };
  return (
    <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
      <span
        className="rounded-[2px] border-[1.5px] border-current"
        style={{ width: Math.round(size.width), height: Math.round(size.height) }}
      />
    </span>
  );
}

function BusinessBadge({ label }: { label: string }) {
  return (
    <span className="bg-spark text-on-spark rounded px-1 py-px text-[9px] font-semibold tracking-wide uppercase">
      {label}
    </span>
  );
}

// One line of the panel: its name, the current choice, and the menu it opens below itself.
function SettingRow({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <div className="border-border border-b last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
        className="focus-visible:ring-focus hover:bg-surface-2/60 flex min-h-11 w-full items-center justify-between gap-3 px-4 text-start transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <span className="text-text-2 text-[13px] font-medium">{label}</span>
        <span className="text-text flex min-w-0 items-center gap-1 text-[13px] font-semibold">
          <span className="truncate">{value}</span>
          <ChevronDown
            className={cn(
              "text-text-3 size-4 shrink-0 transition-transform duration-150",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </span>
      </button>
      {open ? (
        <div
          id={bodyId}
          className="animate-in fade-in-0 slide-in-from-top-1 flex flex-col gap-2 px-4 pb-3.5 duration-150"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

// A choice inside a menu. Locked choices stay clickable: they explain what they need.
function Choice({
  selected,
  muted = false,
  onPick,
  label,
  hint,
  badge,
  ariaLabel,
  srHint,
  className,
}: {
  selected: boolean;
  muted?: boolean;
  onPick?: () => void;
  label: ReactNode;
  hint?: string;
  badge?: ReactNode;
  ariaLabel?: string;
  srHint?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={ariaLabel}
      onClick={onPick}
      className={cn(
        "focus-visible:ring-focus flex min-h-10 items-center gap-2 rounded-lg border px-2.5 py-2 text-start text-xs font-medium transition-colors outline-none focus-visible:ring-2 max-lg:min-h-11",
        selected
          ? "border-brand bg-surface-2 text-text"
          : muted
            ? "border-border text-text-3 hover:text-text-2"
            : "border-border text-text-2 hover:border-border-strong hover:text-text",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">{label}</span>
        {hint ? <span className="text-text-3 text-[11px] font-normal">{hint}</span> : null}
      </span>
      {badge}
      {selected ? <Check className="text-brand size-3.5 shrink-0" aria-hidden="true" /> : null}
      {srHint ? <span className="sr-only">{srHint}</span> : null}
    </button>
  );
}

export function ExportPanel({
  projectId,
  source,
  durationSeconds,
  plan,
  credits,
  job,
  onJob,
  onPreview,
  faceTrack = NO_FACE_TRACK,
  onFaceTrack,
  language = null,
}: {
  projectId: string;
  source: { width: number; height: number };
  durationSeconds: number;
  plan: PlanId;
  credits: number;
  job: RenderJob | null;
  onJob: (job: RenderJob | null) => void;
  // the format being picked, shown live on the video (only while the settings are on screen)
  onPreview?: (preview: ExportPreview | null) => void;
  // the auto-reframe path of the project ("follow the person"), and where its analysis is
  faceTrack?: FaceTrackState;
  onFaceTrack?: (state: FaceTrackState) => void;
  // the captions language shown in the editor (null = original)
  language?: string | null;
}) {
  const t = useTranslations("export");
  const noticeId = useId();
  const [options, setOptions] = useState<ExportOptions>({
    format: "original",
    // another shape is cut around the person, following them (centred when nobody is found)
    fit: "follow",
    quality: "1080p",
    captions: "burned",
    fps: 30,
    language: null,
  });
  const fps = options.fps;
  const [openRow, setOpenRow] = useState<Row | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  // The form shows over a finished job: always when the panel opens (a job that ended earlier only
  // leaves a download line), and after "make another export". The "ready" screen is only for a job
  // that ends while the panel is open.
  const [again, setAgain] = useState(
    job?.status === "succeeded" || job?.status === "failed" || job?.status === "cancelled",
  );
  const [busy, startTransition] = useTransition();

  const active = job?.status === "queued" || job?.status === "running";
  const showDone = !active && !again && job?.status === "succeeded";
  const showFailed = !active && !again && (job?.status === "failed" || job?.status === "cancelled");

  const size = exportSize(options, source);
  const sizeMb = estimateSizeMb(size, durationSeconds, fps);
  const cost = exportCost(options.quality, durationSeconds);
  const needsFit = fitMatters(options.format, source);
  const following = needsFit && options.fit === "follow";
  const analysing = following && faceTrack.status === "processing";
  const track = following ? faceTrack.track : null;

  const showForm = !active && !showDone;
  useEffect(() => {
    if (!onPreview) return;
    onPreview(
      showForm && (options.format !== "original" || options.captions === "none")
        ? { format: options.format, fit: options.fit, captions: options.captions, track }
        : null,
    );
  }, [onPreview, showForm, options.format, options.fit, options.captions, track]);

  // An older project was never analysed: the person is looked for the first time "follow" is
  // needed (once per panel; after a failure the user asks again).
  const asked = useRef(false);
  function analyse() {
    asked.current = true;
    onFaceTrack?.({ status: "processing", track: null });
    void startFaceTracking(projectId).then((result) => {
      if (!result.ok) onFaceTrack?.({ status: "failed", track: null });
    });
  }
  useEffect(() => {
    if (following && faceTrack.status === null && onFaceTrack && !asked.current) analyse();
  });
  // the video gets its own shape back when the panel closes
  useEffect(() => () => onPreview?.(null), [onPreview]);

  function toggle(row: Row) {
    setNotice(null);
    setOpenRow((current) => (current === row ? null : row));
  }

  function pickFormat(format: ExportFormat) {
    setOptions((o) => ({ ...o, format }));
  }

  function pickQuality(quality: ExportQuality) {
    const state = qualityState(quality, source, plan);
    if (state === "ok") {
      setNotice(null);
      setOptions((o) => ({ ...o, quality }));
    } else {
      setNotice(state === "locked" ? "business" : "no_4k_source");
    }
  }

  function pickFps(value: ExportFps) {
    if (value === 60 && !planAllows(plan, "60fps")) {
      setNotice("business");
    } else {
      setNotice(null);
      setOptions((o) => ({ ...o, fps: value }));
    }
  }

  function start() {
    setError(null);
    startTransition(async () => {
      const result = await startExport(projectId, { ...options, language });
      if (result.ok) {
        setAgain(false);
        setExpired(false);
        onJob({
          id: result.jobId,
          status: "queued",
          progress: 0,
          error_code: null,
          options: { quality: options.quality },
        });
      } else {
        setError(result.code);
      }
    });
  }

  function download() {
    if (!job) return;
    setError(null);
    startTransition(async () => {
      const result = await getExportDownloadUrl(job.id);
      if (result.ok) {
        // a plain navigation: the link answers with the file as an attachment
        window.location.assign(result.url);
      } else if (result.code === "expired") {
        setExpired(true);
      } else {
        setError("download");
      }
    });
  }

  const status = active ? t("statusRunning") : showDone ? t("statusDone") : t("statusReady");

  const header = (
    <div className="border-border flex items-start justify-between gap-2 border-b py-3 ps-4 pe-2">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <PopoverTitle className="whitespace-nowrap">{t("title")}</PopoverTitle>
          <span className="bg-surface-2 text-text-2 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap">
            <span
              className={cn(
                "size-1.5 rounded-full",
                active ? "bg-brand animate-pulse" : "bg-success",
              )}
              aria-hidden="true"
            />
            {status}
          </span>
        </div>
        {!active && !showDone ? (
          <p className="text-text-3 font-mono text-[11px] whitespace-nowrap tabular-nums">
            {t("spec", { width: size.width, height: size.height, fps })}
          </p>
        ) : null}
      </div>
      <PopoverClose
        aria-label={t("close")}
        className="text-text-2 hover:bg-surface-2 hover:text-text focus-visible:ring-focus flex size-8 shrink-0 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 max-lg:size-11"
      >
        <X className="size-4" aria-hidden="true" />
      </PopoverClose>
    </div>
  );

  if (active) {
    const percent = Math.min(100, Math.max(0, job?.progress ?? 0));
    return (
      <>
        {header}
        <div className="flex flex-col gap-3 p-4" aria-live="polite">
          <p className="text-sm font-medium tabular-nums">
            {job?.status === "queued" ? t("queued") : t("rendering", { percent })}
          </p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="bg-surface-2 h-1.5 overflow-hidden rounded-full"
          >
            <div
              className="bg-brand h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(percent, 4)}%` }}
            />
          </div>
          <p className="text-text-3 text-xs">{t("youCanWait")}</p>
        </div>
      </>
    );
  }

  if (showDone) {
    return (
      <>
        {header}
        <div className="flex flex-col gap-3 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="text-success size-5" aria-hidden="true" />
            {t("ready")}
          </p>
          {expired ? (
            <p role="alert" className="text-danger text-sm">
              {t("expired")}
            </p>
          ) : (
            <>
              <Button onClick={download} disabled={busy} className="h-10 w-full max-lg:min-h-11">
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                {t("download")}
              </Button>
              <p className="text-text-3 text-xs">{t("downloadHint")}</p>
            </>
          )}
          {error ? (
            <p role="alert" className="text-danger text-sm">
              {t(`errors.${error}`)}
            </p>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => setAgain(true)}
            className="text-text-2 h-9 w-full max-lg:min-h-11"
          >
            {t("another")}
          </Button>
        </div>
      </>
    );
  }

  const noticeBox =
    notice === "business" ? (
      <div id={noticeId} className="bg-surface-2 flex flex-col gap-1 rounded-lg p-3">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <BusinessBadge label={t("planBusiness")} />
          {t("lockedTitle")}
        </p>
        <p className="text-text-2 text-xs">{t("lockedText")}</p>
      </div>
    ) : notice === "no_4k_source" ? (
      <p id={noticeId} className="text-text-3 text-xs">
        {t("fourKUnavailable")}
      </p>
    ) : null;

  const fourK = qualityState("4k", source, plan);
  const sixtyLocked = !planAllows(plan, "60fps");
  const others = otherFormats(source);

  return (
    <>
      {header}

      {showFailed ? (
        <p role="alert" className="text-danger flex items-start gap-2 px-4 pt-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {job?.error_code === "insufficient_credits"
            ? t("errors.insufficient")
            : job?.options?.quality === "4k"
              ? t("failed")
              : t("failedFree")}
        </p>
      ) : null}

      {again && job?.status === "succeeded" ? (
        <div className="px-4 pt-3">
          {expired ? (
            <p role="alert" className="text-text-3 text-xs">
              {t("expired")}
            </p>
          ) : (
            <div className="bg-surface-2 flex items-center gap-2 rounded-lg py-1 ps-3 pe-1 text-xs">
              <CheckCircle2 className="text-success size-4 shrink-0" aria-hidden="true" />
              <span className="text-text-2 min-w-0 flex-1">{t("lastReady")}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={download}
                disabled={busy}
                className="text-brand-text h-8 px-2 text-xs font-semibold max-lg:min-h-11"
              >
                {busy ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                {t("download")}
              </Button>
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-col py-1">
        <SettingRow
          label={t("format")}
          value={
            options.format === "original"
              ? t("formatOriginal")
              : needsFit
                ? `${options.format} · ${t(FIT_KEYS[options.fit].short)}`
                : options.format
          }
          open={openRow === "format"}
          onToggle={() => toggle("format")}
        >
          <div role="radiogroup" aria-label={t("format")} className="grid grid-cols-2 gap-1.5">
            <Choice
              className="col-span-2"
              selected={options.format === "original"}
              onPick={() => pickFormat("original")}
              label={
                <>
                  <Shape {...source} />
                  {t("originalWith", { ratio: ratioLabel(source) })}
                </>
              }
            />
            {others.map((id, index) => (
              <Choice
                key={id}
                // three shapes left (a source of none of them): the last one takes the full line
                className={
                  others.length % 2 === 1 && index === others.length - 1 ? "col-span-2" : undefined
                }
                selected={options.format === id}
                onPick={() => pickFormat(id)}
                ariaLabel={t(FORMAT_KEYS[id])}
                label={
                  <>
                    <Shape width={Number(id.split(":")[0])} height={Number(id.split(":")[1])} />
                    {id}
                  </>
                }
              />
            ))}
          </div>
          {/* the framing belongs to the format: it shows (and closes) with it, for another shape only */}
          {needsFit ? (
            <div className="flex flex-col gap-1.5 pt-1">
              <span className="text-text-2 text-[11px] font-semibold tracking-wide uppercase">
                {t("fit")}
              </span>
              <div role="radiogroup" aria-label={t("fit")} className="grid grid-cols-2 gap-1.5">
                {EXPORT_FITS.map((id) => (
                  <Choice
                    key={id}
                    // the auto-reframe takes the full line, first
                    className={id === "follow" ? "col-span-2" : undefined}
                    selected={options.fit === id}
                    onPick={() => setOptions((o) => ({ ...o, fit: id }))}
                    label={
                      <>
                        {id === "follow" ? (
                          <ScanFace className="text-brand-text size-3.5" aria-hidden="true" />
                        ) : null}
                        {t(FIT_KEYS[id].label)}
                      </>
                    }
                    hint={t(FIT_KEYS[id].hint)}
                  />
                ))}
              </div>
              {following && faceTrack.status !== "ready" ? (
                <p
                  aria-live="polite"
                  className="text-text-3 flex items-center gap-1.5 text-[11px]"
                >
                  {analysing ? (
                    <>
                      <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />
                      {t("followAnalysing")}
                    </>
                  ) : faceTrack.status === "none" ? (
                    t("followNone")
                  ) : faceTrack.status === "failed" ? (
                    <>
                      {t("followFailed")}
                      <button
                        type="button"
                        onClick={analyse}
                        className="text-brand-text focus-visible:ring-focus rounded font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                      >
                        {t("followRetry")}
                      </button>
                    </>
                  ) : null}
                </p>
              ) : null}
            </div>
          ) : null}
        </SettingRow>

        <SettingRow
          label={t("quality")}
          value={t(QUALITY_KEYS[options.quality])}
          open={openRow === "quality"}
          onToggle={() => toggle("quality")}
        >
          <div
            role="radiogroup"
            aria-label={t("quality")}
            aria-describedby={notice ? noticeId : undefined}
            className="grid grid-cols-2 gap-1.5"
          >
            {(["720p", "1080p"] as const).map((id) => (
              <Choice
                key={id}
                selected={options.quality === id}
                onPick={() => pickQuality(id)}
                label={t(QUALITY_KEYS[id])}
              />
            ))}
            <Choice
              className="col-span-2"
              selected={options.quality === "4k"}
              muted={fourK !== "ok"}
              onPick={() => pickQuality("4k")}
              label={
                <>
                  {t("q4k")}
                  {fourK === "locked" ? <Lock className="size-3" aria-hidden="true" /> : null}
                </>
              }
              hint={fourK === "no_4k_source" ? t("fourKShort") : undefined}
              badge={fourK === "locked" ? <BusinessBadge label={t("planBusinessShort")} /> : null}
              srHint={fourK === "locked" ? t("planBusiness") : undefined}
            />
          </div>
          {noticeBox}
        </SettingRow>

        <SettingRow
          label={t("fps")}
          value={t("fpsValue", { fps })}
          open={openRow === "fps"}
          onToggle={() => toggle("fps")}
        >
          <div
            role="radiogroup"
            aria-label={t("fps")}
            aria-describedby={notice ? noticeId : undefined}
            className="grid grid-cols-2 gap-1.5"
          >
            {EXPORT_FPS_CHOICES.map((id) => {
              const locked = id === 60 && sixtyLocked;
              return (
                <Choice
                  key={id}
                  selected={fps === id}
                  muted={locked}
                  onPick={() => pickFps(id)}
                  label={
                    <>
                      {t("fpsValue", { fps: id })}
                      {locked ? <Lock className="size-3" aria-hidden="true" /> : null}
                    </>
                  }
                  srHint={locked ? t("planBusiness") : undefined}
                />
              );
            })}
          </div>
          {noticeBox}
        </SettingRow>

        <SettingRow
          label={t("captions")}
          value={t(options.captions === "burned" ? "captionsBurned" : "captionsRaw")}
          open={openRow === "captions"}
          onToggle={() => toggle("captions")}
        >
          <div role="radiogroup" aria-label={t("captions")} className="flex flex-col gap-1.5">
            <Choice
              selected={options.captions === "burned"}
              onPick={() => setOptions((o) => ({ ...o, captions: "burned" }))}
              label={t("captionsBurnedLong")}
              badge={
                <span className="text-success text-[10px] font-semibold whitespace-nowrap">
                  {t("recommended")}
                </span>
              }
            />
            <Choice
              selected={options.captions === "none"}
              onPick={() => setOptions((o) => ({ ...o, captions: "none" }))}
              label={t("captionsRaw")}
              hint={t("captionsRawHint")}
            />
          </div>
        </SettingRow>
      </div>

      <div className="border-border flex flex-col gap-3 border-t p-4">
        <dl className="bg-surface-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg p-3 text-xs">
          <dt className="text-text-2">{t("dimensions")}</dt>
          <dd className="text-text text-end font-mono whitespace-nowrap tabular-nums">
            {t("dimensionsValue", { width: size.width, height: size.height })}
          </dd>
          <dt className="text-text-2">{t("weight")}</dt>
          <dd className="text-text text-end font-mono whitespace-nowrap tabular-nums">
            {t("weightValue", { size: sizeMb })}
          </dd>
          <dt className="text-text-2">{t("cost")}</dt>
          <dd className="text-text text-end">
            {cost > 0 ? t("costCredits", { count: cost }) : t("costIncluded")}
          </dd>
          <dt className="text-text-2">{t("watermark")}</dt>
          <dd className="text-text text-end">
            {exportWatermark(plan) ? t("watermarkOn") : t("watermarkOff")}
          </dd>
          <dt className="text-text-2">{t("creditsLeft")}</dt>
          <dd className="text-text text-end font-mono tabular-nums">{credits}</dd>
        </dl>
        {error ? (
          <p role="alert" className="text-danger text-sm">
            {t(`errors.${error}`)}
          </p>
        ) : null}
        <Button
          onClick={start}
          // the export waits for the person to be found (else it would stay centred)
          disabled={busy || analysing}
          className="h-11 w-full rounded-lg text-sm font-semibold"
        >
          {busy || analysing ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Zap className="size-4" aria-hidden="true" />
          )}
          {analysing ? t("followWait") : showFailed ? t("retry") : t("start")}
        </Button>
      </div>
    </>
  );
}
