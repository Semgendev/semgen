// Fetches the auto-edit sound effects from Freesound (CC0 only: public domain, free for commercial
// use and redistribution), cleans them (silence trimmed, length capped, level matched, fade out) and
// writes public/sfx/<type>-<n>.mp3, public/sfx/CREDITS.md and src/features/edit/sfx-manifest.ts.
// Needs ffmpeg on the PATH. Run again after changing the list:
//   node scripts/fetch-sfx.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "sfx");
const MANIFEST = join(ROOT, "src", "features", "edit", "sfx-manifest.ts");
const CC0 = "creativecommons.org/publicdomain/zero/1.0/";
const HEADERS = { "User-Agent": "Mozilla/5.0 (sfx fetch script)" };

// Per type: the chosen Freesound sounds, the longest we keep (s), the loudness we aim for (mean
// dB) and whether the sound builds up to its peak (risers: we keep the END and align the peak).
const TYPES = {
  pop: { ids: [878245, 789793, 792928], maxS: 0.45, meanDb: -19, rise: false },
  whoosh: { ids: [877976, 667419, 521996], maxS: 0.9, meanDb: -21, rise: false },
  hit: { ids: [718004, 523783, 439747], maxS: 1.6, meanDb: -17, rise: false },
  glitch: { ids: [832726, 834162, 458065], maxS: 0.7, meanDb: -21, rise: false },
  tick: { ids: [380137, 641243, 883620], maxS: 0.25, meanDb: -22, rise: false },
  swell: { ids: [774635, 418724, 811715], maxS: 1.3, meanDb: -23, rise: true },
  // 2026-12-13: sounds that MEAN something (see docs/features/motion-catalogue-v3.md, section D)
  type: { ids: [813214, 690655, 539146], maxS: 0.7, meanDb: -25, rise: false },
  click: { ids: [678248, 213004, 153093], maxS: 0.2, meanDb: -22, rise: false },
  paper: { ids: [147285, 667396, 484968], maxS: 0.7, meanDb: -23, rise: false },
  clock: { ids: [418896, 667397, 507715], maxS: 1.2, meanDb: -23, rise: false },
  shutter: { ids: [862287, 676375, 271010], maxS: 0.5, meanDb: -21, rise: false },
  riser: { ids: [859482, 754566, 757896], maxS: 2.0, meanDb: -23, rise: true },
  boom: { ids: [882994, 825964, 879272], maxS: 2.2, meanDb: -17, rise: false },
  ding: { ids: [878254, 877873, 495650], maxS: 0.9, meanDb: -22, rise: false },
  cash: { ids: [209578, 223341, 529261], maxS: 1.2, meanDb: -21, rise: false },
  heartbeat: { ids: [784658, 877805, 384662], maxS: 1.6, meanDb: -18, rise: false },
};

