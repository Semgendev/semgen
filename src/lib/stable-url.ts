"use client";

import { useState } from "react";

// The address in use is kept while it has more than this left to live; past that, the fresh one is
// taken (once, at the next refresh of the page) before the old one stops working.
export const KEEP_MARGIN_S = 20 * 60;

// The same file, whatever its signature: origin and path, without the query (the token).
function fileOf(url: string): string {
  try {
    const parsed = new URL(url, "http://local");
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url;
  }
}

// A storage address is signed with a token that says when it was made and when it ends (in seconds).
export function tokenTimes(url: string): { iat: number; exp: number } | null {
  try {
    const token = new URL(url, "http://local").searchParams.get("token");
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const json: unknown = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof json !== "object" || json === null) return null;
    const { iat, exp } = json as { iat?: unknown; exp?: unknown };
    return typeof iat === "number" && typeof exp === "number" ? { iat, exp } : null;
  } catch {
    return null;
  }
}

// Keep playing the old address? Only for the same file, and while it still has time to live when
// the new one is made. Without readable times, the new one is taken (never an expired address).
export function keepsOldUrl(old: string, next: string): boolean {
  if (old === next) return true;
  if (fileOf(old) !== fileOf(next)) return false;
  const before = tokenTimes(old);
  const after = tokenTimes(next);
  if (!before || !after) return false;
  return before.exp - after.iat > KEEP_MARGIN_S;
}

// Each refresh of the page signs the video again (a new token every time): a new address makes the
// player load the whole video again (the picture leaves and comes back). The address in use is kept.
export function useStableSignedUrl(url: string): string {
  const [kept, setKept] = useState(url);
  // adjusting state during render (React's documented pattern): no extra effect, no flash
  if (!keepsOldUrl(kept, url)) setKept(url);
  return keepsOldUrl(kept, url) ? kept : url;
}
