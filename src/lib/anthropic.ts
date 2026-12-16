import { z } from "zod";

// Minimal Claude client for server code (Trigger.dev tasks): one call to the Messages API, no SDK.
// The key never leaves the server (CLAUDE.md §6).

// Sonnet, not Haiku: Ashanti wants translations without a single mistake (docs/DECISIONS.md D22).
export const TRANSLATION_MODEL = "claude-sonnet-5-5";

const API_URL = "https://api.anthropic.com/v1/messages";

const responseSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  stop_reason: z.string().nullable().optional(),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).optional(),
});

export class AnthropicError extends Error {
  constructor(
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(`anthropic_${status}`);
  }
}

export type CompletionRequest = {
  system: string;
  user: string;
  maxTokens: number;
  model?: string;
  // pictures Claude looks at before the text (public or signed URLs)
  imageUrls?: readonly string[];
  // pictures sent inline (frames of a video), each optionally preceded by a short label
  images?: readonly { label?: string; mediaType: "image/jpeg" | "image/png"; data: string }[];
  // how deeply the model thinks (Opus 5.5 defaults to medium)
  effort?: "low" | "medium" | "high" | "xhigh";
  timeoutMs?: number;
};

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "url"; url: string } }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } };

function userContent(request: CompletionRequest): string | ContentPart[] {
  const parts: ContentPart[] = [];
  for (const url of request.imageUrls ?? []) parts.push({ type: "image", source: { type: "url", url } });
  for (const image of request.images ?? []) {
    if (image.label) parts.push({ type: "text", text: image.label });
    parts.push({
      type: "image",
      source: { type: "base64", media_type: image.mediaType, data: image.data },
    });
  }
  if (parts.length === 0) return request.user;
  parts.push({ type: "text", text: request.user });
  return parts;
}

export async function complete(
  request: CompletionRequest,
): Promise<{ text: string; truncated: boolean }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AnthropicError(0, false);

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: request.model ?? TRANSLATION_MODEL,
      max_tokens: request.maxTokens,
      system: request.system,
      ...(request.effort ? { output_config: { effort: request.effort } } : {}),
      messages: [{ role: "user", content: userContent(request) }],
    }),
    signal: AbortSignal.timeout(request.timeoutMs ?? 120_000),
  });

  if (!response.ok) {
    // 429 (rate limit) and 5xx / 529 (overloaded) are worth retrying; 4xx are not.
    throw new AnthropicError(response.status, response.status === 429 || response.status >= 500);
  }

  const data = responseSchema.parse(await response.json());
  const text = data.content
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
  return { text, truncated: data.stop_reason === "max_tokens" };
}
