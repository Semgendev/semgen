// One-off tool: downloads the caption fonts (SIL OFL 1.1) from Google Fonts into public/fonts/captions
// and writes src/features/captions/fonts-data.ts, so the app serves them itself (no third-party
// request, faster and private). Run again only when a font or a weight is added:
//   node scripts/host-caption-fonts.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { basename } from "node:path";

// latin-ext + vietnamese: the dotted letters of Yoruba, Igbo, Fon, Ewe (ẹ ọ ṣ ɛ ɔ…) and Vietnamese;
// cyrillic + greek: Russian, Ukrainian, Bulgarian, Serbian, Greek… A subset the font lacks is skipped
// (the Noto Sans fallback below draws those letters then).
const SUBSETS = ["latin", "latin-ext", "vietnamese", "cyrillic", "cyrillic-ext", "greek"];
const SCRIPT_WEIGHTS = { normal: ["500", "600", "700", "800", "900"] };
// [font id, @remotion/google-fonts module, { style: weights }, subsets?]
const FONTS = [
  ["anton", "Anton", { normal: ["400"] }],
  ["bebas", "BebasNeue", { normal: ["400"] }],
  ["montserrat", "Montserrat", { italic: ["800", "900"], normal: ["500", "700", "800", "900"] }],
  ["playfair", "PlayfairDisplay", { normal: ["700", "900"], italic: ["400", "700", "900"] }],
  ["poppins", "Poppins", { normal: ["500", "600", "700", "800", "900"] }],
  ["instrument", "InstrumentSerif", { normal: ["400"], italic: ["400"] }],
  ["inter-tight", "InterTight", { normal: ["500", "600", "700", "800"] }],
  ["pinyon", "PinyonScript", { normal: ["400"] }],
  ["manrope", "Manrope", { normal: ["500", "600", "700"] }],
  ["bricolage", "BricolageGrotesque", { normal: ["600", "700", "800"] }],
  ["fraunces", "Fraunces", { italic: ["400", "600"], normal: ["600", "700"] }],
  ["syne", "Syne", { normal: ["600", "700", "800"] }],
  ["sora", "Sora", { normal: ["600", "700", "800"] }],
  ["dm-serif", "DMSerifDisplay", { italic: ["400"], normal: ["400"] }],
  ["outfit", "Outfit", { normal: ["300", "500", "600", "700", "800"] }],
  ["anybody", "Anybody", { normal: ["700", "800"] }],
  ["inter", "Inter", { normal: ["300", "400", "500", "700", "800", "900"] }],
  ["figtree", "Figtree", { normal: ["700", "900"], italic: ["300", "400", "800", "900"] }],
  ["newsreader", "Newsreader", { normal: ["400", "500"], italic: ["400"] }],
  ["great-vibes", "GreatVibes", { normal: ["400"] }],
  // Arial-like grotesque (Apache-2.0): the bold of newsroom titles (composed style)
  ["arimo", "Arimo", { normal: ["700"] }],
  ["bodoni", "BodoniModa", { normal: ["400", "700"], italic: ["500", "700", "900"] }],
  // premium library (2026-12-06, Ashanti: "fonts that do not all look alike"), all SIL OFL 1.1
  // except Permanent Marker (Apache-2.0); offered in the word / caption font picker
  ["gloock", "Gloock", { normal: ["400"] }],
  ["cormorant", "CormorantGaramond", { normal: ["700"], italic: ["500", "700"] }],
  ["caslon", "LibreCaslonDisplay", { normal: ["400"] }],
  ["young-serif", "YoungSerif", { normal: ["400"] }],
  ["italiana", "Italiana", { normal: ["400"] }],
  ["gilda", "GildaDisplay", { normal: ["400"] }],
  ["space-grotesk", "SpaceGrotesk", { normal: ["500", "700"] }],
  ["unbounded", "Unbounded", { normal: ["600", "800"] }],
  ["big-shoulders", "BigShoulders", { normal: ["800", "900"] }],
  ["oswald", "Oswald", { normal: ["600", "700"] }],
  ["archivo-black", "ArchivoBlack", { normal: ["400"] }],
  ["instrument-sans", "InstrumentSans", { normal: ["600", "700"], italic: ["600"] }],
  ["geist", "Geist", { normal: ["500", "700", "900"] }],
  ["dela-gothic", "DelaGothicOne", { normal: ["400"] }],
  ["shrikhand", "Shrikhand", { normal: ["400"] }],
  ["permanent-marker", "PermanentMarker", { normal: ["400"] }],
  ["caveat", "Caveat", { normal: ["700"] }],
  ["space-mono", "SpaceMono", { normal: ["700"] }],
  ["syncopate", "Syncopate", { normal: ["700"] }],
  ["michroma", "Michroma", { normal: ["400"] }],
  // Arabic letters of every style (variable font: one file for all the weights)
  ["cairo", "Cairo", { normal: ["500", "600", "700", "800", "900"] }, ["arabic"]],
  // Devanagari letters (Hindi, Marathi, Nepali) of every style
  [
    "noto-devanagari",
    "NotoSansDevanagari",
    { normal: ["500", "600", "700", "800", "900"] },
    ["devanagari"],
  ],
  // the other scripts of the translation languages, each used only when a caption contains it
  [
    "noto-sans",
    "NotoSans",
    SCRIPT_WEIGHTS,
    ["latin-ext", "vietnamese", "cyrillic", "cyrillic-ext", "greek", "greek-ext"],
  ],
  ["noto-ethiopic", "NotoSansEthiopic", SCRIPT_WEIGHTS, ["ethiopic"]],
  ["noto-bengali", "NotoSansBengali", SCRIPT_WEIGHTS, ["bengali"]],
  ["noto-gurmukhi", "NotoSansGurmukhi", SCRIPT_WEIGHTS, ["gurmukhi"]],
  ["noto-gujarati", "NotoSansGujarati", SCRIPT_WEIGHTS, ["gujarati"]],
  ["noto-tamil", "NotoSansTamil", SCRIPT_WEIGHTS, ["tamil"]],
  ["noto-telugu", "NotoSansTelugu", SCRIPT_WEIGHTS, ["telugu"]],
  ["noto-kannada", "NotoSansKannada", SCRIPT_WEIGHTS, ["kannada"]],
  ["noto-malayalam", "NotoSansMalayalam", SCRIPT_WEIGHTS, ["malayalam"]],
  ["noto-sinhala", "NotoSansSinhala", SCRIPT_WEIGHTS, ["sinhala"]],
  ["noto-thai", "NotoSansThai", SCRIPT_WEIGHTS, ["thai"]],
  ["noto-lao", "NotoSansLao", SCRIPT_WEIGHTS, ["lao"]],
  ["noto-khmer", "NotoSansKhmer", SCRIPT_WEIGHTS, ["khmer"]],
  ["noto-myanmar", "NotoSansMyanmar", SCRIPT_WEIGHTS, ["myanmar"]],
  ["noto-hebrew", "NotoSansHebrew", SCRIPT_WEIGHTS, ["hebrew"]],
  ["noto-georgian", "NotoSansGeorgian", SCRIPT_WEIGHTS, ["georgian"]],
  ["noto-armenian", "NotoSansArmenian", SCRIPT_WEIGHTS, ["armenian"]],
];

