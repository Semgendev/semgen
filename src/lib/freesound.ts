import { z } from "zod";

import type { Rights } from "@/features/forge/schemas";

// Freesound (server only): music beds and sound effects with their licence. Only licences that allow
// commercial use are offered (CC0 and CC BY, the latter with its attribution kept). Never NC.

const API = "https://freesound.org/apiv2";

export type SoundLicense = { code: "cc0" | "cc-by"; label: string; url: string; rights: Rights };

export function classifyLicense(url: string): SoundLicense | null {
  if (/publicdomain\/zero/i.test(url)) {
    return { code: "cc0", label: "CC0 1.0 (domaine public)", url, rights: "licensed" };
  }
  if (/licenses\/by\/[\d.]+\/?$/i.test(url)) {
    return { code: "cc-by", label: "CC BY (attribution requise)", url, rights: "licensed" };
  }
  // CC BY-NC, Sampling+ and the rest: not for commercial videos
  return null;
}

const resultSchema = z.object({
  count: z.number(),
  results: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      username: z.string(),
      license: z.string(),
      duration: z.number(),
      tags: z.array(z.string()).default([]),
      previews: z.object({ "preview-hq-mp3": z.string() }),
      avg_rating: z.number().optional(),
      num_downloads: z.number().optional(),
    }),
  ),
});

export type SoundResult = {
  id: number;
  title: string;
  author: string;
  durationS: number;
  previewUrl: string;
  license: SoundLicense;
  pageUrl: string;
  tags: string[];
};

export async function searchSounds(input: {
  query: string;
  kind: "music" | "sfx";
  page?: number;
}): Promise<SoundResult[]> {
  const token = process.env.FREESOUND_API_KEY;
  if (!token) throw new Error("freesound_not_configured");
  const duration = input.kind === "music" ? "duration:[30 TO 600]" : "duration:[0.2 TO 8]";
  const license = 'license:("Creative Commons 0" OR "Attribution")';
  const params = new URLSearchParams({
    query: input.query.slice(0, 120),
    filter: `${duration} ${license}`,
    sort: input.kind === "music" ? "rating_desc" : "score",
    fields: "id,name,username,license,duration,tags,previews,avg_rating,num_downloads",
    page_size: "15",
    page: String(input.page ?? 1),
    token,
  });
  const response = await fetch(`${API}/search/text/?${params.toString()}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`freesound_${response.status}`);
  const data = resultSchema.parse(await response.json());
  return data.results.flatMap((sound) => {
    const license = classifyLicense(sound.license);
    if (!license) return [];
    return [
      {
        id: sound.id,
        title: sound.name.slice(0, 200),
        author: sound.username.slice(0, 100),
        durationS: Math.round(sound.duration * 10) / 10,
        previewUrl: sound.previews["preview-hq-mp3"],
        license,
        pageUrl: `https://freesound.org/s/${sound.id}/`,
        tags: sound.tags.slice(0, 8),
      },
    ];
  });
}

// One sound, read again from Freesound (never trusted from the browser): its licence is checked here.
export async function getSound(id: number): Promise<SoundResult | null> {
  const token = process.env.FREESOUND_API_KEY;
  if (!token || !Number.isInteger(id) || id <= 0) return null;
  const params = new URLSearchParams({
    fields: "id,name,username,license,duration,tags,previews",
    token,
  });
  const response = await fetch(`${API}/sounds/${id}/?${params.toString()}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const parsed = resultSchema.shape.results.element.safeParse(await response.json());
  if (!parsed.success) return null;
  const license = classifyLicense(parsed.data.license);
  if (!license) return null;
  return {
    id: parsed.data.id,
    title: parsed.data.name.slice(0, 200),
    author: parsed.data.username.slice(0, 100),
    durationS: Math.round(parsed.data.duration * 10) / 10,
    previewUrl: parsed.data.previews["preview-hq-mp3"],
    license,
    pageUrl: `https://freesound.org/s/${parsed.data.id}/`,
    tags: parsed.data.tags.slice(0, 8),
  };
}
