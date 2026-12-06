import { getTranslations, setRequestLocale } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { ClipForm } from "@/features/clips/clip-form";
import { UploadForm } from "@/features/projects/upload-form";

export default async function NewProjectPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("projects");
  const tc = await getTranslations("clips");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center p-4 sm:p-6">
      <Card className="rounded-xl">
        <CardHeader>
          <h1 className="text-2xl leading-none font-semibold">{t("newTitle")}</h1>
          <CardDescription>{t("newSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <UploadForm />
        </CardContent>
      </Card>
      {/* a long video by link: the AI cuts it into short clips (features/clips) */}
      <Card className="mt-6 rounded-xl">
        <CardHeader>
          <h2 className="text-xl leading-none font-semibold">{tc("formTitle")}</h2>
          <CardDescription>{tc("formSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ClipForm />
        </CardContent>
      </Card>
    </main>
  );
}
