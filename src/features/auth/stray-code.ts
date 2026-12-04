import { LOCALE_PATTERN, defaultLocale, locales, type Locale } from "@/i18n/config";

const LOCALE_PREFIX = new RegExp(`^/(${LOCALE_PATTERN})(?=/|$)`);
const CALLBACK_PATH = new RegExp(`^/(${LOCALE_PATTERN})/auth/(callback|confirm)$`);

function isLocale(value: string | undefined): value is Locale {
  return locales.some((locale) => locale === value);
}

// When Supabase refuses the requested return address (or a template uses the Site URL), the
// sign-in link lands on another page with ?code=… and the code is silently ignored: the visitor
// ends up signed out. This finds such a stray code and returns the callback address that can use
// it (without the basePath), the login page for a failed link, or null when there is nothing to fix.
export function strayAuthCallbackPath(
  pathname: string,
  searchParams: URLSearchParams,
  cookieLocale: string | undefined,
): string | null {
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const failed = searchParams.has("error_code");
  if ((!code && !tokenHash && !failed) || CALLBACK_PATH.test(pathname)) return null;

  const fromPath = LOCALE_PREFIX.exec(pathname)?.[1];
  const locale = isLocale(fromPath) ? fromPath : isLocale(cookieLocale) ? cookieLocale : defaultLocale;

  // A token_hash link that landed on a page (long address with the token left in it): check it on
  // the confirm page, which then opens that page with a short, clean address.
  if (tokenHash) {
    const target = fromPath && pathname !== `/${fromPath}` ? pathname : `/${locale}/projects`;
    const params = new URLSearchParams({
      token_hash: tokenHash,
      type: searchParams.get("type") ?? "email",
      next: target,
    });
    return `/${locale}/auth/confirm?${params.toString()}`;
  }

  // An expired or already used link: show the login page with "ask for a new link".
  if (!code) return `/${locale}/login?error=link`;

  const params = new URLSearchParams({ code, next: `/${locale}/projects` });
  return `/${locale}/auth/callback?${params.toString()}`;
}
