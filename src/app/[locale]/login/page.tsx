import { Instrument_Serif } from "next/font/google";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { LoginForm } from "@/features/auth/login-form";
import { LoginShowcase } from "@/features/auth/login-showcase";
import { Link } from "@/i18n/routing";
import { safeNextPath } from "@/features/auth/schemas";

// The display serif of the login title (OFL 1.1, self-hosted by Next). Loaded on this page only.
const displaySerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

async function LoginContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <LoginForm
      locale={locale}
      next={next ? safeNextPath(next, locale) : undefined}
      linkError={error === "link"}
    />
  );
}

// Login: frosted glass over slow colour clouds. Left, the card (Google first, then the e-mail
// link); right (large screens), a real SemGen result playing with its captions.
export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");

  return (
    // always dark: pure black under the glass, light text, whatever the visitor's theme
    <div className="dark">
      <main
        data-palette="cobalt"
        className={`${displaySerif.variable} bg-pitch relative isolate min-h-dvh overflow-hidden`}
      >
        {/* colour clouds */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="aurora-blob bg-brand top-[-12%] left-[-10%] size-[42rem] opacity-[0.12]" />
          <div className="aurora-blob bg-spark right-[-14%] bottom-[-18%] size-[36rem] opacity-[0.07] [animation-delay:-8s]" />
          <div className="aurora-blob bg-info top-[30%] left-[35%] size-[26rem] opacity-[0.05] [animation-delay:-15s]" />
          {/* a fine grid, faded at the edges */}
          <div className="absolute inset-0 [background-image:linear-gradient(color-mix(in_oklab,var(--text)_6%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklab,var(--text)_6%,transparent)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)] [background-size:56px_56px]" />
        </div>

        <div className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:px-10">
          <div className="glass mx-auto w-full max-w-md rounded-3xl p-7 sm:p-9">
            <p className="font-heading text-text flex items-center gap-2 text-sm font-semibold tracking-tight">
              <span className="bg-brand text-on-brand flex size-7 items-center justify-center rounded-lg text-xs font-bold">
                S
              </span>
              SemGen
            </p>
            <h1 className="text-text mt-8 font-[family-name:var(--font-display)] text-5xl leading-[1.05] font-normal tracking-tight sm:text-[3.4rem]">
              {t.rich("title", {
                accent: (chunks) => <em className="text-brand-text italic">{chunks}</em>,
              })}
            </h1>
            <p className="text-text-2 mt-3 text-base">{t("subtitle")}</p>
            <div className="mt-8">
              <Suspense>
                <LoginContent locale={locale} searchParams={searchParams} />
              </Suspense>
            </div>
            <p className="text-text-3 mt-8 flex gap-4 text-xs">
              <Link
                href="/privacy"
                className="hover:text-text-2 underline-offset-4 hover:underline"
              >
                {t("privacy")}
              </Link>
              <Link href="/terms" className="hover:text-text-2 underline-offset-4 hover:underline">
                {t("terms")}
              </Link>
            </p>
          </div>

          <LoginShowcase />
        </div>
      </main>
    </div>
  );
}
