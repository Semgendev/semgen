import { z } from "zod";

import { Link } from "@/i18n/routing";

import en from "../../../messages/legal/en.json";
import fr from "../../../messages/legal/fr.json";

// Legal documents: written in French and English only (a translation of a legal text must be
// checked by a person); every other interface language shows the English one.
const sectionSchema = z.object({ h: z.string(), p: z.string() });
const docSchema = z.object({
  title: z.string(),
  intro: z.string(),
  sections: z.array(sectionSchema),
});
const legalSchema = z.object({
  updated: z.string(),
  back: z.string(),
  privacy: docSchema,
  terms: docSchema,
});

const LEGAL = { fr: legalSchema.parse(fr), en: legalSchema.parse(en) };

export function legalDoc(locale: string, kind: "privacy" | "terms") {
  const legal = locale === "fr" ? LEGAL.fr : LEGAL.en;
  return {
    ...legal[kind],
    updated: legal.updated,
    back: legal.back,
    lang: locale === "fr" ? "fr" : "en",
  };
}

export function LegalPage({ locale, kind }: { locale: string; kind: "privacy" | "terms" }) {
  const doc = legalDoc(locale, kind);
  return (
    <main lang={doc.lang} className="mx-auto w-full max-w-2xl px-5 py-12">
      <Link href="/" className="text-brand-text text-sm font-medium hover:underline">
        ← {doc.back}
      </Link>
      <h1 className="font-heading text-text mt-6 text-3xl font-bold tracking-tight">{doc.title}</h1>
      <p className="text-text-3 mt-2 text-sm">{doc.updated}</p>
      <p className="text-text-2 mt-6">{doc.intro}</p>
      {doc.sections.map((section) => (
        <section key={section.h} className="mt-8">
          <h2 className="text-text text-lg font-semibold">{section.h}</h2>
          <p className="text-text-2 mt-2 leading-relaxed">{section.p}</p>
        </section>
      ))}
    </main>
  );
}
