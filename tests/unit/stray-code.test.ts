import { describe, expect, it } from "vitest";

import { strayAuthCallbackPath } from "@/features/auth/stray-code";
import { isStaleSessionCookie } from "@/lib/supabase/callback";

const params = (query: string) => new URLSearchParams(query);

describe("strayAuthCallbackPath", () => {
  it("ignores pages without a code", () => {
    expect(strayAuthCallbackPath("/fr", params(""), undefined)).toBeNull();
  });

  it("leaves the real callback alone", () => {
    expect(strayAuthCallbackPath("/fr/auth/callback", params("code=abc"), undefined)).toBeNull();
  });

  it("sends a code that landed on a page to that language's callback", () => {
    expect(strayAuthCallbackPath("/fr", params("code=abc"), undefined)).toBe(
      "/fr/auth/callback?code=abc&next=%2Ffr%2Fprojects",
    );
  });

  it("uses the chosen language when the address has none (Site URL)", () => {
    expect(strayAuthCallbackPath("/", params("code=abc"), "fr")).toBe(
      "/fr/auth/callback?code=abc&next=%2Ffr%2Fprojects",
    );
  });

  it("sends an expired link to the login page with its error message", () => {
    expect(
      strayAuthCallbackPath("/en", params("error=access_denied&error_code=otp_expired"), "fr"),
    ).toBe("/en/login?error=link");
  });

  it("falls back to the default language for an unknown cookie", () => {
    expect(strayAuthCallbackPath("/", params("code=abc"), "xx")).toBe(
      "/en/auth/callback?code=abc&next=%2Fen%2Fprojects",
    );
  });
});

describe("isStaleSessionCookie", () => {
  const key = "sb-abcdefghijklmnopqrst-auth-token";

  it("hides the session cookie and its chunks", () => {
    expect(isStaleSessionCookie(key)).toBe(true);
    expect(isStaleSessionCookie(`${key}.0`)).toBe(true);
    expect(isStaleSessionCookie(`${key}.12`)).toBe(true);
  });

  it("keeps the PKCE verifier cookies and everything else", () => {
    expect(isStaleSessionCookie(`${key}-code-verifier`)).toBe(false);
    expect(isStaleSessionCookie(`${key}-flows-code-verifier`)).toBe(false);
    expect(isStaleSessionCookie(`${key}-flow-abc123-code-verifier`)).toBe(false);
    expect(isStaleSessionCookie("NEXT_LOCALE")).toBe(false);
  });
});