const outDir = new URL("../public/fonts/captions/", import.meta.url);
await mkdir(outDir, { recursive: true });

const downloaded = new Map();
async function fetchFile(url) {
  const name = `${basename(new URL(url).pathname)}`;
  if (!downloaded.has(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    await writeFile(new URL(name, outDir), Buffer.from(await response.arrayBuffer()));
    downloaded.set(url, name);
  }
  return downloaded.get(url);
}

const faces = [];
for (const [id, moduleName, styles, subsets = SUBSETS] of FONTS) {
  const info = (await import(`@remotion/google-fonts/${moduleName}`)).getInfo();
  for (const [style, weights] of Object.entries(styles)) {
    for (const weight of weights) {
      for (const subset of subsets) {
        const url = info.fonts[style]?.[weight]?.[subset];
        if (!url) continue;
        faces.push({
          id,
          family: info.fontFamily,
          style,
          weight,
          file: await fetchFile(url),
          unicodeRange: info.unicodeRanges[subset],
        });
      }
    }
  }
}

const source = `// Generated by scripts/host-caption-fonts.mjs: do not edit by hand.
export type FontFaceData = {
  id: string;
  family: string;
  style: "normal" | "italic";
  weight: string;
  file: string;
  unicodeRange: string;
};

export const FONT_FACES: FontFaceData[] = ${JSON.stringify(faces, null, 2)};
`;
await writeFile(new URL("../src/features/captions/fonts-data.ts", import.meta.url), source);
console.log(`${faces.length} faces, ${downloaded.size} files`);
