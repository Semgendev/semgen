"use client";

import { ArrowLeft, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { ProjectMenu } from "@/features/projects/project-actions";
import { Link, useRouter } from "@/i18n/routing";

import { duplicateForgeProject } from "../actions";
import { ErrorText, SecondaryButton } from "./common";

// Title bar of a ClipForge project: back to the list, rename / delete, duplicate.
export function ForgeHeader({ projectId, title, backLabel }: { projectId: string; title: string; backLabel: string }) {
  const t = useTranslations("forge");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function duplicate() {
    setBusy(true);
    const result = await duplicateForgeProject(projectId);
    setBusy(false);
    if (result.ok) router.push(`/forge/${result.data.projectId}`);
    else setError(result.code);
  }

  return (
    <div className="border-border bg-surface/70 border-b backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/forge" className="text-text-2 hover:text-text focus-visible:ring-focus inline-flex items-center gap-1 rounded-md text-sm outline-none focus-visible:ring-2">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          <span className="hidden sm:inline">{backLabel}</span>
        </Link>
        <p className="text-text min-w-0 flex-1 truncate font-semibold">{title}</p>
        <SecondaryButton onClick={() => void duplicate()} disabled={busy} label={t("duplicate")}>
          <Copy className="size-4" aria-hidden />
          <span className="hidden sm:inline">{t("duplicate")}</span>
        </SecondaryButton>
        <ProjectMenu projectId={projectId} title={title} afterDelete="list" listHref="/forge" />
      </div>
      <div className="mx-auto max-w-6xl px-4">
        <ErrorText code={error} />
      </div>
    </div>
  );
}
