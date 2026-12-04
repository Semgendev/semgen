import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";

import { strayAuthCallbackPath } from "@/features/auth/stray-code";
import { LOCALE_PATTERN, defaultLocale, locales } from "@/i18n/config";
import { withBasePath } from "@/lib/base-path";
import { refreshSession } from "@/lib/supabase/proxy";

// Picks the language: the one chosen before (NEXT_LOCALE cookie), else the device's
// (Accept-Language), else English.
const intlMiddleware = createMiddleware({ locales, defaultLocale });

const PROTECTED_PATH = new RegExp(`^/(${LOCALE_PATTERN})/(account|projects)(/|$)`);
// The sign-in link callback opens the session itself: refreshing an old, expired session here
// would delete the PKCE verifier cookie it needs (see lib/supabase/callback.ts).
const CALLBACK_PATH = new RegExp(`^/(${LOCALE_PATTERN})/auth/(callback|confirm)$`);

export default async function proxy(request: NextRequest) {
  const callbackPath = strayAuthCallbackPath(
    request.nextUrl.pathname,
    request.nextUrl.searchParams,
    request.cookies.get("NEXT_LOCALE")?.value,
  );
  if (callbackPath) return NextResponse.redirect(new URL(withBasePath(callbackPath), request.url));

  const response = intlMiddleware(request);
  if (CALLBACK_PATH.test(request.nextUrl.pathname)) return response;

  const { isSignedIn } = await refreshSession(request, response);

  const match = PROTECTED_PATH.exec(request.nextUrl.pathname);
  if (match && !isSignedIn) {
    const loginUrl = new URL(withBasePath(`/${match[1]}/login`), request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    const redirect = NextResponse.redirect(loginUrl);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return response;
}

export const config = {
  // every page except Next internals, monitoring and files (the matcher must stay static)
  // "/" alone is listed too: under a basePath (/semgen online) the second pattern misses the bare root
  matcher: ["/", "/((?!api|_next|_vercel|monitoring|.*\\..*).*)"],
};
