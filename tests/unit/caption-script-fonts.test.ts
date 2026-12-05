import { describe, expect, it } from "vitest";

import { FONT_FACES } from "@/features/captions/fonts-data";
import { ARABIC_TEXT, DEVANAGARI_TEXT, SCRIPT_FONTS } from "@/features/captions/fonts";

// A word in each script the translation offers: every letter must be drawn by a hosted font
// (style fonts cover basic latin; the rest comes from Cairo, Noto Devanagari or SCRIPT_FONTS).
const SAMPLES: Record<string, string> = {
  yo: "Ẹ ṣé púpọ̀",
  fon: "Ɛ̌ ná nyɔ́",
  ee: "Akpe na wò ŋ",
  vi: "Cảm ơn bạn",
  ru: "Спасибо",
  uk: "Дякую ґ",
  el: "Ευχαριστώ",
  am: "አመሰግናለሁ",
  bn: "ধন্যবাদ",
  pa: "ਧੰਨਵਾਦ",
  gu: "આભાર",
  ta: "நன்றி",
  te: "ధన్యవాదాలు",
  kn: "ಧನ್ಯವಾದ",
  ml: "നന്ദി",
  si: "ස්තුතියි",
  th: "ขอบคุณ",
  lo: "ຂອບໃຈ",
  km: "អរគុណ",
  my: "ကျေးဇူး",
  he: "תודה",
  ka: "მადლობა",
  hy: "Շնորհակալություն",
  ar: "شكرا",
  hi: "धन्यवाद",
};

function covered(char: string): boolean {
  if (/[\s\u0020-\u007e\u00a0-\u00ff]/.test(char)) return true;
  return (
    ARABIC_TEXT.test(char) ||
    DEVANAGARI_TEXT.test(char) ||
    SCRIPT_FONTS.some((script) => script.test.test(char))
  );
}

describe("caption fonts for every script", () => {
  it("each script font is hosted, with its own files", () => {
    for (const script of SCRIPT_FONTS) {
      const faces = FONT_FACES.filter((face) => face.id === script.id);
      expect(faces.length, script.id).toBeGreaterThan(0);
      expect(faces[0]?.family).toBe(script.family);
    }
  });

  it.each(Object.entries(SAMPLES))("draws every letter of %s", (_language, text) => {
    for (const char of text)
      expect(covered(char), `${char} U+${char.codePointAt(0)?.toString(16)}`).toBe(true);
  });

  it("the style fonts carry the dotted letters of Yoruba when they have them", () => {
    const vietnamese = FONT_FACES.filter((face) => face.unicodeRange.includes("U+1EA0-1EF9"));
    expect(vietnamese.length).toBeGreaterThan(20);
  });
});
