import type { Shot } from "./schemas";

// The edit of a ClipForge video: shots chosen by Claude (forge-produce), made safe here (inside each
// clip, covering the whole narration, sensible speeds), then turned into FFmpeg commands.

export const FADE_S = 0.3;
export const MIN_SPEED = 0.5;
export const MAX_SPEED = 2.5;
const MIN_SHOT_S = 0.6;

export type AssetSpan = { id: string; durationS: number };

const round = (value: number) => Math.round(value * 1000) / 1000;

// Every shot inside its clip, speed within bounds, and the shots end exactly at totalS.
export function repairShots(shots: readonly Shot[], assets: readonly AssetSpan[], totalS: number): Shot[] {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const kept: Shot[] = [];
  for (const shot of shots) {
    const asset = byId.get(shot.assetId);
    if (!asset || asset.durationS < 0.3) continue;
    const duration = Math.max(MIN_SHOT_S, shot.duration);
    let start = Math.min(Math.max(0, shot.in), Math.max(0, asset.durationS - 0.3));
    let length = Math.max(0.3, shot.out - start);
    let speed = length / duration;
    if (speed < MIN_SPEED || speed > MAX_SPEED) {
      speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
      length = duration * speed;
    }
    if (start + length > asset.durationS) {
      start = Math.max(0, asset.durationS - length);
      length = Math.min(length, asset.durationS - start);
    }
    kept.push({ ...shot, in: round(start), out: round(start + length), duration: round(duration) });
  }
  if (kept.length === 0) return [];
  // stretch or trim to the narration's length: the last shots absorb the difference
  let sum = kept.reduce((total, shot) => total + shot.duration, 0);
  while (sum - totalS > 0.01 && kept.length > 1 && sum - kept[kept.length - 1]!.duration >= totalS) {
    sum -= kept.pop()!.duration;
  }
  const last = kept[kept.length - 1]!;
  const lastDuration = Math.max(MIN_SHOT_S, last.duration + (totalS - sum));
  const asset = byId.get(last.assetId)!;
  const lastSpeed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, (last.out - last.in) / lastDuration));
  const lastLength = Math.min(asset.durationS - last.in, lastDuration * lastSpeed);
  kept[kept.length - 1] = { ...last, duration: round(lastDuration), out: round(last.in + lastLength) };
  // the first shot never fades in from nothing
  kept[0] = { ...kept[0]!, transition: "cut" };
  return kept;
}

// When Claude's plan is unusable: the clips in turn, cut on the beats, each part a new moment.
export function evenShots(
  assets: readonly AssetSpan[],
  beatSpans: readonly { start: number; end: number }[],
  totalS: number,
): Shot[] {
  const usable = assets.filter((asset) => asset.durationS >= 1);
  if (usable.length === 0) return [];
  const cuts: number[] = [];
  for (const span of beatSpans) {
    const length = span.end - span.start;
    const parts = Math.max(1, Math.round(length / 2.8));
    for (let k = 0; k < parts; k++) cuts.push(span.start + (length * k) / parts);
  }
  if (cuts.length === 0 || cuts[0]! > 0) cuts.unshift(0);
  const shots: Shot[] = [];
  const cursor = new Map<string, number>();
  cuts.forEach((start, index) => {
    const end = index + 1 < cuts.length ? cuts[index + 1]! : totalS;
    const duration = Math.max(MIN_SHOT_S, end - start);
    const asset = usable[index % usable.length]!;
    const from = cursor.get(asset.id) ?? 0;
    const length = Math.min(asset.durationS, duration);
    const begin = from + length <= asset.durationS ? from : 0;
    cursor.set(asset.id, begin + length);
    shots.push({
      assetId: asset.id,
      in: round(begin),
      out: round(begin + length),
      duration: round(duration),
      zoom: index % 3 === 0 ? "in" : "none",
      transition: "cut",
      sfx: null,
      reason: "",
    });
  });
  return repairShots(shots, usable, totalS);
}

const FPS = 30;

// One shot as a silent clip of exactly its length (plus the overlap of a fade into the next one):
// scaled to cover the frame, centred, sped up or slowed down, optionally zooming.
export function shotArgs(input: {
  source: string;
  output: string;
  shot: Shot;
  extraS: number;
  width: number;
  height: number;
}): string[] {
  const { shot, width, height } = input;
  const target = shot.duration + input.extraS;
  const speed = (shot.out - shot.in) / shot.duration;
  const sourceLength = Math.max(0.3, target * speed);
  const frames = Math.max(1, Math.round(target * FPS));
  const cover = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  const filters = [`setpts=(PTS-STARTPTS)/${speed.toFixed(4)}`, `fps=${FPS}`];
  if (shot.zoom === "none") {
    filters.push(cover);
  } else {
    // zoompan works on a larger picture so the slow move does not shake
    const big = `scale=${Math.round(width * 1.5)}:${Math.round(height * 1.5)}:force_original_aspect_ratio=increase,crop=${Math.round(width * 1.5)}:${Math.round(height * 1.5)}`;
    const z =
      shot.zoom === "in"
        ? `1+0.10*on/${frames}`
        : shot.zoom === "out"
          ? `1.10-0.10*on/${frames}`
          : `if(lt(on,5),1+0.16*on/5,1.16)`;
    filters.push(
      big,
      `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${width}x${height}:fps=${FPS}`,
    );
  }
  if (shot.transition === "flash") filters.push("fade=t=in:st=0:d=0.15:color=white");
  filters.push("format=yuv420p");
  return [
    "-y",
    "-ss",
    shot.in.toFixed(3),
    "-t",
    sourceLength.toFixed(3),
    "-i",
    input.source,
    "-an",
    "-vf",
    filters.join(","),
    "-frames:v",
    String(frames),
    "-r",
    String(FPS),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "16",
    input.output,
  ];
}

