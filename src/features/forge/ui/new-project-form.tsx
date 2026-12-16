"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useRouter } from "@/i18n/routing";

import { createForgeProject } from "../actions";
import { ErrorText, fieldClass, PrimaryButton } from "./common";

export function NewForgeProjectForm() {
  const t = useTranslations("forge.home");
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const result = await createForgeProject(name.trim() || t("defaultName"));
    if (result.ok) {
      router.push(`/forge/${result.data.projectId}`);
      return;
    }
    setBusy(false);
    setError(result.code);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
      className="flex flex-col gap-2 sm:flex-row"
    >
      <label htmlFor="forge-name" className="sr-only">
        {t("nameLabel")}
      </label>
      <div className="relative flex-1">
        <Sparkles className="text-brand-text pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" aria-hidden />
        <input id="forge-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder={t("namePlaceholder")} className={`${fieldClass} min-h-11 ps-9 text-base`} />
      </div>
      <PrimaryButton busy={busy} onClick={() => void create()} className="min-h-11">
        {t("create")}
        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
      </PrimaryButton>
      <ErrorText code={error} />
    </form>
  );
}
