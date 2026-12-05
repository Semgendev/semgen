// The languages a project can be translated into, grouped by region, and the one-click packs.
// Codes are ISO 639-1 (or 639-3 when there is none, e.g. "fon"), as the database accepts them.

export const REGION_IDS = ["africa", "europe", "asia", "americas"] as const;
export type RegionId = (typeof REGION_IDS)[number];

// Africa first: SemGen is made in Benin and the continent is poorly served elsewhere.
export const LANGUAGES_BY_REGION: Record<RegionId, readonly string[]> = {
  africa: [
    "fr",
    "en",
    "ar",
    "pt",
    "sw",
    "ha",
    "yo",
    "ig",
    "fon",
    "ee",
    "wo",
    "ff",
    "bm",
    "tw",
    "ln",
    "kg",
    "am",
    "om",
    "ti",
    "so",
    "rw",
    "rn",
    "lg",
    "mg",
    "sn",
    "ny",
    "zu",
    "xh",
    "st",
    "tn",
    "af",
  ],
  europe: [
    "en",
    "fr",
    "es",
    "pt",
    "de",
    "it",
    "nl",
    "pl",
    "ro",
    "el",
    "sv",
    "da",
    "nb",
    "fi",
    "cs",
    "sk",
    "hu",
    "bg",
    "hr",
    "sr",
    "sl",
    "bs",
    "sq",
    "mk",
    "uk",
    "ru",
    "be",
    "lt",
    "lv",
    "et",
    "ca",
    "eu",
    "gl",
    "ga",
    "cy",
    "is",
    "mt",
    "lb",
  ],
  asia: [
    "zh",
    "ja",
    "ko",
    "hi",
    "bn",
    "ur",
    "pa",
    "ta",
    "te",
    "mr",
    "gu",
    "kn",
    "ml",
    "si",
    "ne",
    "th",
    "vi",
    "id",
    "ms",
    "fil",
    "my",
    "km",
    "lo",
    "ar",
    "fa",
    "he",
    "tr",
    "az",
    "kk",
    "uz",
    "ky",
    "tg",
    "ka",
    "hy",
    "mn",
    "ps",
    "ku",
  ],
  americas: ["en", "es", "pt", "fr", "ht", "qu", "gn", "mi", "sm", "haw"],
};

// Every language once, in the order of the regions.
export const ALL_LANGUAGES: readonly string[] = [
  ...new Set(REGION_IDS.flatMap((r) => LANGUAGES_BY_REGION[r])),
];

// Few texts to learn from: the AI translation can have mistakes there, the user is told so.
export const BETA_LANGUAGES: ReadonlySet<string> = new Set([
  "fon",
  "ee",
  "bm",
  "ff",
  "tw",
  "kg",
  "ln",
  "wo",
  "rn",
  "om",
  "ti",
  "gn",
  "qu",
]);

// Scripts the export cannot draw yet (no caption font on the render servers): shown, not offered,
// so a video never comes out with empty boxes instead of letters. Their fonts come in a later task.
export const SOON_LANGUAGES: ReadonlySet<string> = new Set([
  "am",
  "ti",
  "bn",
  "pa",
  "ta",
  "te",
  "gu",
  "kn",
  "ml",
  "si",
  "th",
  "my",
  "km",
  "lo",
  "he",
  "ka",
  "hy",
]);

export const PACK_IDS = ["world", "africa", "europe"] as const;
export type PackId = (typeof PACK_IDS)[number];

// One click picks a whole pack (the most spoken first, so the cap keeps the biggest audiences).
export const PACKS: Record<PackId, readonly string[]> = {
  world: ["en", "es", "zh", "hi", "ar", "pt", "fr", "ru", "id", "de", "ja"],
  africa: ["fr", "en", "sw", "ha", "yo", "ig", "ar", "pt", "zu", "wo", "so"],
  europe: ["en", "fr", "es", "de", "it", "pt", "nl", "pl", "ro", "sv", "el"],
};

const base = (code: string) => code.split("_")[0] ?? code;

export function isOffered(code: string): boolean {
  return !SOON_LANGUAGES.has(code);
}

// The pack, without the language of the video, at most `max` languages.
export function packLanguages(pack: PackId, source: string, max: number): string[] {
  return PACKS[pack].filter((code) => code !== base(source) && isOffered(code)).slice(0, max);
}

// Lower case, no accents: "Français" is found with "francais".
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

// The languages whose name (in the page language or in English) or code starts a word of the query.
export function searchLanguages(
  query: string,
  names: (code: string) => string[],
  codes: readonly string[] = ALL_LANGUAGES,
): string[] {
  const q = fold(query.trim());
  if (!q) return [...codes];
  return codes.filter(
    (code) =>
      code === q ||
      names(code).some(
        (name) =>
          fold(name)
            .split(/[\s()-]+/)
            .some((word) => word.startsWith(q)) || fold(name).startsWith(q),
      ),
  );
}
