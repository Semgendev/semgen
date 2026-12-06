import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { ClipForm } from "@/features/clips/clip-form";
import { ClipsPanel } from "@/features/clips/clips-panel";
import type { Clipping, ClipStep } from "@/features/clips/plan";

// Internal lab for the clipping screens (not translated on purpose, like /dev/export).
// Hidden in production unless SEMGEN_DEV_PAGES=1. ?step=cutting|ready|failed&error=not_public
export default async function DevClipsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ step?: string; error?: string }>;
}) {
  if (process.env.NODE_ENV === "production" && process.env.SEMGEN_DEV_PAGES !== "1") notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Clipping lab — /dev/clips</h1>
      <Suspense fallback={null}>
        <ClipsLab searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ClipsLab({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; error?: string }>;
}) {
  const { step = "cutting", error } = await searchParams;
  const clipping: Clipping = {
    v: 1,
    url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view",
    count: 3,
    lengthS: 30,
    step: step as ClipStep,
    clips:
      step === "cutting" || step === "ready"
        ? [
            {
              projectId: "00000000-0000-4000-8000-000000000001",
              start: 12_000,
              end: 41_000,
              title: "Le secret que personne ne dit",
              score: 9,
            },
          ]
        : [],
  };

  return (
    <>
      <ClipForm />
      <ClipsPanel
        clipping={clipping}
        job={{ status: step === "failed" ? "failed" : "running", progress: 72, error_code: error ?? null }}
        previews={{}}
      />
    </>
  );
}
