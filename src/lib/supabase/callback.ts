import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabasePublicEnv } from "./env";

// Session cookies: `<key>-auth-token` and its chunks `<key>-auth-token.0`, `.1`… PKCE verifier
// cookies end in `-code-verifier` and are kept.
const SESSION_COOKIE = /-auth-token(\.\d+)?$/;

export function isStaleSessionCookie(name: string): boolean {
  return SESSION_COOKIE.test(name);
}

// Client for the sign-in link callback only. It does not see the session cookies already in the
// browser: when an old session is expired or revoked, Supabase tears it down AND deletes every
// PKCE verifier, so the link fails with pkce_code_verifier_not_found. The new session it writes
// replaces the old one.
export async function createSupabaseCallbackClient() {
  const env = getSupabasePublicEnv();
  if (!env) throw new Error("Supabase is not configured");

  const cookieStore = await cookies();

  return createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll().filter(({ name }) => !isStaleSessionCookie(name)),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
      },
    },
  });
}
