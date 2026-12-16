import { ArrowRight, Coins, Scissors, Upload, Wand2 } from "lucide-react";
import { getTranslations } from "next-intl/server";

import {
  BUTTON_GRADIENT,
  BUTTON_SHADOW,
  GLASS_SHADOW,
  GLOW_AMBER,
} from "@/features/landing/landing-colors";
import { Link } from "@/i18n/routing";

// The top of the signed-in home: two big ways to start (import a video, clipping from a link) and
// the credit balance. Braise identity, same buttons and glass as the landing page.
export async function StartCards({ balance }: { balance: number | null }) {
  const t = await getTranslations("dashboard");
  const tc = await getTranslations("credits");

  return (
    <div className="grid gap-3">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_0.8fr]">
      <Link
        href="/projects/new"
        className="group text-on-brand focus-visible:ring-focus relative isolate flex min-h-40 flex-col justify-between overflow-hidden rounded-3xl p-6 transition-transform duration-300 outline-none hover:-translate-y-1 focus-visible:ring-4 sm:col-span-2 lg:col-span-1 lg:min-h-48"
        style={{ background: BUTTON_GRADIENT, boxShadow: BUTTON_SHADOW }}
      >
        <span
          aria-hidden="true"
          className="absolute -top-24 -right-20 -z-10 size-72 opacity-70 transition-transform duration-700 group-hover:scale-110"
          style={{ background: GLOW_AMBER }}
        />
        <span className="flex size-12 items-center justify-center rounded-2xl bg-[color-mix(in_oklab,var(--on-brand)_18%,transparent)] backdrop-blur">
          <Upload className="size-6" aria-hidden="true" />
        </span>
        <span>
          <span className="font-heading flex items-center gap-2 text-2xl font-bold tracking-tight">
            {t("uploadTitle")}
            <ArrowRight
              className="size-5 transition-transform group-hover:translate-x-1 rtl:rotate-180"
              aria-hidden="true"
            />
          </span>
          <span className="mt-1 block text-sm opacity-90">{t("uploadText")}</span>
        </span>
      </Link>

      <Link
        href="/projects/new?mode=clips"
        className="group glass focus-visible:ring-focus flex min-h-40 flex-col justify-between rounded-3xl p-6 transition-transform duration-300 outline-none hover:-translate-y-1 focus-visible:ring-4 lg:min-h-48"
        style={{ boxShadow: GLASS_SHADOW }}
      >
        <span className="bg-brand text-on-brand flex size-12 items-center justify-center rounded-2xl">
          <Scissors className="size-6" aria-hidden="true" />
        </span>
        <span>
          <span className="font-heading text-text flex items-center gap-2 text-xl font-bold tracking-tight">
            {t("clipsTitle")}
            <ArrowRight
              className="text-brand-text size-5 transition-transform group-hover:translate-x-1 rtl:rotate-180"
              aria-hidden="true"
            />
          </span>
          <span className="text-text-2 mt-1 block text-sm">{t("clipsText")}</span>
        </span>
      </Link>

      <Link
        href="/account/credits"
        className="group border-border bg-surface focus-visible:ring-focus flex min-h-40 flex-col justify-between rounded-3xl border p-6 transition-colors outline-none hover:border-[var(--brand-border)] focus-visible:ring-4 lg:min-h-48"
      >
        <span className="text-text-2 flex items-center gap-2 text-sm font-semibold">
          <Coins className="text-brand-text size-4" aria-hidden="true" />
          {t("creditsTitle")}
        </span>
        <span>
          <span className="font-heading text-text block text-5xl font-bold tracking-tight tabular-nums">
            {balance ?? "—"}
          </span>
          <span className="text-text-3 mt-1 block text-xs">{t("creditsHint")}</span>
          <span className="text-brand-text mt-3 inline-flex items-center gap-1 text-sm font-semibold">
            {tc("viewHistory")}
            <ArrowRight
              className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180"
              aria-hidden="true"
            />
          </span>
        </span>
      </Link>
    </div>
      <Link
        href="/forge"
        className="group border-border bg-surface focus-visible:ring-focus flex items-center gap-4 rounded-3xl border p-5 transition-[transform,border-color] duration-300 outline-none hover:-translate-y-1 hover:border-[var(--brand-border)] focus-visible:ring-4"
      >
        <span className="bg-brand text-on-brand flex size-12 shrink-0 items-center justify-center rounded-2xl">
          <Wand2 className="size-6" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-heading text-text flex items-center gap-2 text-lg font-bold tracking-tight">
            {t("forgeTitle")}
            <ArrowRight
              className="text-brand-text size-5 transition-transform group-hover:translate-x-1 rtl:rotate-180"
              aria-hidden="true"
            />
          </span>
          <span className="text-text-2 mt-0.5 block text-sm">{t("forgeText")}</span>
        </span>
      </Link>
    </div>
  );
}
