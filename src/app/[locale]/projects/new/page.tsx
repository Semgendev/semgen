import { Scissors, Upload } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { ClipForm } from "@/features/clips/clip-form";
import { UploadForm } from "@/features/projects/upload-form";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type Mode = "upload" | "clips";

async function NewProjectContent({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { locale } = await params;
  const { mode: rawMode } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("projects");
  const tc = await getTranslations("clips");
  const mode: Mode = rawMode === "clips" ? "clips" : "upload";

  const tabs = [
    { id: "upload" as const, href: "/projects/new", label: t("tabUpload"), Icon: Upload },
    {
      id: "clips" as const,
      href: "/projects/new?mode=clips",
      label: t("tabClips"),
      Icon: Scissors,
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center p-4 sm:p-6">
      {/* two entry points, side by side at the top so "Clipping" is never below the fold */}
      <nav
        aria-label={t("modeLabel")}
        className="bg-surface-2 border-border mb-4 grid grid-cols-2 gap-1 rounded-xl border p-1"
      >
        {tabs.map(({ id, href, label, Icon }) => (
          <Link
            key={id}
            href={href}
            replace
            aria-current={mode === id ? "page" : undefined}
            className={cn(
              "focus-visible:ring-focus flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
              mode === id ? "bg-surface text-text shadow-sm" : "text-text-2 hover:text-text",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      {mode === "upload" ? (
        <Card className="rounded-xl">
          <CardHeader>
            <h1 className="text-2xl leading-none font-semibold">{t("newTitle")}</h1>
            <CardDescription>{t("newSubtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <UploadForm />
          </CardContent>
        </Card>
      ) : (
        /* a long video by link: the AI cuts it into short clips (features/clips) */
        <Card className="rounded-xl">
          <CardHeader>
            <h1 className="text-2xl leading-none font-semibold">{tc("formTitle")}</h1>
            <CardDescription>{tc("formSubtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ClipForm />
          </CardContent>
        </Card>
      )}
    </main>
  );
}

// ?mode= is read inside Suspense, so the page shell can still be prerendered.
export default function NewProjectPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <NewProjectContent {...props} />
    </Suspense>
  );
}
