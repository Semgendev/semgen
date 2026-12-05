"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Captions, Languages, ScanFace, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { withBasePath } from "@/lib/base-path";

import { SHOWCASE_COLORS } from "./showcase-colors";

// The right half of the login page (large screens only): a real SemGen result, a 16:9 interview
// reframed to 9:16 by "follow the person", with word-by-word captions that switch language, and
// floating glass badges. The video (150 KB) is only loaded where the panel is shown.

// Demo content, not interface text: the same line in several languages, to show the translation.
const DEMO_LINES: { lang: string; words: string[] }[] = [
  { lang: "FR", words: ["Tes", "vidéos", "prennent", "vie"] },
  { lang: "EN", words: ["Your", "videos", "come", "alive"] },
  { lang: "ES", words: ["Tus", "vídeos", "cobran", "vida"] },
  { lang: "SW", words: ["Video", "zako", "zinapata", "uhai"] },
  { lang: "PT", words: ["Seus", "vídeos", "ganham", "vida"] },
];
const WORD_MS = 420;
const LINE_HOLD_MS = 1400;

function useWideScreen(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

function DemoCaptions() {
  const reduced = useReducedMotion();
  const [line, setLine] = useState(0);
  const [shown, setShown] = useState(reduced ? 4 : 0);
  const current = DEMO_LINES[line]!;

  useEffect(() => {
    if (reduced) return;
    const done = shown >= current.words.length;
    const timer = setTimeout(
      () => {
        if (done) {
          setLine((value) => (value + 1) % DEMO_LINES.length);
          setShown(0);
        } else {
          setShown((value) => value + 1);
        }
      },
      done ? LINE_HOLD_MS : WORD_MS,
    );
    return () => clearTimeout(timer);
  }, [shown, current.words.length, reduced]);

  return (
    <div
      className="absolute inset-x-3 bottom-[22%] flex flex-col items-center gap-2"
      aria-hidden="true"
    >
      {/* a new line clears the old one at once: the tag and the words always change together */}
      <motion.span
        key={current.lang}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-soft text-text rounded-full px-2 py-0.5 font-mono text-[10px] tracking-widest"
      >
        {current.lang}
      </motion.span>
      <p className="flex flex-wrap justify-center gap-x-1.5 text-center text-2xl leading-tight font-extrabold tracking-tight uppercase">
        {current.words.slice(0, shown).map((word, index) => (
          <motion.span
            key={`${line}-${index}`}
            initial={{ opacity: 0, y: 14, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
            style={{
              color: index === shown - 1 ? SHOWCASE_COLORS.activeWord : SHOWCASE_COLORS.word,
              textShadow: SHOWCASE_COLORS.shadow,
            }}
          >
            {word}
          </motion.span>
        ))}
      </p>
    </div>
  );
}

function Badge({
  icon,
  label,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  className: string;
}) {
  return (
    <div
      className={`glass float-slow text-text absolute flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap ${className}`}
    >
      <span className="bg-brand text-on-brand flex size-7 items-center justify-center rounded-xl">
        {icon}
      </span>
      {label}
    </div>
  );
}

export function LoginShowcase() {
  const t = useTranslations("auth.showcase");
  const wide = useWideScreen();
  if (!wide) return null;

  return (
    <section
      aria-label={t("label")}
      className="relative flex h-full min-h-[38rem] items-center justify-center"
    >
      {/* the phone: a thick glass rim around the video */}
      <div className="glass relative aspect-[9/16] h-[min(36rem,76vh)] rounded-[2.4rem] p-2.5">
        <div className="bg-surface-2 relative h-full w-full overflow-hidden rounded-[1.9rem]">
          <video
            className="h-full w-full object-cover"
            src={withBasePath("/showcase/login-demo.mp4")}
            poster={withBasePath("/showcase/login-demo.jpg")}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
          {/* a soft shade under the captions so they read on any picture */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2"
            style={{ backgroundImage: SHOWCASE_COLORS.shade }}
          />
          <DemoCaptions />
        </div>
      </div>

      <Badge
        icon={<ScanFace className="size-4" aria-hidden="true" />}
        label={t("follow")}
        className="top-[14%] left-[2%] [animation-delay:-1s]"
      />
      <Badge
        icon={<Languages className="size-4" aria-hidden="true" />}
        label={t("languages")}
        className="top-[30%] right-[0%] [animation-delay:-3s]"
      />
      <Badge
        icon={<Captions className="size-4" aria-hidden="true" />}
        label={t("captions")}
        className="top-[48%] left-[-2%] [animation-delay:-2s]"
      />
      <Badge
        icon={<Sparkles className="size-4" aria-hidden="true" />}
        label={t("edit")}
        className="right-[4%] bottom-[12%] [animation-delay:-4s]"
      />
    </section>
  );
}
