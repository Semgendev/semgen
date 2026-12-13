import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { LandingPage } from "@/features/landing/landing-page";

// The display serif of the accent words (OFL 1.1, self-hosted by Next). Loaded on this page only.
const displaySerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "landing.meta" });
  return { title: t("title"), description: t("description") };
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className={displaySerif.variable}>
      <LandingPage />
    </div>
  );
}
