import { z } from "zod";

// Reference links: only their kind is decided here; the page title and picture come from the
// platforms' public oEmbed endpoints (allowed for any public video, no download involved).

export type LinkKind = "youtube" | "tiktok";

export function classifyLink(raw: string): { kind: LinkKind; url: string } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be" && url.pathname.length > 1) {
    return { kind: "youtube", url: `https://youtu.be${url.pathname}` };
  }
  if (host === "youtube.com" || host === "music.youtube.com") {
    const id = url.searchParams.get("v");
    if (id) return { kind: "youtube", url: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` };
    const short = url.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,})/);
    if (short) return { kind: "youtube", url: `https://www.youtube.com/shorts/${short[2]}` };
    return null;
  }
  if (host === "tiktok.com" || host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    if (url.pathname.length <= 1) return null;
    return { kind: "tiktok", url: `https://${url.hostname}${url.pathname}` };
  }
  return null;
}

const oembedSchema = z.object({
  title: z.string().optional(),
  author_name: z.string().optional(),
  thumbnail_url: z.string().optional(),
});

// Title, author and picture of a public video. null when the platform does not answer.
export async function fetchOembed(
  kind: LinkKind,
  url: string,
): Promise<{ title: string | null; author: string | null; thumbnail: string | null } | null> {
  const endpoint =
    kind === "youtube"
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`
      : `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data = oembedSchema.safeParse(await response.json());
    if (!data.success) return null;
    const thumbnail = data.data.thumbnail_url?.startsWith("https://") ? data.data.thumbnail_url : null;
    return {
      title: data.data.title?.slice(0, 300) ?? null,
      author: data.data.author_name?.slice(0, 200) ?? null,
      thumbnail,
    };
  } catch {
    return null;
  }
}
