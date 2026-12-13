import type { BrollLayout } from "../broll/plan";
import type { AnimationIn } from "../captions/style";

// Sound design rules (2026-12-13, docs/features/motion-catalogue-v3.md section D): a sound effect
// is only placed when something on screen or in the words GIVES it a meaning. A cut alone is not a
// reason (Ashanti: "it is not because the shot changes that a whoosh goes everywhere").
//   - a transition sounds like the way it moves (whip = whoosh, flash = camera shutter…)
//   - a b-roll sounds like what it shows (a photo card = shutter, a magazine page = paper…)
//   - a key word sounds like what it means (money = coins, time = clock, fear = heartbeat…)
//   - a caption typed letter by letter = a keyboard
// Then at most ~10 sounds a minute, the most meaningful kept (pro edits: ~8 a minute).

export const SOUND_IDS = [
  "pop",
  "whoosh",
  "hit",
  "glitch",
  "tick",
  "swell",
  "type",
  "click",
  "paper",
  "clock",
  "shutter",
  "riser",
  "boom",
  "ding",
  "cash",
  "heartbeat",
] as const;
export type SoundId = (typeof SOUND_IDS)[number];

// What asked for a sound, the most important first: it wins when two sounds are too close.
export type SoundReason = "transition" | "broll" | "motion" | "meaning" | "entrance";
const PRIORITY: Record<SoundReason, number> = {
  transition: 4,
  broll: 3,
  motion: 3,
  meaning: 2,
  entrance: 1,
};

export type WantedSound = { at: number; sound: SoundId; volume: number; reason: SoundReason };

// The ear hears a sound "with" a picture when it lands just after it (measured in pro edits: an
// impact 20 ms after the frame, a pop 60 ms after the object shows, a click 10 ms after).
export const SOUND_OFFSET_MS: Partial<Record<SoundId, number>> = {
  pop: 60,
  hit: 20,
  boom: 20,
  click: 10,
  shutter: 10,
  ding: 40,
};

// Each b-roll layout has the sound of what it shows or of how it comes in.
export const BROLL_SOUND: Record<BrollLayout, SoundId> = {
  full: "whoosh",
  card: "shutter",
  split: "whoosh",
  band: "whoosh",
  side: "whoosh",
  corner: "pop",
  window: "click",
  leak: "swell",
  circle: "pop",
  editorial: "paper",
  object: "paper",
  mono: "shutter",
};

// Caption entrances that MEAN a sound. The others (fade, rise…) stay silent: a sound on every
// caption was the main fault of the first sound design.
export const ENTRANCE_SOUND: Partial<Record<AnimationIn, SoundId>> = {
  typewriter: "type",
  slam: "hit",
  split: "glitch",
  flicker: "glitch",
};

