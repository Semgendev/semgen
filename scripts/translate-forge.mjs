// Translates the "forge" namespace (and the two ClipForge dashboard texts) from English into the
// other interface languages with Claude, keeping every key, {variable} and ICU plural intact.
// Run: node --env-file=.env.local scripts/translate-forge.mjs [lang…]
import { readFileSync, writeFileSync } from "node:fs";

const LANGS = { es: "Spanish", pt: "Portuguese (Brazil)", de: "German", it: "Italian", tr: "Turkish", sw: "Swahili", ar: "Arabic", hi: "Hindi" };
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LANGS);
const en = JSON.parse(readFileSync("messages/en.json", "utf8"));
const source = { forge: en.forge, dashboard: { forgeTitle: en.dashboard.forgeTitle, forgeText: en.dashboard.forgeText } };

const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const vars = (s) => (String(s).match(/(?<!(?:one|other|few|many|two|zero|=\d+) )\{(\w+)\s*[},]/g) ?? []).map((v) => v.replace(/[\s},]/g, "")).sort().join(",");
const get = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);

async function translate(lang, name) {
  const system = `You translate the user interface of a video creation web app (ClipForge Studio, part of SemGen) from English into ${name}. Natural, concise UI wording a native speaker would expect; informal "you" where the language allows it. Keep product names (ClipForge Studio, SemGen, ElevenLabs, Freesound, TikTok, YouTube, Instagram, Reels, Shorts, MP4, H.264, CC0, CC BY) unchanged. Keep every {placeholder} and ICU plural syntax exactly ({count, plural, one {...} other {...}} — translate only the words inside the branches; keep # signs). Return ONLY the JSON object with exactly the same keys.`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 32000, output_config: { effort: "low" }, system, messages: [{ role: "user", content: JSON.stringify(source) }] }),
    });
    if (!response.ok) {
      console.error(lang, "HTTP", response.status);
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    const data = await response.json();
    const text = data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    try {
      const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      const missing = keys(source).filter((k) => typeof get(json, k) !== "string");
      const broken = keys(source).filter((k) => typeof get(json, k) === "string" && vars(get(json, k)) !== vars(get(source, k)));
      if (missing.length || broken.length) {
        console.error(lang, "attempt", attempt, "missing", missing.slice(0, 5), "broken", broken.slice(0, 5));
        continue;
      }
      return json;
    } catch (e) {
      console.error(lang, "bad json", String(e).slice(0, 100));
    }
  }
  throw new Error(`failed ${lang}`);
}

await Promise.all(
  wanted.map(async (lang) => {
    const out = await translate(lang, LANGS[lang]).catch((e) => (console.error(String(e)), null));
    if (!out) return;
    const file = `messages/${lang}.json`;
    const messages = JSON.parse(readFileSync(file, "utf8"));
    messages.forge = out.forge;
    messages.dashboard = { ...messages.dashboard, ...out.dashboard };
    writeFileSync(file, JSON.stringify(messages, null, 2) + "\n");
    console.log(lang, "ok");
  }),
);
