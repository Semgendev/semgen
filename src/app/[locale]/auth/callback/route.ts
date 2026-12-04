import { NextResponse, type NextRequest } from "next/server";

import { localeSchema, safeNextPath } from "@/features/auth/schemas";
import { withBasePath } from "@/lib/base-path";
import { createSupabaseCallbackClient } from "@/lib/supabase/callback";

export async function GET(request: NextRequest, context: { params: Promise<{ locale: string }> }) {
  const locale = localeSchema.parse((await context.params).locale);
  const code = request.nextUrl.searchParams.get("code");
  // A short error code (e.g. pkce_code_verifier_not_found) in the address helps diagnose failed links.
  let reason = code ? "unknown" : "no_code";

  if (code) {
    const supabase = await createSupabaseCallbackClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const next = safeNextPath(request.nextUrl.searchParams.get("next"), locale);
      return NextResponse.redirect(new URL(withBasePath(next), request.url));
    }
    reason = (error.code ?? error.name).replace(/[^a-z0-9_]/gi, "").slice(0, 40) || "unknown";
  }

  const loginUrl = new URL(withBasePath(`/${locale}/login`), request.url);
  loginUrl.searchParams.set("error", "link");
  loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}
