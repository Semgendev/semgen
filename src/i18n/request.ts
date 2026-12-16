import { getRequestConfig } from "next-intl/server";

import { defaultLocale, isLocale } from "./config";

type Messages = { [key: string]: unknown };

const isGroup = (value: unknown): value is Messages =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Texts missing in a language (a new feature not translated yet) fall back to English instead of
// showing a raw key.
export function withFallback(messages: Messages, fallback: Messages): Messages {
  const merged: Messages = { ...fallback };
  for (const [key, value] of Object.entries(messages)) {
    const base = fallback[key];
    merged[key] =
      isGroup(value) && isGroup(base) ? withFallback(value, base) : value;
  }
  return merged;
}

// One language file is loaded per request (plus English for the missing texts of the others).
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested && isLocale(requested) ? requested : defaultLocale;
  const messages = ((await import(`../../messages/${locale}.json`)) as unknown as { default: Messages }).default;
  if (locale === "en" || locale === "fr") return { locale, messages };
  const english = ((await import("../../messages/en.json")) as unknown as { default: Messages }).default;
  return { locale, messages: withFallback(messages, english) };
});