// The clips joined in order: a plain cut, or a short cross-fade when the next shot asks for one.
export function joinArgs(input: { clips: readonly string[]; shots: readonly Shot[]; output: string }): string[] {
  const { clips, shots } = input;
  const args = ["-y"];
  for (const clip of clips) args.push("-i", clip);
  if (clips.length === 1) {
    return [...args, "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", input.output];
  }
  const parts: string[] = [];
  let previous = "[0:v]";
  let length = shots[0]!.duration + (shots[1]?.transition === "fade" ? FADE_S : 0);
  for (let i = 1; i < clips.length; i++) {
    const label = i === clips.length - 1 ? "[vout]" : `[v${i}]`;
    const fades = shots[i]!.transition === "fade";
    if (fades) {
      parts.push(`${previous}[${i}:v]xfade=transition=fade:duration=${FADE_S}:offset=${(length - FADE_S).toFixed(3)}${label}`);
      length -= FADE_S;
    } else {
      parts.push(`${previous}[${i}:v]concat=n=2:v=1:a=0${label}`);
    }
    length += shots[i]!.duration + (shots[i + 1]?.transition === "fade" ? FADE_S : 0);
    previous = label;
  }
  return [
    ...args,
    "-filter_complex",
    parts.join(";"),
    "-map",
    "[vout]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "17",
    "-pix_fmt",
    "yuv420p",
    input.output,
  ];
}

// When each shot starts on the final timeline (sound effects land on the cuts)
export function shotStarts(shots: readonly Shot[]): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const shot of shots) {
    starts.push(round(cursor));
    cursor += shot.duration;
  }
  return starts;
}

// The final sound: narration parts at their offsets, the music under them (quieter while the voice
// speaks), the sound effects on the cuts; then the picture and the sound in one H.264 / AAC file.
export function mixArgs(input: {
  video: string;
  narration: readonly { file: string; offsetMs: number }[];
  music: { file: string; volume: number; ducking: boolean } | null;
  sfx: readonly { file: string; atS: number }[];
  sfxVolume: number;
  voiceVolume: number;
  totalS: number;
  output: string;
}): string[] {
  const args = ["-y", "-i", input.video];
  let index = 1;
  const filters: string[] = [];
  const voiceLabels: string[] = [];
  for (const part of input.narration) {
    args.push("-i", part.file);
    const label = `[n${index}]`;
    filters.push(`[${index}:a]aresample=48000,adelay=${part.offsetMs}|${part.offsetMs}${label}`);
    voiceLabels.push(label);
    index++;
  }
  filters.push(
    `${voiceLabels.join("")}amix=inputs=${voiceLabels.length}:normalize=0:dropout_transition=0,volume=${input.voiceVolume.toFixed(2)},asplit=2[voice][vkey]`,
  );
  const mixLabels = ["[voice]"];
  if (input.music) {
    args.push("-stream_loop", "-1", "-i", input.music.file);
    const fadeOut = Math.max(0, input.totalS - 1.5).toFixed(2);
    filters.push(
      `[${index}:a]aresample=48000,atrim=0:${input.totalS.toFixed(2)},volume=${input.music.volume.toFixed(2)},afade=t=in:d=0.8,afade=t=out:st=${fadeOut}:d=1.5[mraw]`,
    );
    if (input.music.ducking) {
      filters.push("[mraw][vkey]sidechaincompress=threshold=0.04:ratio=6:attack=30:release=450[music]");
    } else {
      filters.push("[mraw]anull[music]");
      filters.push("[vkey]anullsink");
    }
    mixLabels.push("[music]");
    index++;
  } else {
    filters.push("[vkey]anullsink");
  }
  input.sfx.forEach((effect, k) => {
    args.push("-i", effect.file);
    const delay = Math.max(0, Math.round(effect.atS * 1000));
    filters.push(
      `[${index}:a]aresample=48000,volume=${input.sfxVolume.toFixed(2)},adelay=${delay}|${delay}[s${k}]`,
    );
    mixLabels.push(`[s${k}]`);
    index++;
  });
  filters.push(
    `${mixLabels.join("")}amix=inputs=${mixLabels.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95,atrim=0:${input.totalS.toFixed(2)}[aout]`,
  );
  return [
    ...args,
    "-filter_complex",
    filters.join(";"),
    "-map",
    "0:v:0",
    "-map",
    "[aout]",
    // the picture is already encoded once: copied, never encoded a second time here
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-t",
    input.totalS.toFixed(2),
    "-movflags",
    "+faststart",
    input.output,
  ];
}
