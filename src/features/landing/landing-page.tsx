import {
  ArrowRight,
  Briefcase,
  Captions,
  Check,
  Clapperboard,
  Crop,
  Download,
  Film,
  GraduationCap,
  ImagePlus,
  Languages,
  Link2,
  Plus,
  Scissors,
  Sparkles,
  Upload,
  Users,
  Wand2,
  Wifi,
} from "lucide-react";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";

import { Link } from "@/i18n/routing";
import { withBasePath } from "@/lib/base-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AutoplayVideo } from "./autoplay-video";
import { BeforeAfter } from "./before-after";
import { HeroPhone } from "./hero-phone";
import {
  ACCENT_GRADIENT,
  ACCENT_GRADIENT_DEEP,
  BUTTON_GRADIENT,
  BUTTON_SHADOW,
  GLASS_SHADOW,
  GLOW_HERO,
  GLOW_SOFT,
  GRID_LINE_DARK,
  GRID_LINE_LIGHT,
} from "./landing-colors";
import { LandingHeader } from "./landing-header";
import { Reveal } from "./reveal";

const SHOWCASE = ["captions", "counter", "step", "map", "repeat", "page", "object"] as const;

const FEATURES = [
  { key: "captions", icon: Captions },
  { key: "transcription", icon: Wand2 },
  { key: "edit", icon: Scissors },
  { key: "broll", icon: ImagePlus },
  { key: "reframe", icon: Crop },
  { key: "translate", icon: Languages },
  { key: "clips", icon: Link2 },
  { key: "export", icon: Download },
  { key: "light", icon: Wifi },
] as const;

const AUDIENCE = [
  { key: "creators", icon: Clapperboard },
  { key: "business", icon: Briefcase },
  { key: "coaches", icon: GraduationCap },
  { key: "agencies", icon: Users },
] as const;

const STEPS = [
  { key: "step1", icon: Upload },
  { key: "step2", icon: Sparkles },
  { key: "step3", icon: Film },
] as const;

const FAQ = [1, 2, 3, 4, 5, 6] as const;

function PrimaryButton({
  href,
  children,
  large = false,
}: {
  href: string;
  children: ReactNode;
  large?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`focus-visible:ring-focus group text-on-brand inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:outline-none active:translate-y-0 ${large ? "min-h-13 px-7 text-base" : "min-h-11 px-4 text-sm"}`}
      style={{ background: BUTTON_GRADIENT, boxShadow: BUTTON_SHADOW }}
    >
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
    </Link>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-brand-text text-sm font-semibold tracking-[0.14em] uppercase">{children}</p>
  );
}

function SectionTitle({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="font-heading text-text mt-3 text-3xl font-bold tracking-tight text-balance sm:text-4xl lg:text-5xl">
        {title}
      </h2>
      {subtitle && <p className="text-text-2 mt-4 text-lg text-pretty">{subtitle}</p>}
    </Reveal>
  );
}

// Buttons of the header: they depend on the session, so they stream in after the page.
async function HeaderActions() {
  const t = await getTranslations("landing.nav");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) return <PrimaryButton href="/projects">{t("dashboard")}</PrimaryButton>;
  return (
    <>
      <Link
        href="/login"
        className="text-text hover:bg-surface-2 border-border inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-semibold transition-colors md:border-transparent"
      >
        {t("login")}
      </Link>
      <PrimaryButton href="/login?mode=signup">{t("start")}</PrimaryButton>
    </>
  );
}

// The year of the footer: read at request time (a prerendered page must not freeze the clock).
async function CurrentYear() {
  await connection();
  return <>{new Date().getFullYear()}</>;
}

