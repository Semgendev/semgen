import { describe, expect, it } from "vitest";

import {
  clipRequestSchema,
  directDownloadUrl,
  evenMoments,
  isAllowedHost,
  parseClipsAnswer,
  resolveClipping,
  sentencesOf,
  wordsOfMoment,
} from "@/features/clips/plan";
import { clipsCost, clipsMinimumCost } from "@/features/clips/plan";
import { PLAYER_CLIENTS, runYtdlp, YoutubeError, youtubeErrorCode } from "@/features/clips/youtube";

// 40 sentences of 3 words, one every 4 s (each sentence lasts 3 s)
const words = Array.from({ length: 40 }, (_, sentence) =>
  ["Voici", "une", `idée${sentence}.`].map((text, index) => ({
    text,
    start: sentence * 4000 + index * 1000,
    end: sentence * 4000 + index * 1000 + 900,
  })),
).flat();
const sentences = sentencesOf(words);

describe("clipping", () => {
  it("turns a shared Drive or Dropbox link into the file itself, refuses anything else", () => {
    expect(
      directDownloadUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing"),
    ).toEqual({
      url: "https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMn&export=download&confirm=t",
      source: "drive",
    });
    expect(directDownloadUrl("https://drive.google.com/open?id=1AbCdEfGhIjKlMn")?.source).toBe(
      "drive",
    );
    expect(
      directDownloadUrl("https://www.dropbox.com/scl/fi/abc/podcast.mp4?rlkey=x&dl=0")?.url,
    ).toBe("https://www.dropbox.com/scl/fi/abc/podcast.mp4?rlkey=x&dl=1");
    expect(directDownloadUrl("https://www.youtube.com/watch?v=abc")).toBeNull();
    expect(directDownloadUrl("http://drive.google.com/file/d/1AbCdEfGhIjKlMn/view")).toBeNull();
    expect(
      directDownloadUrl("https://user:pw@drive.google.com/file/d/1AbCdEfGhIjKlMn/view"),
    ).toBeNull();
    expect(directDownloadUrl("https://169.254.169.254/latest/meta-data")).toBeNull();
    expect(directDownloadUrl("not a link")).toBeNull();
  });

  it("keeps only the id of a YouTube link and rebuilds the address", () => {
    const watch = { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", source: "youtube" };
    expect(directDownloadUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL1")).toEqual(
      watch,
    );
    expect(directDownloadUrl("https://youtu.be/dQw4w9WgXcQ?si=abc")).toEqual(watch);
    expect(directDownloadUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual(watch);
    expect(directDownloadUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toEqual(watch);
    expect(directDownloadUrl("https://www.youtube.com/live/dQw4w9WgXcQ")).toEqual(watch);
    expect(directDownloadUrl("https://www.youtube.com/watch?v=--exec=rm")).toBeNull();
    expect(directDownloadUrl("https://www.youtube.com/playlist?list=PL123")).toBeNull();
    expect(directDownloadUrl("https://evil-youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });

  it("turns what yt-dlp says into a reason the user can act on", () => {
    expect(youtubeErrorCode("ERROR: Sign in to confirm you're not a bot")).toBe("youtube_blocked");
    expect(youtubeErrorCode("ERROR: [youtube] x: Private video")).toBe("not_public");
    expect(youtubeErrorCode("ERROR: Sign in to confirm your age")).toBe("not_public");
    expect(youtubeErrorCode("ERROR: unable to download webpage")).toBe("unreachable");
  });

  it("only ever reaches Google and Dropbox hosts (redirects included)", () => {
    expect(isAllowedHost("doc-0s-9c-docs.googleusercontent.com")).toBe(true);
    expect(isAllowedHost("uc4a1.dl.dropboxusercontent.com")).toBe(true);
    expect(isAllowedHost("evil-googleusercontent.com")).toBe(false);
    expect(isAllowedHost("localhost")).toBe(false);
    expect(isAllowedHost("169.254.169.254")).toBe(false);
  });

  it("accepts 1 to 10 clips of a listed length only", () => {
    const ok = {
      url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view",
      count: 5,
      lengthS: 30,
    };
    expect(clipRequestSchema.safeParse(ok).success).toBe(true);
    expect(clipRequestSchema.safeParse({ ...ok, count: 11 }).success).toBe(false);
    expect(clipRequestSchema.safeParse({ ...ok, lengthS: 31 }).success).toBe(false);
  });

  it("reads Claude's moments on whole sentences, about the asked length, never overlapping", () => {
    const answer = JSON.stringify({
      clips: [
        { from: 2, to: 8, title: "Le meilleur moment", score: 9 },
        // overlaps the first one: dropped
        { from: 5, to: 9, title: "Doublon", score: 8 },
        // far too long: trimmed to fit
        { from: 20, to: 39, title: "Trop long", score: 7 },
        // too short: grown with the next sentences
        { from: 12, to: 12, title: "Court", score: 6 },
        { from: 99, to: 100, title: "Inconnu", score: 5 },
      ],
    });
    const moments = parseClipsAnswer(`Voilà ${answer}`, sentences, 5, 30, 160_000);
    expect(moments?.map((one) => one.title)).toEqual(["Le meilleur moment", "Trop long", "Court"]);
    for (const one of moments ?? []) {
      expect(one.end - one.start).toBeLessThanOrEqual(30_000 * 1.35 + 550);
      expect(one.end - one.start).toBeGreaterThanOrEqual(15_000);
    }
    expect(moments?.[0]).toMatchObject({ start: 7850, end: 35300 });
    expect(parseClipsAnswer("rien", sentences, 3, 30, 0)).toBeNull();
  });

  it("falls back on even slices of whole sentences", () => {
    const moments = evenMoments(sentences, 3, 30);
    expect(moments).toHaveLength(3);
    expect(moments[1]!.start).toBeGreaterThanOrEqual(moments[0]!.end - 1000);
  });

  it("gives each clip its own words, timed from its start", () => {
    const clipWords = wordsOfMoment(words, { start: 7850, end: 11300 });
    expect(clipWords.map((one) => one.text)).toEqual(["Voici", "une", "idée2."]);
    expect(clipWords[0]?.start).toBe(150);
  });

  it("falls back on nothing for an unknown request", () => {
    expect(resolveClipping({ v: 2 })).toBeNull();
  });
});

describe("YouTube players fallback", () => {
  it("tries the next player when YouTube refuses one", async () => {
    const tried: (string | null)[] = [];
    await runYtdlp([], async (_args, client) => {
      tried.push(client);
      if (tried.length < 2) throw new YoutubeError("youtube_blocked");
    });
    expect(tried).toEqual(PLAYER_CLIENTS.slice(0, 2));
  });

  it("stops at once on a private video and reports the last refusal", async () => {
    let calls = 0;
    await expect(
      runYtdlp([], async () => {
        calls += 1;
        throw new YoutubeError("not_public");
      }),
    ).rejects.toMatchObject({ code: "not_public" });
    expect(calls).toBe(1);
    await expect(
      runYtdlp([], async () => {
        throw new YoutubeError("youtube_blocked", "Sign in to confirm you're not a bot");
      }),
    ).rejects.toMatchObject({ code: "youtube_blocked" });
  });
});

describe("youtubeErrorCode", () => {
  it("does not take a missing format for a private video", () => {
    expect(youtubeErrorCode("ERROR: Requested format is not available.")).toBe("unreachable");
    expect(youtubeErrorCode("ERROR: This video is not available")).toBe("not_public");
  });
});

describe("clipping price", () => {
  it("charges only the chosen clips, 1 credit per started minute of each", () => {
    expect(
      clipsCost([
        { start: 0, end: 30_000 },
        { start: 100_000, end: 130_000 },
        { start: 500_000, end: 590_000 },
      ]),
    ).toBe(4);
    expect(clipsCost([])).toBe(0);
    expect(clipsMinimumCost(3)).toBe(3);
  });
});
