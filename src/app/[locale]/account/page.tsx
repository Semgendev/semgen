import { ArrowRight, FolderOpen, LogOut, Palette, Plus, Receipt, Scissors } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { signOut } from "@/features/auth/actions";
import { getCreditBalance } from "@/features/credits/queries";
import { GLASS_SHADOW, GLOW_HERO } from "@/features/landing/landing-colors";
import { Link } from "@/i18n/routing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function Shortcut({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="group bg-surface border-border focus-visible:ring-focus flex min-h-16 items-center gap-3 rounded-2xl border px-4 transition-[transform,border-color] outline-none hover:-translate-y-0.5 hover:border-[var(--brand-border)] focus-visible:ring-2"
    >
      <span className="bg-surface-2 text-brand-text flex size-10 shrink-0 items-center justify-center rounded-xl">
        {icon}
      </span>
      <span className="text-text flex-1 text-sm font-semibold">{label}</span>
      <ArrowRight
        className="text-text-3 size-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180"
        aria-hidden="true"
      />
    </Link>
  );
}

async function AccountContent({ locale }: { locale: string }) {
  const t = await getTranslations("account");
  const tc = await getTranslations("credits");
  const tp = await getTranslations("projects");
  const td = await getTranslations("dashboard");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/${locale}/login`);

  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  const balance = await getCreditBalance(supabase).catch(() => null);

  return (
    <div className="flex flex-col gap-6">
      {/* profile + credits */}
      <section
        className="glass relative isolate overflow-hidden rounded-3xl p-6 sm:p-8"
        style={{ boxShadow: GLASS_SHADOW }}
      >
        <div
          aria-hidden="true"
          className="absolute -top-32 -right-24 -z-10 size-80 opacity-35 blur-xl"
          style={{ background: GLOW_HERO }}
        />
        <div className="flex flex-wrap items-center gap-4">
          <span className="bg-brand text-on-brand font-heading flex size-14 items-center justify-center rounded-2xl text-2xl font-bold uppercase">
            {email.charAt(0) || "S"}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-text text-2xl font-bold tracking-tight">
              {t("title")}
            </h1>
            <p className="text-text-2 truncate text-sm">
              {t("signedInAs")} <strong className="text-text">{email}</strong>
            </p>
          </div>
        </div>
        <div className="border-border mt-6 flex flex-wrap items-end justify-between gap-4 border-t pt-6">
          <div>
            <p className="text-text-2 text-sm font-semibold">{td("creditsTitle")}</p>
            <p className="font-heading text-text text-5xl font-bold tracking-tight tabular-nums">
              {balance ?? "—"}
            </p>
            <p className="text-text-3 mt-1 text-xs">{td("creditsHint")}</p>
          </div>
          <Link
            href="/account/credits"
            className="text-brand-text inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
          >
            {tc("viewHistory")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* shortcuts */}
      <section aria-labelledby="shortcuts-title">
        <h2
          id="shortcuts-title"
          className="text-text-3 mb-3 text-xs font-semibold tracking-[0.2em] uppercase"
        >
          {td("shortcuts")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Shortcut
            href="/projects/new"
            icon={<Plus className="size-5" aria-hidden="true" />}
            label={tp("newProject")}
          />
          <Shortcut
            href="/projects/new?mode=clips"
            icon={<Scissors className="size-5" aria-hidden="true" />}
            label={td("clipsTitle")}
          />
          <Shortcut
            href="/projects"
            icon={<FolderOpen className="size-5" aria-hidden="true" />}
            label={tp("myProjects")}
          />
          <Shortcut
            href="/account/credits"
            icon={<Receipt className="size-5" aria-hidden="true" />}
            label={tc("title")}
          />
          <Shortcut
            href="/settings/appearance"
            icon={<Palette className="size-5" aria-hidden="true" />}
            label={t("appearance")}
          />
          <form action={signOut} className="contents">
            <input type="hidden" name="locale" value={locale} />
            <button
              type="submit"
              className="group bg-surface border-border text-text-2 hover:text-danger focus-visible:ring-focus flex min-h-16 items-center gap-3 rounded-2xl border px-4 text-start transition-colors outline-none focus-visible:ring-2"
            >
              <span className="bg-surface-2 flex size-10 shrink-0 items-center justify-center rounded-xl">
                <LogOut className="size-5" aria-hidden="true" />
              </span>
              <span className="flex-1 text-sm font-semibold">{t("signOut")}</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-3xl" />}>
        <AccountContent locale={locale} />
      </Suspense>
    </main>
  );
}
