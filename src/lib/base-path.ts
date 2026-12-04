// The folder the app is served under. Online it lives at likolight.com/semgen (set in netlify.toml);
// locally it stays at the root. Next.js adds it to <Link>, router and redirect() on its own: only
// addresses built by hand (absolute URLs, files in public/) need withBasePath().
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function withBasePath(path: string): string {
  return `${BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
}
