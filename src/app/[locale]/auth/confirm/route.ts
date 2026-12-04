import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { localeSchema, safeNextPath } from "@/features/auth/schemas";
import { withBasePath } from "@/lib/base-path";
import { createSupabaseCallbackClient } from "@/lib/supabase/callback";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Sign-in link landing page (Supabase's recommended server-side flow). The email carries a
// one-time token_hash that is checked here, so the link works in any browser or device: unlike the
// PKCE code flow, nothing has to be stored in the browser that asked for the link.
const confirmSchema = z.object({
  token_hash: z.string().min(1).max(512),
  type: z.enum(["email", "magiclink", "signup"]),
});

export async function GET(request: NextRequest, context: { params: Promise<{ locale: string }> }) {
  const locale = localeSchema.parse((await context.params).locale);
  const params = request.nextUrl.searchParams;

  // Emails sent with the previous template still carry a PKCE ?code=: hand them to the old page.
  if (params.has("code")) {
    const callback = new URL(withBasePath(`/${locale}/auth/callback`), request.url);
    callback.search = params.toString();
    return NextResponse.redirect(callback);
  }

  const parsed = confirmSchema.safeParse({
    token_hash: params.get("token_hash"),
    type: params.get("type"),
  });
  let reason = "no_token";
  const next = safeNextPath(params.get("next"), locale);

  if (parsed.success) {
    const supabase = await createSupabaseCallbackClient();
    const { error } = await supabase.auth.verifyOtp(parsed.data);
    if (!error) return NextResponse.redirect(new URL(withBasePath(next), request.url));
    reason = (error.code ?? error.name).replace(/[^a-z0-9_]/gi, "").slice(0, 40) || "unknown";
  }

  // A link used twice (reload, old tab) while already signed in: just open the page.
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  if (data.user) return NextResponse.redirect(new URL(withBasePath(next), request.url));

  const loginUrl = new URL(withBasePath(`/${locale}/login`), request.url);
  loginUrl.searchParams.set("error", "link");
  loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}
