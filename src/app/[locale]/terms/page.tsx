import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { LegalPage, legalDoc } from "@/features/legal/legal-page";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: `${legalDoc(locale, "terms").title} · SemGen` };
}

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LegalPage locale={locale} kind="terms" />;
}
