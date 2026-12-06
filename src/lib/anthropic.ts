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
};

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
      messages: [
        {
          role: "user",
          content: request.imageUrls?.length
            ? [
                ...request.imageUrls.map((url) => ({
                  type: "image",
                  source: { type: "url", url },
                })),
                { type: "text", text: request.user },
              ]
            : request.user,
        },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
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
