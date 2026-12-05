// Makes the sound effects of the auto-edit (public/sfx/*.wav), synthesized from scratch: they are
// SemGen's own sounds, with no licence to follow. Run again after changing a sound:
//   node scripts/make-sfx.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 44100;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sfx");

// fixed seed: the same files every time
let seed = 7;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const buffer = (seconds) => new Float32Array(Math.round(seconds * RATE));

// 2-pole state-variable filter, cutoff may change per sample
function svf(input, cutoffAt, q = 0.7, mode = "band") {
  const out = new Float32Array(input.length);
  let low = 0;
  let band = 0;
  for (let i = 0; i < input.length; i += 1) {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoffAt(i / RATE), RATE / 6)) / RATE);
    const high = input[i] - low - band / q;
    band += f * high;
    low += f * band;
    out[i] = mode === "low" ? low : mode === "high" ? high : band;
  }
  return out;
}

function normalize(samples, peakDb = -3) {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 10 ** (peakDb / 20) / peak : 1;
  // 3 ms fade-in / 8 ms fade-out: no click at either end
  const fadeIn = Math.round(0.003 * RATE);
  const fadeOut = Math.round(0.008 * RATE);
  return samples.map((s, i) => {
    const edge = Math.min(1, i / fadeIn, (samples.length - 1 - i) / fadeOut);
    return s * gain * Math.max(0, edge);
  });
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVE", 8);
  head.write("fmt ", 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

// A bubbly "pop": a sine that drops in pitch, with a tiny click on top.
function pop() {
  const s = buffer(0.14);
  let phase = 0;
  for (let i = 0; i < s.length; i += 1) {
    const t = i / RATE;
    phase += (2 * Math.PI * (320 + 700 * Math.exp(-t / 0.018))) / RATE;
    s[i] = Math.sin(phase) * Math.exp(-t / 0.035) + (random() * 2 - 1) * 0.25 * Math.exp(-t / 0.003);
  }
  return s;
}

// Air rushing past: noise through a band that sweeps up then down.
function whoosh() {
  const length = 0.42;
  const noise = buffer(length).map(() => random() * 2 - 1);
  const swept = svf(noise, (t) => 300 + 3200 * Math.sin((Math.PI * t) / length) ** 2, 1.6);
  return swept.map((v, i) => {
    const x = i / swept.length;
    // rises slowly, falls fast: it moves forward
    return v * (x < 0.65 ? (x / 0.65) ** 2 : ((1 - x) / 0.35) ** 1.5);
  });
}

// A deep cinematic impact: falling low sine, soft saturation, a short dark noise burst.
function hit() {
  const s = buffer(0.6);
  let phase = 0;
  const noise = svf(
    buffer(0.6).map(() => random() * 2 - 1),
    () => 900,
    0.7,
    "low",
  );
  for (let i = 0; i < s.length; i += 1) {
    const t = i / RATE;
    phase += (2 * Math.PI * (48 + 90 * Math.exp(-t / 0.04))) / RATE;
    const body = Math.tanh(1.8 * Math.sin(phase)) * Math.exp(-t / 0.22);
    s[i] = body + noise[i] * 1.6 * Math.exp(-t / 0.025);
  }
  return s;
}

// Digital stutter: short square bursts at random pitches, chopped and bit-crushed.
function glitch() {
  const s = buffer(0.22);
  const sliceLength = Math.round(0.018 * RATE);
  let freq = 400;
  let on = true;
  for (let i = 0; i < s.length; i += 1) {
    if (i % sliceLength === 0) {
      freq = 180 + random() * 1800;
      on = random() > 0.25;
    }
    const square = Math.sin((2 * Math.PI * freq * i) / RATE) > 0 ? 1 : -1;
    const crushed = Math.round((square * 0.6 + (random() * 2 - 1) * 0.4) * 4) / 4;
    s[i] = on ? crushed * (1 - i / s.length) ** 0.5 : 0;
  }
  return s;
}

// A small dry tick (typewriter).
function tick() {
  const s = buffer(0.05);
  for (let i = 0; i < s.length; i += 1) {
    const t = i / RATE;
    s[i] =
      Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t / 0.006) +
      (random() * 2 - 1) * 0.5 * Math.exp(-t / 0.002);
  }
  return svf(s, () => 3000, 0.8, "high");
}

// A soft shimmer that swells in and fades: a bright chord with a little airy noise.
function swell() {
  const length = 0.5;
  const s = buffer(length);
  const notes = [880, 1108.73, 1318.51, 1760];
  const air = svf(
    buffer(length).map(() => random() * 2 - 1),
    () => 6000,
    0.7,
    "high",
  );
  for (let i = 0; i < s.length; i += 1) {
    const t = i / RATE;
    const x = t / length;
    const envelope = x < 0.45 ? Math.sin((Math.PI / 2) * (x / 0.45)) ** 2 : ((1 - x) / 0.55) ** 2;
    const tremolo = 1 + 0.15 * Math.sin(2 * Math.PI * 9 * t);
    let chord = 0;
    notes.forEach((f, n) => {
      chord += Math.sin(2 * Math.PI * f * t * (1 + 0.002 * n)) / notes.length;
    });
    s[i] = (chord * tremolo + air[i] * 0.03) * envelope;
  }
  return s;
}

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries({ pop, whoosh, hit, glitch, tick, swell })) {
  const file = join(OUT, `${name}.wav`);
  writeFileSync(file, wav(normalize(make())));
  console.log("wrote", file);
}
