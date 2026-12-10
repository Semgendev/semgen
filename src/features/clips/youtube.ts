import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

// YouTube for the make-clips task (server only), through yt-dlp (Unlicense, see docs/THIRD_PARTY.md,
// installed in the worker image by trigger.config.ts). To spend as little proxy traffic as possible,
// only the sound is fetched first (≈ 1 MB per minute); then only the chosen moments, in 1080p at most.
// YOUTUBE_PROXY_URL (optional): a residential proxy, when YouTube refuses the servers' addresses.

export class YoutubeError extends Error {
  constructor(
    readonly code: "youtube_blocked" | "not_public" | "unreachable",
    // the end of yt-dlp's own message, for the logs only (never shown to the user)
    readonly detail = "",
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

// YouTube answers each of its "players" (web, phone, TV…) differently: when one is refused, the
// next one is tried before giving up. null = yt-dlp's own default choice.
export const PLAYER_CLIENTS: (string | null)[] = [
  null,
  "tv_simply,web_safari",
  "mweb,web_embedded",
];

// what yt-dlp says → a reason the user can act on
// checked first: "Sign in to confirm your age" is not a block
export function youtubeErrorCode(stderr: string): YoutubeError["code"] {
  if (
    /private video|video unavailable|members-only|age-restricted|confirm your age|removed|video is not available|live event will begin/i.test(
      stderr,
    )
  ) {
    return "not_public";
  }
  if (/confirm you.?re not a bot|sign in to confirm|HTTP Error 429|blocked/i.test(stderr)) {
    return "youtube_blocked";
  }
  return "unreachable";
}

function runYtdlpOnce(args: string[], client: string | null): Promise<void> {
  const binary = process.env.YTDLP_PATH ?? "yt-dlp";
  const proxy = process.env.YOUTUBE_PROXY_URL;
  const all = [
    "--no-playlist",
    "--no-progress",
    "--quiet",
    "--no-warnings",
    "--retries",
    "3",
    // YouTube's player challenges need a JavaScript runtime: Node, already in the worker
    "--js-runtimes",
    "node",
    ...(proxy ? ["--proxy", proxy] : []),
    ...(client ? ["--extractor-args", `youtube:player_client=${client}`] : []),
    ...args,
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(binary, all);
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => (stderr = (stderr + chunk.toString()).slice(-3000)));
    child.on("error", () => reject(new YoutubeError("unreachable", "yt-dlp did not start")));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new YoutubeError(youtubeErrorCode(stderr), stderr.trim().slice(-500)));
    });
  });
}

// a private or removed video fails the same way with every player: only a refusal is retried
export async function runYtdlp(
  args: string[],
  once: (args: string[], client: string | null) => Promise<void> = runYtdlpOnce,
): Promise<void> {
  let last: unknown = null;
  for (const client of PLAYER_CLIENTS) {
    try {
      await once(args, client);
      return;
    } catch (caught) {
      last = caught;
      if (!(caught instanceof YoutubeError) || caught.code === "not_public") throw caught;
    }
  }
  throw last;
}

// the file yt-dlp wrote (its extension depends on the format it found)
async function written(dir: string, prefix: string): Promise<string> {
  const file = (await readdir(dir)).find(
    (name) => name.startsWith(prefix) && !name.endsWith(".part"),
  );
  if (!file) throw new YoutubeError("unreachable");
  return join(dir, file);
}

export async function downloadYoutubeAudio(url: string, dir: string): Promise<string> {
  await runYtdlp(["-f", "bestaudio[ext=m4a]/bestaudio", "-o", join(dir, "yt-audio.%(ext)s"), url]);
  return written(dir, "yt-audio.");
}

// one moment of the video (with a small margin), cut exactly on its frames
export async function downloadYoutubeSection(
  url: string,
  dir: string,
  name: string,
  startMs: number,
  endMs: number,
): Promise<string> {
  const from = (startMs / 1000).toFixed(2);
  const to = (endMs / 1000).toFixed(2);
  await runYtdlp([
    "-f",
    "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b",
    "--download-sections",
    `*${from}-${to}`,
    "--force-keyframes-at-cuts",
    "--merge-output-format",
    "mp4",
    "-o",
    join(dir, `${name}.%(ext)s`),
    url,
  ]);
  return written(dir, `${name}.`);
}
