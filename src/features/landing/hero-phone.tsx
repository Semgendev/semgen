"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Captions, Languages, Scissors, Sparkles } from "lucide-react";

import { withBasePath } from "@/lib/base-path";

import { AutoplayVideo } from "./autoplay-video";
import {
  GLASS_BORDER_DARK,
  GLASS_SHADOW,
  GLOW_AMBER,
  GLOW_HERO,
  PHONE_FRAME,
  PHONE_SHADOW,
} from "./landing-colors";

type Props = {
  videoLabel: string;
  chips: { transcription: string; styles: string; edit: string; broll: string };
};

const CHIP_POSITIONS = [
  "start-[-6%] top-[14%] sm:start-[-22%]",
  "end-[-6%] top-[30%] sm:end-[-24%]",
  "start-[-4%] bottom-[24%] sm:start-[-26%]",
  "end-[-4%] bottom-[9%] sm:end-[-18%]",
];

// The hero: a phone playing a video edited by SemGen, lit from behind, with glass tags that drift
// slowly around it (each on its own rhythm so the scene never looks mechanical).
export function HeroPhone({ videoLabel, chips }: Props) {
  const reduce = useReducedMotion();
  const items = [
    { icon: Captions, text: chips.styles },
    { icon: Languages, text: chips.transcription },
    { icon: Scissors, text: chips.edit },
    { icon: Sparkles, text: chips.broll },
  ];

  return (
    <div className="relative mx-auto w-[15.5rem] sm:w-[17.5rem] lg:w-[19rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[45%] -z-10 opacity-90 blur-2xl"
        style={{ background: GLOW_HERO }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -end-[40%] -bottom-[20%] -z-10 size-[80%] blur-3xl"
        style={{ background: GLOW_AMBER }}
      />
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        className="relative aspect-[9/19] rounded-[2.6rem] p-2.5"
        style={{ background: PHONE_FRAME, boxShadow: PHONE_SHADOW }}
      >
        <div className="relative size-full overflow-hidden rounded-[2.1rem]">
          <AutoplayVideo
            eager
            src={withBasePath("/landing/after.mp4")}
            poster={withBasePath("/landing/after-poster.jpg")}
            label={videoLabel}
            className="size-full object-cover"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute top-4 left-1/2 h-5 w-20 -translate-x-1/2 rounded-full"
          style={{ background: PHONE_FRAME }}
        />
      </motion.div>

      {items.map(({ icon: Icon, text }, i) => (
        <motion.div
          key={text}
          aria-hidden="true"
          className={`border-border bg-bg/70 text-text absolute flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold whitespace-nowrap backdrop-blur-xl sm:text-sm ${CHIP_POSITIONS[i]}`}
          style={{ boxShadow: GLASS_SHADOW, borderColor: i % 2 ? GLASS_BORDER_DARK : undefined }}
          initial={reduce ? false : { opacity: 0, scale: 0.85, y: 12 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: [0, -7, 0] }}
          transition={{
            opacity: { delay: 0.6 + i * 0.12, duration: 0.5 },
            scale: { delay: 0.6 + i * 0.12, type: "spring", stiffness: 260, damping: 20 },
            y: { delay: 1.2 + i * 0.3, duration: 4 + i * 0.6, repeat: Infinity, ease: "easeInOut" },
          }}
        >
          <span className="bg-brand text-on-brand flex size-6 items-center justify-center rounded-lg">
            <Icon className="size-3.5" />
          </span>
          {text}
        </motion.div>
      ))}
    </div>
  );
}
