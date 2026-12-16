import { z } from "zod";

import { curatedVoices } from "@/features/forge/voices";

// ElevenLabs (server only: the key never reaches the browser). Voices of the account and of the
// public library, narration with per-character timings, and adding a library voice to the account.

const API = "https://api.elevenlabs.io";
export const NARRATION_MODEL = "eleven_multilingual_v2";

export class ElevenLabsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`elevenlabs_${status}_${code}`);
  }
}

function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new ElevenLabsError(0, "not_configured");
  return key;
}

async function call(path: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<Response> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { "xi-api-key": apiKey(), "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    let code = "error";
    try {
      const body = (await response.json()) as { detail?: { status?: string; code?: string } };
      code = body.detail?.status ?? body.detail?.code ?? code;
    } catch {
      // not JSON
    }
    throw new ElevenLabsError(response.status, String(code).slice(0, 40));
  }
  return response;
}

export type VoiceOption = {
  id: string;
  name: string;
  language: string | null;
  gender: string | null;
  accent: string | null;
  traits: string[];
  previewUrl: string | null;
  // set for a voice of the public library (it speaks without being added to the account)
  sharedOwnerId: string | null;
  native: boolean;
  // one of ClipForge's recommended voices, with its mood
  curated: boolean;
  mood: string | null;
};

const accountVoicesSchema = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      name: z.string(),
      category: z.string().nullable().optional(),
      preview_url: z.string().nullable().optional(),
      labels: z.record(z.string(), z.string().nullable()).nullable().optional(),
      verified_languages: z
        .array(z.object({ language: z.string(), preview_url: z.string().nullable().optional() }))
        .nullable()
        .optional(),
    }),
  ),
});

const sharedVoicesSchema = z.object({
  voices: z.array(
    z.object({
      public_owner_id: z.string(),
      voice_id: z.string(),
      name: z.string(),
      accent: z.string().nullable().optional(),
      gender: z.string().nullable().optional(),
      descriptive: z.string().nullable().optional(),
      use_case: z.string().nullable().optional(),
      language: z.string().nullable().optional(),
      preview_url: z.string().nullable().optional(),
    }),
  ),
});

// The voices for one language: native voices of the public library first (trending, made for
// narration), then the voices of the account that are verified for that language.
export async function listVoices(language: string): Promise<VoiceOption[]> {
  const [accountResponse, sharedResponse] = await Promise.all([
    call("/v2/voices?page_size=100"),
    call(
      `/v1/shared-voices?page_size=24&sort=trending&language=${encodeURIComponent(language)}&use_cases=narrative_story&use_cases=informative_educational&use_cases=social_media`,
    ).catch(() => null),
  ]);
  const account = accountVoicesSchema.parse(await accountResponse.json()).voices;
  const own: VoiceOption[] = account.flatMap((voice) => {
    const verified = voice.verified_languages ?? [];
    const forLanguage = verified.find((entry) => entry.language === language);
    const labelLanguage = voice.labels?.language ?? null;
    const native = labelLanguage === language;
    if (!forLanguage && !native) return [];
    return [
      {
        id: voice.voice_id,
        name: voice.name,
        language,
        gender: voice.labels?.gender ?? null,
        accent: voice.labels?.accent ?? null,
        traits: [voice.labels?.descriptive, voice.labels?.use_case].filter((x): x is string => !!x),
        previewUrl: forLanguage?.preview_url ?? voice.preview_url ?? null,
        sharedOwnerId: null,
        native,
        curated: false,
        mood: null,
      },
    ];
  });
  const shared: VoiceOption[] = sharedResponse
    ? sharedVoicesSchema.parse(await sharedResponse.json()).voices.map((voice) => ({
        id: voice.voice_id,
        name: voice.name,
        language: voice.language ?? language,
        gender: voice.gender ?? null,
        accent: voice.accent ?? null,
        traits: [voice.descriptive, voice.use_case].filter((x): x is string => !!x),
        previewUrl: voice.preview_url ?? null,
        sharedOwnerId: voice.public_owner_id,
        native: true,
        curated: false,
        mood: null,
      }))
    : [];
  const curated: VoiceOption[] = curatedVoices(language).map((voice) => ({
    id: voice.id,
    name: voice.name,
    language,
    gender: voice.gender,
    accent: voice.accent,
    traits: [],
    previewUrl: voice.previewUrl,
    sharedOwnerId: null,
    native: true,
    curated: true,
    mood: voice.mood,
  }));
  const seen = new Set(curated.map((voice) => voice.id));
  const rest = [...own.filter((voice) => voice.native), ...shared, ...own.filter((voice) => !voice.native)].filter((voice) => {
    if (seen.has(voice.id)) return false;
    seen.add(voice.id);
    return true;
  });
  return [...curated, ...rest];
}

const speechSchema = z.object({
  audio_base64: z.string(),
  alignment: z
    .object({
      characters: z.array(z.string()),
      character_start_times_seconds: z.array(z.number()),
      character_end_times_seconds: z.array(z.number()),
    })
    .nullable(),
});

export type SpeechSettings = {
  stability: number;
  similarity: number;
  style: number;
  speed: number;
  speakerBoost: boolean;
};

// One part of the narration, with what comes before and after so the intonation flows.
export async function synthesize(input: {
  voiceId: string;
  text: string;
  previousText?: string;
  nextText?: string;
  settings: SpeechSettings;
}): Promise<{ audio: Buffer; alignment: NonNullable<z.infer<typeof speechSchema>["alignment"]> }> {
  const response = await call(
    `/v1/text-to-speech/${encodeURIComponent(input.voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      body: JSON.stringify({
        text: input.text,
        model_id: NARRATION_MODEL,
        previous_text: input.previousText || undefined,
        next_text: input.nextText || undefined,
        voice_settings: {
          stability: input.settings.stability,
          similarity_boost: input.settings.similarity,
          style: input.settings.style,
          use_speaker_boost: input.settings.speakerBoost,
          speed: input.settings.speed,
        },
      }),
    },
    90_000,
  );
  const data = speechSchema.parse(await response.json());
  if (!data.alignment) throw new ElevenLabsError(200, "no_alignment");
  return { audio: Buffer.from(data.audio_base64, "base64"), alignment: data.alignment };
}

// Characters left this month (the Starter plan has 40 000)
export async function remainingCharacters(): Promise<number | null> {
  try {
    const data = z
      .object({ character_count: z.number(), character_limit: z.number() })
      .parse(await (await call("/v1/user/subscription")).json());
    return Math.max(0, data.character_limit - data.character_count);
  } catch {
    return null;
  }
}