// Key words → the sound of what they mean. Lowercase, no accents; a word matches when it starts
// with one of these stems (4 letters or fewer: the whole word) (so "factures" matches "facture"). The 10 interface languages and the
// most common spoken ones are covered; a word that matches nothing simply gets no sound.
const MEANING_STEMS: [SoundId, string[]][] = [
  [
    "cash",
    [
      "argent", "money", "dinero", "dinheiro", "geld", "soldi", "denaro", "para", "pesa", "fric",
      "prix", "price", "precio", "preco", "preis", "prezzo", "fiyat", "bei",
      "payer", "paye", "paid", "pay", "pagar", "pagare", "zahlen", "odeme", "lipa",
      "vend", "sell", "sold", "vender", "verkauf", "vendere",
      "achet", "buy", "bought", "comprar", "kaufen", "compra", "nunua",
      "factur", "bill", "bills", "dollar", "euro", "euros", "franc", "fcfa", "cfa", "naira", "cedi", "shilling",
      "salaire", "salary", "riche", "rich", "rico", "reich", "profit", "benefice", "revenu", "income",
      "$", "€", "£",
    ],
  ],
  [
    "clock",
    [
      "temps", "time", "tiempo", "tempo", "zeit", "zaman", "wakati",
      "heure", "hour", "hora", "stunde", "ora", "saat", "saa",
      "minute", "minuto", "jour", "jours", "day", "days", "dia", "dias", "giorno", "siku", "journee",
      "tard", "late", "tarde", "spat", "tardi", "attend", "wait", "esper", "warten", "aspett",
      "deadline", "delai", "horloge", "clock", "montre", "watch", "annee", "year", "ans",
    ],
  ],
  [
    "heartbeat",
    [
      "peur", "fear", "afraid", "scared", "miedo", "medo", "angst", "paura", "korku", "hofu",
      "stress", "angoiss", "anxi", "panique", "panic", "coeur", "heart", "corazon", "coracao", "herz", "cuore", "kalp", "moyo",
    ],
  ],
  ["shutter", ["photo", "picture", "camera", "selfie", "foto", "fotograf", "kamera", "picha"]],
  [
    "ding",
    [
      "idee", "idees", "idea", "ideas", "astuce", "tip", "conseil", "advice", "consejo", "conselho", "tipp", "consiglio", "ipucu", "ushauri",
      "secret", "secreto", "segredo", "geheim", "segreto", "siri", "notification", "message", "mensaje", "mensagem", "nachricht",
    ],
  ],
  [
    "type",
    ["ecrir", "ecrit", "write", "wrote", "escrib", "escrev", "schreib", "scriv", "andika", "clavier", "keyboard", "texte", "text", "email", "mail"],
  ],
  ["paper", ["livre", "book", "books", "libro", "livro", "buch", "kitap", "kitabu", "page", "pages", "pagina", "seite", "document", "contrat", "contract", "papier", "paper", "papel", "carta"]],
  ["boom", ["jamais", "never", "nunca", "niemals", "asla", "kamwe", "fini", "enorme", "huge", "incroyable", "incredible", "crazy", "fou", "mort", "dead"]],
];

export function normalizeWord(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^[^\p{L}\p{N}$€£]+|[^\p{L}\p{N}$€£]+$/gu, "");
}

// The sound a word means, or null. Short words need an exact match ("ans", "day"), longer
// stems a start ("factures" → "factur").
export function meaningSound(text: string): SoundId | null {
  const word = normalizeWord(text);
  if (!word) return null;
  if (/\d/.test(word) && /[$€£]|fcfa|cfa/.test(word)) return "cash";
  for (const [sound, stems] of MEANING_STEMS) {
    for (const stem of stems) {
      if (stem.length <= 4 ? word === stem : word.startsWith(stem)) return sound;
    }
  }
  return null;
}

// At least this long between two sounds (a typed caption can follow a little closer).
export const SOUND_GAP_MS = 450;
// At most this many sounds a minute (and always a few in a short video).
export const MAX_SOUNDS_PER_MINUTE = 10;

// Keeps the most meaningful sounds: by priority, then the earliest; never two too close; never more
// than the cap. Returned in time order.
export function pickSounds(wanted: WantedSound[], durationMs: number): WantedSound[] {
  const cap = Math.max(3, Math.ceil((durationMs / 60000) * MAX_SOUNDS_PER_MINUTE));
  const ranked = wanted
    .filter((s) => s.at >= 0 && s.at < durationMs && s.volume > 0)
    .map((s) => ({ ...s, at: s.at + (SOUND_OFFSET_MS[s.sound] ?? 0) }))
    .sort((a, b) => PRIORITY[b.reason] - PRIORITY[a.reason] || a.at - b.at);
  const kept: WantedSound[] = [];
  for (const sound of ranked) {
    if (kept.length >= cap) break;
    if (kept.every((s) => Math.abs(s.at - sound.at) >= SOUND_GAP_MS)) kept.push(sound);
  }
  return kept.sort((a, b) => a.at - b.at);
}
