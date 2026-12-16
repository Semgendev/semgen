// Which frames of a video Claude looks at. Sending every frame would be slow and costly: the scene
// changes found by FFmpeg are kept first (that is where something new happens), then the gaps are
// filled evenly so that a long shot without cuts (a cleaning video, a slow transformation) is still
// followed from start to end. Always the first and the last moment (before / after).

export function sampleTimes(durationS: number, sceneChanges: readonly number[], maxFrames: number): number[] {
  if (durationS <= 0 || maxFrames <= 0) return [];
  const end = Math.max(0, durationS - 0.15);
  const minGap = Math.max(0.6, durationS / (maxFrames * 2.5));
  const picked: number[] = [];
  const add = (t: number) => {
    const at = Math.min(end, Math.max(0, t));
    if (picked.every((other) => Math.abs(other - at) >= minGap)) picked.push(at);
  };
  add(0.1);
  add(end);
  // the strongest cuts first would need scores; time order keeps the spread fair instead
  const scenes = [...sceneChanges].filter((t) => t > 0 && t < end).sort((a, b) => a - b);
  const sceneBudget = Math.max(0, Math.round(maxFrames * 0.6) - picked.length);
  const stride = scenes.length > sceneBudget && sceneBudget > 0 ? scenes.length / sceneBudget : 1;
  for (let i = 0; i < scenes.length && picked.length < 2 + sceneBudget; i += stride) {
    add(scenes[Math.floor(i)]! + 0.25);
  }
  // fill the widest gaps until the budget is used
  while (picked.length < maxFrames) {
    const sorted = [...picked].sort((a, b) => a - b);
    let widest = 0;
    let at = -1;
    for (let i = 0; i < sorted.length - 1; i++) {
      const gap = sorted[i + 1]! - sorted[i]!;
      if (gap > widest) {
        widest = gap;
        at = (sorted[i]! + sorted[i + 1]!) / 2;
      }
    }
    if (at < 0 || widest < minGap * 2) break;
    picked.push(at);
  }
  return picked.sort((a, b) => a - b).map((t) => Math.round(t * 100) / 100);
}

// "pts_time:12.345" lines of FFmpeg's showinfo filter → seconds
export function parseShowinfoTimes(stderr: string): number[] {
  const times: number[] = [];
  for (const match of stderr.matchAll(/pts_time:([\d.]+)/g)) {
    const value = Number(match[1]);
    if (Number.isFinite(value)) times.push(value);
  }
  return times;
}

// FFmpeg's silencedetect → silent spans
export function parseSilences(stderr: string): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  let open: number | null = null;
  for (const line of stderr.split("\n")) {
    const start = line.match(/silence_start: ([\d.]+)/);
    if (start) open = Number(start[1]);
    const end = line.match(/silence_end: ([\d.]+)/);
    if (end && open !== null) {
      spans.push({ start: open, end: Number(end[1]) });
      open = null;
    }
  }
  return spans;
}

// FFmpeg's astats per second (RMS level in dB) → a 0..1 energy curve, one value per second
export function parseEnergy(stderr: string): number[] {
  const levels: number[] = [];
  for (const match of stderr.matchAll(/lavfi\.astats\.Overall\.RMS_level=(-?[\d.]+|-inf)/g)) {
    const db = match[1] === "-inf" ? -90 : Number(match[1]);
    levels.push(Math.min(1, Math.max(0, (db + 60) / 60)));
  }
  return levels.map((value) => Math.round(value * 100) / 100);
}

// A compact description of the energy for the prompt: "0-5s low, 5-12s rising…"
export function describeEnergy(levels: readonly number[], bucketS = 5): string {
  if (levels.length === 0) return "no audio";
  const parts: string[] = [];
  for (let start = 0; start < levels.length; start += bucketS) {
    const slice = levels.slice(start, start + bucketS);
    const mean = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    const label = mean < 0.2 ? "silent" : mean < 0.45 ? "low" : mean < 0.7 ? "medium" : "high";
    parts.push(`${start}-${start + slice.length}s ${label}`);
  }
  return parts.join(", ");
}