function ffmpeg(args) {
  try {
    return execFileSync("ffmpeg", ["-hide_banner", "-y", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    throw new Error(String(error.stderr ?? error));
  }
}

// Mono samples of a file, to find where its peak is.
function peakTimeS(file) {
  const raw = execFileSync("ffmpeg", ["-hide_banner", "-i", file, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 });
  const samples = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  // loudest 20 ms window
  const win = 441;
  let best = 0;
  let at = 0;
  for (let i = 0; i + win < samples.length; i += win / 2) {
    let sum = 0;
    for (let j = i; j < i + win; j += 1) sum += samples[j] * samples[j];
    if (sum > best) {
      best = sum;
      at = i;
    }
  }
  return (at + win / 2) / 22050;
}

function durationS(file) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

function volumeDetect(file) {
  // ffmpeg writes its report on stderr
  return spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "sfx-"));
  const manifest = {};
  const credits = [];
  try {
    for (const [type, conf] of Object.entries(TYPES)) {
      manifest[type] = [];
      for (const [index, id] of conf.ids.entries()) {
        const page = await (await fetch(`https://freesound.org/s/${id}/`, { headers: HEADERS })).text();
        if (!page.includes(CC0)) throw new Error(`Sound ${id} is not CC0 any more: pick another one`);
        const title = (page.match(/<title>Freesound - ([^<]*)<\/title>/) ?? [])[1] ?? String(id);
        const url = (page.match(/<link rel="canonical" href="([^"]*)"/) ?? [])[1] ?? `https://freesound.org/s/${id}/`;
        const preview = (page.match(/https:\/\/cdn\.freesound\.org\/previews\/\d+\/\d+_\d+-hq\.mp3/) ?? [])[0];
        if (!preview) throw new Error(`No preview found for sound ${id}`);
        const source = join(work, `${id}.mp3`);
        writeFileSync(source, Buffer.from(await (await fetch(preview, { headers: HEADERS })).arrayBuffer()));

        // 1. trim the silence before the sound; a riser keeps its end (the part that builds up)
        const trimmed = join(work, `${id}-trim.wav`);
        const total = durationS(source);
        const filters = ["silenceremove=start_periods=1:start_threshold=-50dB"];
        if (conf.rise) {
          // reverse, trim the silence after it, keep the last maxS, reverse back
          filters.splice(0, 1, "areverse", "silenceremove=start_periods=1:start_threshold=-50dB", `atrim=0:${conf.maxS}`, "areverse");
        } else {
          filters.push(`atrim=0:${conf.maxS}`);
        }
        ffmpeg(["-i", source, "-af", filters.join(","), "-ar", "44100", "-ac", "2", trimmed]);
        const len = durationS(trimmed);

        // 2. fade in a riser, fade out the tail, then match the loudness without clipping
        const fadeOut = Math.min(0.12, len * 0.3);
        const shaped = join(work, `${id}-shape.wav`);
        const shape = [`afade=t=out:st=${Math.max(0, len - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`];
        if (conf.rise) shape.unshift(`afade=t=in:st=0:d=${(len * 0.4).toFixed(3)}`);
        else shape.unshift("afade=t=in:st=0:d=0.003");
        ffmpeg(["-i", trimmed, "-af", shape.join(","), shaped]);
        const mean = Number((volumeDetect(shaped).match(/mean_volume: ([-\d.]+)/) ?? [])[1] ?? conf.meanDb);
        const gain = conf.meanDb - mean;

        const name = `${type}-${index + 1}.mp3`;
        const target = join(OUT, name);
        ffmpeg(["-i", shaped, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:attack=1:release=40:level=false`, "-codec:a", "libmp3lame", "-b:a", "160k", target]);

        // 3. where the peak is: the video starts the sound this much early so the peak lands on
        // the moment (a whoosh peaks mid-way, a riser at its end)
        const peak = peakTimeS(target);
        const leadMs = type === "whoosh" || conf.rise ? Math.round(peak * 1000) : 0;
        manifest[type].push({ file: name, leadMs, durationMs: Math.round(durationS(target) * 1000) });
        credits.push(`| ${name} | ${title.replace(/\|/g, "/")} | ${url} | CC0 1.0 |`);
        console.log(type, index + 1, title, `${len.toFixed(2)}s (from ${total.toFixed(2)}s)`, `gain ${gain.toFixed(1)} dB`, `lead ${leadMs} ms`);
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  writeFileSync(
    join(OUT, "CREDITS.md"),
    [
      "# Sound effects",
      "",
      "All from Freesound under CC0 1.0 (public domain dedication): free for any use, commercial",
      "included, with no attribution required. Credited anyway, with thanks. Cleaned and levelled by",
      "`scripts/fetch-sfx.mjs`.",
      "",
      "| File | Original | Source | Licence |",
      "|---|---|---|---|",
      ...credits,
      "",
    ].join("\n"),
  );

  writeFileSync(
    MANIFEST,
    [
      "// Generated by scripts/fetch-sfx.mjs: do not edit by hand.",
      "// leadMs: how long after its start the sound peaks (the video starts it that much early).",
      `export const SFX_MANIFEST = ${JSON.stringify(manifest, null, 2)} as const;`,
      "",
    ].join("\n"),
  );
}

await main();
