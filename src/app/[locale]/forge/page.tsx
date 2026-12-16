import { CheckCircle2, Clapperboard, Eye, Mic, PenLine, Wand2 } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { listForgeProjects } from "@/features/forge/service";
import { NewForgeProjectForm } from "@/features/forge/ui/new-project-form";
import { Link } from "@/i18n/routing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PILLARS = [
  { key: "see", icon: Eye },
  { key: "write", icon: PenLine },
  { key: "voice", icon: Mic },
  { key: "produce", icon: Clapperboard },
] as const;

async function ForgeHome({ locale }: { locale: string }) {
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/${locale}/login?next=/${locale}/forge`);
  const [t, format, projects] = await Promise.all([getTranslations("forge"), getFormatter(), listForgeProjects(supabase)]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-24 sm:px-6 lg:px-8">
      <section className="border-border bg-surface relative overflow-hidden rounded-3xl border p-6 sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--brand)_30%,transparent),transparent_70%)]" />
        <p className="text-brand-text flex items-center gap-2 text-xs font-semibold tracking-widest uppercase">
          <Wand2 className="size-4" aria-hidden />
          ClipForge Studio
        </p>
        <h1 className="font-heading text-text mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">{t("home.title")}</h1>
        <p className="text-text-2 mt-3 max-w-2xl text-base sm:text-lg">{t("home.subtitle")}</p>
        <div className="mt-6 max-w-2xl">
          <NewForgeProjectForm />
        </div>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map(({ key, icon: Icon }) => (
            <li key={key} className="bg-surface-2 rounded-2xl p-4">
              <Icon className="text-brand-text size-5" aria-hidden />
              <p className="text-text mt-2 text-sm font-semibold">{t(`home.pillars.${key}.title`)}</p>
              <p className="text-text-2 mt-1 text-xs">{t(`home.pillars.${key}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="font-heading text-text text-xl font-bold tracking-tight">{t("home.recent")}</h2>
        {projects.length === 0 ? (
          <p className="text-text-2 mt-3 text-sm">{t("home.empty")}</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <li key={project.id}>
                <Link
                  href={`/forge/${project.id}`}
                  className="border-border bg-surface hover:border-brand-border focus-visible:ring-focus flex h-full flex-col gap-3 rounded-2xl border p-4 transition-[transform,border-color] outline-none hover:-translate-y-0.5 focus-visible:ring-2"
                >
                  <span className="text-text line-clamp-2 font-semibold">{project.title}</span>
                  <span className="bg-surface-2 h-1.5 overflow-hidden rounded-full" aria-hidden>
                    <span className="bg-brand block h-full rounded-full" style={{ width: `${(project.step / 9) * 100}%` }} />
                  </span>
                  <span className="text-text-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1">
                      {project.produced ? <CheckCircle2 className="text-success size-3.5" aria-hidden /> : null}
                      {project.produced ? t("home.produced") : t("home.atStep", { step: project.step, name: t(`steps.${["references", "analysis", "direction", "script", "subtitles", "voice", "audio", "production", "export"][project.step - 1] ?? "references"}`) })}
                    </span>
                    <time dateTime={project.updatedAt}>{format.dateTime(new Date(project.updatedAt), { dateStyle: "medium" })}</time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default async function ForgePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense fallback={<Skeleton className="mx-auto mt-8 h-80 w-full max-w-6xl" />}>
        <ForgeHome locale={locale} />
      </Suspense>
    </main>
  );
}
