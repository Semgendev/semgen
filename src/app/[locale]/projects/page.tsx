import { Film, Scissors, Wand2 } from "lucide-react";
import { Instrument_Serif } from "next/font/google";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCreditBalance } from "@/features/credits/queries";
import { StartCards } from "@/features/dashboard/start-cards";
import { ACCENT_GRADIENT_DEEP } from "@/features/landing/landing-colors";
import { ProjectMenu } from "@/features/projects/project-actions";
import { ProjectStatusBadge } from "@/features/projects/project-status-badge";
import { getVideoUrls, listProjects } from "@/features/projects/service";
import { shortTitle } from "@/features/projects/short-title";
import { Link } from "@/i18n/routing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The display serif of the greeting (OFL 1.1, self-hosted by Next).
const displaySerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

type Projects = Awaited<ReturnType<typeof listProjects>>;
type VideoUrls = Awaited<ReturnType<typeof getVideoUrls>>;

async function ProjectGrid({ projects, urls }: { projects: Projects; urls: VideoUrls }) {
  const format = await getFormatter();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {projects.map((project) => (
        <li
          key={project.id}
          className="group bg-surface border-border relative flex flex-col overflow-hidden rounded-2xl border transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-[var(--brand-border)]"
        >
          <Link
            href={project.kind === "forge" ? `/forge/${project.id}` : `/projects/${project.id}`}
            className="focus-visible:ring-focus relative block aspect-[4/5] focus-visible:ring-2 focus-visible:outline-none"
          >
            <div className="bg-surface-2 absolute inset-0 overflow-hidden">
              {project.kind === "forge" ? (
                <div className="flex size-full items-center justify-center">
                  <Wand2 className="text-brand-text size-10" aria-hidden />
                </div>
              ) : project.kind === "clips" ? (
                <div className="flex size-full items-center justify-center">
                  <Scissors className="text-brand-text size-10" aria-hidden />
                </div>
              ) : urls[project.id] ? (
                <video
                  src={`${urls[project.id]}#t=0.1`}
                  preload="metadata"
                  muted
                  playsInline
                  aria-hidden
                  className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                />
              ) : null}
            </div>
            <div className="from-bg/95 via-bg/70 absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t to-transparent p-3 pe-10 pt-8">
              <span className="text-text truncate text-sm font-semibold" title={project.title}>
                {shortTitle(project.title)}
              </span>
              <div className="flex items-center gap-2">
                <ProjectStatusBadge status={project.status} />
                <time dateTime={project.created_at} className="text-text-3 truncate text-xs">
                  {format.dateTime(new Date(project.created_at), { dateStyle: "medium" })}
                </time>
              </div>
            </div>
          </Link>
          <ProjectMenu
            projectId={project.id}
            title={project.title}
            afterDelete="refresh"
            className="absolute end-1.5 bottom-1.5"
          />
        </li>
      ))}
    </ul>
  );
}

async function ProjectsContent({ locale }: { locale: string }) {
  const t = await getTranslations("projects");
  const td = await getTranslations("dashboard");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/${locale}/login?next=/${locale}/projects`);

  const [projects, balance] = await Promise.all([
    listProjects(supabase),
    getCreditBalance(supabase).catch(() => null),
  ]);
  const urls = await getVideoUrls(supabase, projects);

  return (
    <>
      <StartCards balance={balance} />
      <section aria-labelledby="recent-title" className="mt-12">
        <h2
          id="recent-title"
          className="font-heading text-text mb-4 text-xl font-bold tracking-tight"
        >
          {td("recent")}
        </h2>
        {projects.length === 0 ? (
          <div className="border-border flex flex-col items-center gap-3 rounded-3xl border border-dashed px-6 py-14 text-center">
            <span className="bg-surface-2 text-brand-text flex size-14 items-center justify-center rounded-2xl">
              <Film className="size-7" aria-hidden />
            </span>
            <p className="font-heading text-text text-lg font-bold">{td("emptyTitle")}</p>
            <p className="text-text-2 max-w-sm text-sm">{t("emptyList")}</p>
          </div>
        ) : (
          <ProjectGrid projects={projects} urls={urls} />
        )}
      </section>
    </>
  );
}

// The signed-in home ("My studio"): a greeting, the two ways to start, the credits, then the projects.
export default async function ProjectsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const td = await getTranslations("dashboard");

  return (
    <main
      className={`${displaySerif.variable} mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pt-8 pb-16 sm:px-6 sm:pt-12`}
    >
      <header className="mb-8">
        <p className="text-brand-text text-xs font-semibold tracking-[0.2em] uppercase">
          {td("eyebrow")}
        </p>
        <h1 className="text-text mt-2 font-[family-name:var(--font-display)] text-4xl leading-[1.05] font-normal tracking-tight sm:text-5xl">
          {td.rich("title", {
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
      </header>
      <Suspense
        fallback={
          <div className="flex flex-col gap-12">
            <Skeleton className="h-48 w-full rounded-3xl" />
            <Skeleton className="h-64 w-full rounded-3xl" />
          </div>
        }
      >
        <ProjectsContent locale={locale} />
      </Suspense>
    </main>
  );
}
