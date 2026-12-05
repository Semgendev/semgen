import { describe, expect, it } from "vitest";

import {
  ALL_LANGUAGES,
  LANGUAGES_BY_REGION,
  PACK_IDS,
  PACKS,
  REGION_IDS,
  SOON_LANGUAGES,
  packLanguages,
  searchLanguages,
} from "@/features/translation/languages";
import { MAX_TARGET_LANGUAGES } from "@/features/translation/logic";

// same rule as the database (request_translation) and languageCodeSchema
const CODE = /^[a-z]{2,3}(_[a-z]{2})?$/;

describe("translation languages", () => {
  it("offers more than 100 languages, every code accepted by the database", () => {
    expect(ALL_LANGUAGES.length).toBeGreaterThanOrEqual(100);
    for (const code of ALL_LANGUAGES) expect(code).toMatch(CODE);
    expect(new Set(ALL_LANGUAGES).size).toBe(ALL_LANGUAGES.length);
  });

  it("puts Africa first, with the languages of Benin", () => {
    expect(REGION_IDS[0]).toBe("africa");
    for (const code of ["fon", "yo", "fr"]) expect(LANGUAGES_BY_REGION.africa).toContain(code);
  });

  it("packs never hold the video language, a script without font, nor more than the cap", () => {
    for (const pack of PACK_IDS) {
      const picked = packLanguages(pack, "fr", MAX_TARGET_LANGUAGES);
      expect(picked).not.toContain("fr");
      expect(picked.length).toBeLessThanOrEqual(MAX_TARGET_LANGUAGES);
      expect(picked.length).toBeGreaterThan(5);
      for (const code of picked) expect(SOON_LANGUAGES.has(code)).toBe(false);
      for (const code of PACKS[pack]) expect(ALL_LANGUAGES).toContain(code);
    }
    expect(packLanguages("africa", "fr_ca", 10)).not.toContain("fr");
  });

  it("finds a language by its name, without accents, or by its code", () => {
    const names = (code: string) =>
      ({ fr: ["Français", "French"], fon: ["Fon"], yo: ["Yoruba"], ht: ["Créole haïtien"] })[
        code
      ] ?? [code];
    expect(searchLanguages("francais", names)).toEqual(["fr"]);
    expect(searchLanguages("FON", names)).toContain("fon");
    expect(searchLanguages("haitien", names)).toEqual(["ht"]);
    expect(searchLanguages("  ", names)).toHaveLength(ALL_LANGUAGES.length);
    expect(searchLanguages("zzz", names)).toEqual([]);
  });
});