export async function LandingPage() {
  const t = await getTranslations("landing");

  const links = [
    { href: "#examples", label: t("nav.examples") },
    { href: "#features", label: t("nav.features") },
    { href: "#how", label: t("nav.how") },
    { href: "#faq", label: t("nav.faq") },
  ];

  const startFallback = <PrimaryButton href="/login?mode=signup">{t("nav.start")}</PrimaryButton>;

  return (
    <div className="bg-bg text-text relative min-h-screen overflow-x-clip">
      <a
        href="#main"
        className="bg-brand text-on-brand sr-only z-50 rounded-lg px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t("nav.skip")}
      </a>

      <LandingHeader
        links={links}
        menuLabel={t("nav.menu")}
        closeLabel={t("nav.close")}
        actions={
          <Suspense fallback={startFallback}>
            <HeaderActions />
          </Suspense>
        }
      />

      <main id="main">
        {/* ——— Hero ——— */}
        <section className="relative isolate px-5 pt-28 pb-20 sm:pt-32 lg:pt-36 lg:pb-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)] dark:hidden"
            style={{
              backgroundImage: `linear-gradient(${GRID_LINE_LIGHT} 1px, transparent 1px), linear-gradient(90deg, ${GRID_LINE_LIGHT} 1px, transparent 1px)`,
              backgroundSize: "44px 44px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 hidden [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)] dark:block"
            style={{
              backgroundImage: `linear-gradient(${GRID_LINE_DARK} 1px, transparent 1px), linear-gradient(90deg, ${GRID_LINE_DARK} 1px, transparent 1px)`,
              backgroundSize: "44px 44px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[34rem] w-[60rem] -translate-x-1/2 opacity-60 blur-3xl"
            style={{ background: GLOW_SOFT }}
          />

          <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
            <div className="text-center lg:text-start">
              <Reveal>
                <span
                  className="border-border bg-bg/70 text-text-2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur sm:text-sm"
                  style={{ boxShadow: GLASS_SHADOW }}
                >
                  <span className="bg-brand size-2 animate-pulse rounded-full" />
                  {t("hero.badge")}
                </span>
              </Reveal>
              <Reveal delay={0.08}>
                <h1 className="font-heading text-text mt-6 text-[2.6rem] leading-[1.04] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-[4.4rem]">
                  {t("hero.title")}{" "}
                  <span
                    className="bg-clip-text pe-2 font-[family-name:var(--font-display)] font-normal text-transparent italic dark:hidden"
                    style={{ backgroundImage: ACCENT_GRADIENT_DEEP }}
                  >
                    {t("hero.titleAccent")}
                  </span>
                  <span
                    className="hidden bg-clip-text pe-2 font-[family-name:var(--font-display)] font-normal text-transparent italic dark:inline"
                    style={{ backgroundImage: ACCENT_GRADIENT }}
                  >
                    {t("hero.titleAccent")}
                  </span>
                </h1>
              </Reveal>
              <Reveal delay={0.16}>
                <p className="text-text-2 mx-auto mt-6 max-w-xl text-lg text-pretty sm:text-xl lg:mx-0">
                  {t("hero.subtitle")}
                </p>
              </Reveal>
              <Reveal delay={0.24}>
                <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                  <PrimaryButton href="/login?mode=signup" large>
                    {t("hero.ctaPrimary")}
                  </PrimaryButton>
                  <a
                    href="#result"
                    className="border-border bg-bg/60 text-text hover:bg-surface-2 inline-flex min-h-13 items-center justify-center gap-2 rounded-xl border px-6 text-base font-semibold backdrop-blur transition-colors"
                  >
                    {t("hero.ctaSecondary")}
                  </a>
                </div>
              </Reveal>
              <Reveal delay={0.32}>
                <ul className="text-text-2 mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm lg:justify-start">
                  {(["trust1", "trust2", "trust3"] as const).map((k) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <Check className="text-brand-text size-4" />
                      {t(`hero.${k}`)}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>

            <HeroPhone
              videoLabel={t("hero.videoLabel")}
              chips={{
                transcription: t("hero.chipTranscription"),
                styles: t("hero.chipStyles"),
                edit: t("hero.chipEdit"),
                broll: t("hero.chipBroll"),
              }}
            />
          </div>
        </section>

        {/* ——— Figures ——— */}
        <section className="px-5">
          <Reveal className="border-border bg-surface/70 mx-auto grid max-w-5xl grid-cols-2 gap-px overflow-hidden rounded-3xl border backdrop-blur lg:grid-cols-4">
            {[
              { value: "40", label: t("stats.styles") },
              { value: "108", label: t("stats.translate") },
              { value: "99", label: t("stats.transcribe") },
              { value: t("stats.oneClickValue"), label: t("stats.oneClick") },
            ].map((s) => (
              <div
                key={s.label}
                className="bg-bg/60 flex flex-col items-center gap-1 px-4 py-7 text-center"
              >
                <span
                  className="font-heading bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl"
                  style={{ backgroundImage: ACCENT_GRADIENT_DEEP }}
                >
                  {s.value}
                </span>
                <span className="text-text-2 text-sm">{s.label}</span>
              </div>
            ))}
          </Reveal>
        </section>

        {/* ——— Before / after ——— */}
        <section id="result" className="scroll-mt-24 px-5 py-24 lg:py-32">
          <SectionTitle
            eyebrow={t("beforeAfter.eyebrow")}
            title={t("beforeAfter.title")}
            subtitle={t("beforeAfter.subtitle")}
          />
          <Reveal delay={0.1} className="relative mt-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[30rem] -translate-1/2 opacity-60 blur-3xl"
              style={{ background: GLOW_HERO }}
            />
            <BeforeAfter
              beforeLabel={t("beforeAfter.before")}
              afterLabel={t("beforeAfter.after")}
              handleLabel={t("beforeAfter.handle")}
            />
          </Reveal>
        </section>

        {/* ——— Showcase ——— */}
        <section
          id="examples"
          className="bg-surface/50 border-border scroll-mt-24 border-y px-5 py-24 lg:py-32"
        >
          <SectionTitle
            eyebrow={t("showcase.eyebrow")}
            title={t("showcase.title")}
            subtitle={t("showcase.subtitle")}
          />
          <div className="mx-auto mt-14 flex max-w-6xl snap-x snap-mandatory gap-4 overflow-x-auto pb-4 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
            {SHOWCASE.map((key, i) => (
              <Reveal
                key={key}
                delay={(i % 4) * 0.06}
                className={`w-[70%] shrink-0 snap-center sm:w-auto ${i === 0 ? "lg:row-span-2" : ""}`}
              >
                <article className="group border-border bg-bg flex h-full flex-col overflow-hidden rounded-3xl border transition-transform duration-300 hover:-translate-y-1">
                  {/* the tall first card: its video fills all the height left by the text */}
                  <div
                    className={`overflow-hidden ${i === 0 ? "aspect-[4/5] lg:aspect-auto lg:min-h-0 lg:flex-1" : "aspect-[4/5]"}`}
                  >
                    <AutoplayVideo
                      src={withBasePath(`/landing/f-${key}.mp4`)}
                      poster={withBasePath(`/landing/f-${key}.jpg`)}
                      label={t(`showcase.items.${key}.title`)}
                      className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="font-heading text-text text-lg font-bold">
                      {t(`showcase.items.${key}.title`)}
                    </h3>
                    <p className="text-text-2 mt-1.5 text-sm">{t(`showcase.items.${key}.text`)}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ——— Features ——— */}
        <section id="features" className="scroll-mt-24 px-5 py-24 lg:py-32">
          <SectionTitle
            eyebrow={t("features.eyebrow")}
            title={t("features.title")}
            subtitle={t("features.subtitle")}
          />
          <div className="mx-auto mt-14 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, icon: Icon }, i) => (
              <Reveal key={key} delay={(i % 3) * 0.07}>
                <article className="group border-border bg-surface/60 hover:border-brand-border relative h-full overflow-hidden rounded-3xl border p-6 backdrop-blur transition-colors duration-300">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -end-16 -top-16 size-48 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
                    style={{ background: GLOW_SOFT }}
                  />
                  <span className="bg-brand text-on-brand flex size-11 items-center justify-center rounded-2xl">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="font-heading text-text mt-5 flex items-center gap-2 text-lg font-bold">
                    {t(`features.${key}.title`)}
                    {key === "clips" && (
                      <span className="border-brand-border text-brand-text rounded-full border px-2 py-0.5 text-xs font-semibold">
                        {t("features.clips.badge")}
                      </span>
                    )}
                  </h3>
                  <p className="text-text-2 mt-2 text-[0.95rem] leading-relaxed">
                    {t(`features.${key}.text`)}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ——— How it works ——— */}
        <section
          id="how"
          className="bg-surface/50 border-border scroll-mt-24 border-y px-5 py-24 lg:py-32"
        >
          <SectionTitle eyebrow={t("how.eyebrow")} title={t("how.title")} />
          <ol className="mx-auto mt-14 grid max-w-5xl gap-4 md:grid-cols-3">
            {STEPS.map(({ key, icon: Icon }, i) => (
              <Reveal key={key} delay={i * 0.1}>
                <li className="border-border bg-bg relative h-full rounded-3xl border p-7">
                  <span
                    className="absolute end-6 top-4 bg-clip-text font-[family-name:var(--font-display)] text-6xl text-transparent italic opacity-80"
                    style={{ backgroundImage: ACCENT_GRADIENT }}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <span className="bg-surface-2 text-brand-text flex size-11 items-center justify-center rounded-2xl">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="font-heading text-text mt-5 text-xl font-bold">
                    {t(`how.${key}.title`)}
                  </h3>
                  <p className="text-text-2 mt-2">{t(`how.${key}.text`)}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ——— Audience ——— */}
        <section className="px-5 py-24 lg:py-32">
          <SectionTitle eyebrow={t("audience.eyebrow")} title={t("audience.title")} />
          <div className="mx-auto mt-14 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCE.map(({ key, icon: Icon }, i) => (
              <Reveal key={key} delay={i * 0.06}>
                <article className="border-border bg-surface/60 h-full rounded-3xl border p-6">
                  <Icon className="text-brand-text size-6" />
                  <h3 className="font-heading text-text mt-4 text-lg font-bold">
                    {t(`audience.${key}.title`)}
                  </h3>
                  <p className="text-text-2 mt-1.5 text-sm">{t(`audience.${key}.text`)}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ——— FAQ ——— */}
        <section id="faq" className="scroll-mt-24 px-5 pb-24 lg:pb-32">
          <SectionTitle eyebrow={t("faq.eyebrow")} title={t("faq.title")} />
          <div className="mx-auto mt-12 flex max-w-3xl flex-col gap-3">
            {FAQ.map((n) => (
              <Reveal key={n}>
                <details className="group border-border bg-surface/60 open:bg-surface rounded-2xl border transition-colors">
                  <summary className="text-text focus-visible:ring-focus flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-start font-semibold focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    {t(`faq.q${n}`)}
                    <Plus className="text-brand-text size-5 shrink-0 transition-transform duration-300 group-open:rotate-45" />
                  </summary>
                  <p className="text-text-2 px-5 pb-5 leading-relaxed">{t(`faq.a${n}`)}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ——— Final call ——— */}
        <section className="px-5 pb-24">
          <Reveal className="relative isolate mx-auto max-w-5xl overflow-hidden rounded-[2rem] px-6 py-16 text-center sm:px-12 sm:py-20">
            <div
              aria-hidden="true"
              className="bg-surface border-border absolute inset-0 -z-20 rounded-[2rem] border"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1/2 left-1/2 -z-10 size-[40rem] -translate-x-1/2 opacity-70 blur-3xl"
              style={{ background: GLOW_HERO }}
            />
            <h2 className="font-heading text-text mx-auto max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
              {t("cta.title")}
            </h2>
            <p className="text-text-2 mx-auto mt-5 max-w-xl text-lg">{t("cta.subtitle")}</p>
            <div className="mt-9 flex justify-center">
              <PrimaryButton href="/login?mode=signup" large>
                {t("cta.button")}
              </PrimaryButton>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-border border-t px-5 py-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xs">
            <p className="font-heading text-text flex items-center gap-2 text-lg font-bold">
              <span className="bg-brand text-on-brand flex size-8 items-center justify-center rounded-xl text-sm font-black">
                S
              </span>
              SemGen Studio
            </p>
            <p className="text-text-2 mt-3 text-sm">{t("footer.tagline")}</p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-sm">
            <div>
              <p className="text-text font-semibold">{t("footer.product")}</p>
              <ul className="text-text-2 mt-3 flex flex-col gap-2">
                {links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="hover:text-text">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-text font-semibold">{t("footer.legal")}</p>
              <ul className="text-text-2 mt-3 flex flex-col gap-2">
                <li>
                  <Link href="/privacy" className="hover:text-text">
                    {t("footer.privacy")}
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-text">
                    {t("footer.terms")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <p className="text-text-3 mx-auto mt-10 max-w-6xl text-xs">
          ©{" "}
          <Suspense fallback={null}>
            <CurrentYear />
          </Suspense>{" "}
          SemGen Studio. {t("footer.rights")}
        </p>
      </footer>
    </div>
  );
}
