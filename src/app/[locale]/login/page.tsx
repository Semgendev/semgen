import { Check, ChevronLeft } from "lucide-react";
import { Instrument_Serif } from "next/font/google";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/features/auth/login-form";
import { LoginShowcase } from "@/features/auth/login-showcase";
import { safeNextPath } from "@/features/auth/schemas";
import {
  ACCENT_GRADIENT_DEEP,
  GLASS_SHADOW,
  GLOW_AMBER,
  GLOW_HERO,
  GRID_LINE_DARK,
  GRID_LINE_LIGHT,
} from "@/features/landing/landing-colors";
import { Link } from "@/i18n/routing";

// The display serif of the title (OFL 1.1, self-hosted by Next). Loaded on this page only.
const displaySerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

type SearchParams = Promise<{ next?: string; error?: string; mode?: string }>;

async function LoginContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: SearchParams;
}) {
  const { next, error, mode } = await searchParams;
  return (
    <LoginForm
      locale={locale}
      next={next ? safeNextPath(next, locale) : undefined}
      linkError={error === "link"}
      signup={mode === "signup"}
    />
  );
}

// The two tabs and the title: they depend on ?mode=, so they stream with the form.
async function Heading({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("auth");
  const { mode, next } = await searchParams;
  const signup = mode === "signup";
  const keep = next ? { next } : {};
  const tab = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-2 text-center text-sm font-semibold transition-colors ${
      active ? "bg-bg text-text shadow-sm" : "text-text-2 hover:text-text"
    }`;
  return (
    <>
      <nav
        aria-label={t("tabSignup")}
        className="bg-surface-2 border-border flex gap-1 rounded-xl border p-1"
      >
        <Link
          href={{ pathname: "/login", query: keep }}
          aria-current={signup ? undefined : "page"}
          className={tab(!signup)}
        >
          {t("tabLogin")}
        </Link>
        <Link
          href={{ pathname: "/login", query: { ...keep, mode: "signup" } }}
          aria-current={signup ? "page" : undefined}
          className={tab(signup)}
        >
          {t("tabSignup")}
        </Link>
      </nav>
      <h1 className="text-text mt-8 font-[family-name:var(--font-display)] text-[2.75rem] leading-[1.04] font-normal tracking-tight text-balance sm:text-[3.25rem]">
        {t.rich(signup ? "signupTitle" : "title", {
          accent: (chunks) => (
            <em
              className="bg-clip-text pe-1 text-transparent italic"
              style={{ backgroundImage: ACCENT_GRADIENT_DEEP }}
            >
              {chunks}
            </em>
          ),
        })}
      </h1>
      <p className="text-text-2 mt-3 text-base text-pretty">
        {t(signup ? "signupSubtitle" : "subtitle")}
      </p>
      {signup ? (
        <ul className="mt-5 flex flex-col gap-2">
          {(t.raw("perks") as string[]).map((perk) => (
            <li key={perk} className="text-text-2 flex items-center gap-2.5 text-sm">
              <span className="bg-brand text-on-brand flex size-5 shrink-0 items-center justify-center rounded-full">
                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
              </span>
              {perk}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

// Login and sign-up (same passwordless flow: Google or an e-mail link). The Braise identity of the
// landing page, in light or dark like the rest of the site: a frosted card over warm light, and
// on large screens a real SemGen result playing on the right.
export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: SearchParams;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");

  return (
    <main
      className={`${displaySerif.variable} bg-bg text-text relative isolate min-h-dvh overflow-hidden`}
    >
      {/* warm light and a fine grid, faded at the edges */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div
          className="absolute -top-40 -left-40 size-[46rem] opacity-40 blur-2xl dark:opacity-30"
          style={{ background: GLOW_HERO }}
        />
        <div
          className="absolute -right-32 -bottom-48 size-[40rem] opacity-50 blur-2xl dark:opacity-25"
          style={{ background: GLOW_AMBER }}
        />
        <div
          className="absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)] [background-size:56px_56px] dark:hidden"
          style={{
            backgroundImage: `linear-gradient(${GRID_LINE_LIGHT} 1px, transparent 1px), linear-gradient(90deg, ${GRID_LINE_LIGHT} 1px, transparent 1px)`,
          }}
        />
        <div
          className="absolute inset-0 hidden [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)] [background-size:56px_56px] dark:block"
          style={{
            backgroundImage: `linear-gradient(${GRID_LINE_DARK} 1px, transparent 1px), linear-gradient(90deg, ${GRID_LINE_DARK} 1px, transparent 1px)`,
          }}
        />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5 lg:px-10">
        <Link
          href="/"
          className="font-heading text-text focus-visible:ring-focus flex items-center gap-2 rounded-lg text-base font-bold tracking-tight outline-none focus-visible:ring-2"
        >
          <span className="bg-brand text-on-brand flex size-8 items-center justify-center rounded-xl text-sm font-bold">
            S
          </span>
          SemGen
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="text-text-2 hover:text-text hidden items-center gap-1 rounded-lg px-2 py-2 text-sm font-medium sm:flex"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("back")}
          </Link>
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-8 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:px-10 lg:py-6">
        <div
          className="glass mx-auto w-full max-w-md rounded-3xl p-6 sm:p-9"
          style={{ boxShadow: GLASS_SHADOW }}
        >
          <Suspense>
            <Heading searchParams={searchParams} />
          </Suspense>
          <div className="mt-7">
            <Suspense>
              <LoginContent locale={locale} searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="text-text-3 mt-7 text-xs leading-relaxed">
            {t.rich("consent", {
              terms: (chunks) => (
                <Link href="/terms" className="hover:text-text-2 underline underline-offset-4">
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link href="/privacy" className="hover:text-text-2 underline underline-offset-4">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>

        <LoginShowcase />
      </div>
    </main>
  );
}
