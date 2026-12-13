import { describe, expect, it } from "vitest";

import { KEEP_MARGIN_S, keepsOldUrl, tokenTimes } from "@/lib/stable-url";

const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const signed = (path: string, iat: number, exp: number) =>
  `https://x.supabase.co/storage/v1/object/sign/videos/${path}?token=h.${base64url({ url: path, iat, exp })}.s`;

const HOUR = 3600;

describe("keepsOldUrl", () => {
  it("reads the times of a signed address", () => {
    expect(tokenTimes(signed("u/p.mp4", 100, 100 + HOUR))).toEqual({ iat: 100, exp: 100 + HOUR });
    expect(tokenTimes("https://x/y.mp4")).toBeNull();
  });

  it("keeps the address in use when the same file is signed again", () => {
    expect(keepsOldUrl(signed("u/p.mp4", 0, HOUR), signed("u/p.mp4", 60, 60 + HOUR))).toBe(true);
  });

  it("takes the new address for another file", () => {
    expect(keepsOldUrl(signed("u/p.mp4", 0, HOUR), signed("u/q.mp4", 60, 60 + HOUR))).toBe(false);
  });

  it("takes the fresh address before the old one stops working", () => {
    const late = HOUR - KEEP_MARGIN_S;
    expect(keepsOldUrl(signed("u/p.mp4", 0, HOUR), signed("u/p.mp4", late, late + HOUR))).toBe(
      false,
    );
  });

  it("takes the new address when the times cannot be read", () => {
    expect(keepsOldUrl("https://x/p.mp4?token=a", "https://x/p.mp4?token=b")).toBe(false);
  });
});
