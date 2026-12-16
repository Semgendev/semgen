import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import { runFfmpeg } from "@/features/media/ffmpeg";
import { createAssemblyAiProvider } from "@/features/transcription/providers/assemblyai";
import type { TranscriptWord } from "@/features/transcription/types";

import { parseEnergy, parseShowinfoTimes, parseSilences } from "../frames";

// FFmpeg with its informative output kept (filters like showinfo, silencedetect, astats log there).
export function ffmpegCapture(args: string[]): Promise<string> {
  const binary = process.env.FFMPEG_PATH ?? "ffmpeg";
  return new Promise((resolve, reject) => {
    const child = spawn(binary, ["-hide_banner", "-nostats", ...args]);
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 4_000_000) stderr = stderr.slice(-2_000_000);
    });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(stderr) : reject(new Error(`ffmpeg_failed: ${stderr.slice(-800)}`))));
  });
}

export async function sceneChanges(file: string, threshold = 0.3): Promise<number[]> {
  const stderr = await ffmpegCapture([
    "-i",
    file,
    "-an",
    "-vf",
    `scale=320:-2,select='gt(scene,${threshold})',showinfo`,
    "-f",
    "null",
    "-",
  ]).catch(() => "");
  return parseShowinfoTimes(stderr);
}

// One small JPEG per time (512 px on the long side: enough for Claude, light to send)
export async function extractFrames(file: string, times: readonly number[], dir: string, prefix: string): Promise<{ at: number; path: string }[]> {
  const frames: { at: number; path: string }[] = [];
  for (const [index, at] of times.entries()) {
    const path = join(dir, `${prefix}-${index}.jpg`);
    try {
      await runFfmpeg([
        "-y",
        "-ss",
        at.toFixed(2),
        "-i",
        file,
        "-frames:v",
        "1",
        "-vf",
        "scale='if(gt(iw,ih),512,-2)':'if(gt(iw,ih),-2,512)'",
        "-q:v",
        "5",
        path,
      ]);
      frames.push({ at, path });
    } catch {
      // a frame past the real end: skipped
    }
  }
  return frames;
}

export async function audioFacts(file: string): Promise<{ silences: { start: number; end: number }[]; energy: number[] }> {
  const stderr = await ffmpegCapture([
    "-i",
    file,
    "-vn",
    "-af",
    "silencedetect=noise=-38dB:d=0.6,asetnsamples=n=48000:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level",
    "-f",
    "null",
    "-",
  ]).catch(() => "");
  return { silences: parseSilences(stderr), energy: parseEnergy(stderr) };
}

// Speech of a reference, through AssemblyAI (language detected). null when there is none.
export async function transcribeFile(
  supabase: SupabaseClient,
  file: string,
  dir: string,
  key: string,
): Promise<{ words: TranscriptWord[]; language: string } | null> {
  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  if (!apiKey) return null;
  const audio = join(dir, `${key.replace(/\W/g, "_")}.m4a`);
  await runFfmpeg(["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "aac", "-b:a", "32k", audio]);
  const storageKey = `${key}.m4a`;
  const { error } = await supabase.storage
    .from("forge-media")
    .upload(storageKey, await readFile(audio), { contentType: "audio/mp4", upsert: true });
  if (error) return null;
  try {
    const { data: signed } = await supabase.storage.from("forge-media").createSignedUrl(storageKey, 3600);
    if (!signed) return null;
    const provider = createAssemblyAiProvider(apiKey, process.env.ASSEMBLYAI_BASE_URL);
    const externalId = await provider.submit({ mediaUrl: signed.signedUrl, language: null });
    let status = await provider.check(externalId);
    for (let poll = 0; status.state === "processing" && poll < 150; poll++) {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      status = await provider.check(externalId);
    }
    if (status.state !== "completed") return null;
    return { words: status.result.words, language: status.result.language };
  } catch {
    return null;
  } finally {
    await supabase.storage.from("forge-media").remove([storageKey]);
  }
}
