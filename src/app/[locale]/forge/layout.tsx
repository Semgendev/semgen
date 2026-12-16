import { setRequestLocale } from "next-intl/server";

import { AppHeader } from "@/components/app-header";

export default async function ForgeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}
