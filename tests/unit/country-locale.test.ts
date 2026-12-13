import { describe, expect, it } from "vitest";

import { localeForCountry } from "@/i18n/country";

describe("localeForCountry", () => {
  it("sends French-speaking countries to French", () => {
    expect(localeForCountry("BJ")).toBe("fr");
    expect(localeForCountry("fr")).toBe("fr");
    expect(localeForCountry("CI")).toBe("fr");
  });
  it("sends English-speaking countries to English", () => {
    expect(localeForCountry("NG")).toBe("en");
    expect(localeForCountry("US")).toBe("en");
  });
  it("covers the other interface languages", () => {
    expect(localeForCountry("BR")).toBe("pt");
    expect(localeForCountry("MX")).toBe("es");
    expect(localeForCountry("TZ")).toBe("sw");
    expect(localeForCountry("EG")).toBe("ar");
  });
  it("leaves multilingual or unknown countries to the browser language", () => {
    expect(localeForCountry("CA")).toBeUndefined();
    expect(localeForCountry("CH")).toBeUndefined();
    expect(localeForCountry("XX")).toBeUndefined();
    expect(localeForCountry(null)).toBeUndefined();
  });
});
