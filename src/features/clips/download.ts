import { createWriteStream } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { isAllowedHost, MAX_SOURCE_BYTES } from "./plan";

// Downloads the long video of a clipping request (server only, in the make-clips task). Only the
// allowed hosts are ever reached: redirects are followed by hand and each one is checked.

export class DownloadError extends Error {
  constructor(readonly code: "not_public" | "too_large" | "unreachable" | "not_allowed") {
    super(code);
  }
}

const MAX_REDIRECTS = 8;

export async function downloadVideo(
  firstUrl: string,
  destination: string,
  maxBytes = MAX_SOURCE_BYTES,
): Promise<number> {
  let url = firstUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !isAllowedHost(parsed.hostname)) {
      throw new DownloadError("not_allowed");
    }
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        headers: { "user-agent": "SemGen-Clipper/1.0" },
        signal: AbortSignal.timeout(30 * 60 * 1000),
      });
    } catch {
      throw new DownloadError("unreachable");
    }
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) throw new DownloadError("unreachable");
      url = new URL(next, url).toString();
      continue;
    }
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      throw new DownloadError("not_public");
    }
    if (!response.ok || !response.body) throw new DownloadError("unreachable");
    // a web page instead of the file: the link is not shared publicly (or needs a sign-in)
    const type = response.headers.get("content-type") ?? "";
    if (type.startsWith("text/html")) throw new DownloadError("not_public");
    const announced = Number(response.headers.get("content-length") ?? 0);
    if (announced > maxBytes) throw new DownloadError("too_large");

    let received = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length;
        if (received > maxBytes) callback(new DownloadError("too_large"));
        else callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body as import("node:stream/web").ReadableStream),
      limit,
      createWriteStream(destination),
    );
    return received;
  }
  throw new DownloadError("unreachable");
}
