import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getForgeWorkspace } from "@/features/forge/service";
import { ForgeHeader } from "@/features/forge/ui/forge-header";
import { ForgeWorkspace } from "@/features/forge/ui/forge-workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function ForgeContent({ params }: { params: Promise<{ locale: string; id: string }> }) {
  await connection();
  const { locale, id } = await params;
  setRequestLocale(locale);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/${locale}/login?next=/${locale}/forge/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const workspace = await getForgeWorkspace(supabase, id);
  if (!workspace) notFound();
  const t = await getTranslations("forge");
  return (
    <>
      <ForgeHeader projectId={workspace.project.id} title={workspace.project.title} backLabel={t("back")} />
      <ForgeWorkspace data={workspace} />
    </>
  );
}

export default function ForgeProjectPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense fallback={<Skeleton className="mx-auto mt-6 h-96 w-full max-w-6xl" />}>
        <ForgeContent params={params} />
      </Suspense>
    </main>
  );
}
