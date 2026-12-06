import type { CSSProperties } from "react";
import { Easing, interpolate } from "remotion";

import { composeRows, type RowRole } from "../compose";
import { fitScale, MAX_BLOCK_HEIGHT_PCT, measureText, safeCenterY } from "../fit";
import { fontFamily } from "../fonts";
import { exitMs } from "../motion";
import { wordLookOf, type StyleMoves } from "../moves";
import { applyWordLook } from "../word-look";
import { TEXT_LEAD_MS, type CaptionPage } from "../paginate";
import { MIX_BAND, MIX_BLACK } from "../presets";
import type { CaptionFill, CaptionStyle, TextLook } from "../style";

// The composed style, row by row, animated as in Ashanti's reference video (studied frame by frame):
// - bold row: comes in slightly small and very blurred, and settles sharp in ~0.2 s;
// - serif row: written letter by letter, each letter fading in;
// - band: a thin dark line shows up, thickens into a small square, then runs to the right and
//   uncovers the white word;
// - the whole block keeps growing slowly while it is on screen, and leaves in a quick blur.
// Each row starts when its first word is said, so the card builds up with the voice.

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = Easing.out(Easing.cubic);

// bold row: from this scale and blur (em of the row) to sharp, in this time
const BOLD_IN_MS = 220;
const BOLD_FROM_SCALE = 0.86;
const BOLD_FROM_BLUR_EM = 0.22;
// serif row: time between two letters (adapted to the speech, within these bounds) and fade of one
const SERIF_MIN_LETTER_MS = 22;
const SERIF_MAX_LETTER_MS = 70;
const SERIF_LETTER_FADE_MS = 110;
// band: the line appears, thickens into a square, then opens to the full word
const BAND_LINE_MS = 70;
const BAND_SQUARE_MS = 300;
const BAND_OPEN_MS = 340;
const BAND_LINE_EM = 0.07;
const BAND_SQUARE_EM = 0.5;
// the band starts this early, so it is open when the word is heard
const BAND_LEAD_MS = 380;
// slow push-in of the whole card (per second on screen, and at most)
const PUSH_PER_S = 0.022;
const PUSH_MAX = 0.08;
// space between rows, in em of the lower row: the serif sits right on top of the bold row
const TIGHT_GAP_EM = -0.2;
const BAND_GAP_EM = 0.3;
const PLAIN_GAP_EM = 0.04;
const ROW_HEIGHT = 1.08;
const WORD_GAP_EM = 0.24;

type RowLook = TextLook;

function lookOf(style: CaptionStyle, role: RowRole): RowLook {
  const over = style.rows?.[role] ?? {};
  const base = role === "serif" ? style.base : style.emphasis;
  return { ...base, ...over };
}

function fillColor(fill: CaptionFill): string {
  return fill.type === "solid" ? fill.color : fill.from;
}

// A title card has no trailing comma or full stop ("brigaram", not "brigaram,"); ? and ! stay.
export function cardText(text: string): string {
  return text.replace(/\s*[,.;:…]+$/u, "") || text;
}

function fontOf(look: RowLook, px: number): string {
  return `${look.italic ? "italic " : ""}${look.weight} ${px}px ${fontFamily(look)}`;
}

export type ComposedRow = {
  // the caption the row's words belong to
  page: CaptionPage;
  role: RowRole;
  words: number[];
  look: RowLook;
  fontPx: number;
  // space above this row, px
  gapPx: number;
  appearAt: number;
  // last word said (the serif row is fully written by then)
  doneAt: number;
};

export type ComposedLayout = {
  rows: ComposedRow[];
  scale: number;
  centerY: number;
  // when the whole card is on screen: it grows from its start and leaves at its end
  start: number;
  end: number;
};

function gapEm(above: RowRole | undefined, role: RowRole): number {
  if (!above) return 0;
  if (above === "band" || role === "band") return BAND_GAP_EM;
  if (above === "serif" && role === "bold") return TIGHT_GAP_EM;
  return PLAIN_GAP_EM;
}

// Rows, sizes and timing of one card: the captions it is built from, in order (pure measuring: the
// same in the preview and the export). The whole card is laid out from its start, the rows of the
// captions not said yet keeping their place: nothing jumps when they come in.
export function composedLayout(
  cardPages: CaptionPage[],
  style: CaptionStyle,
  width: number,
  height: number,
  // words given their own font are measured with it
  moves?: StyleMoves,
): ComposedLayout {
  let ordered: Omit<ComposedRow, "fontPx" | "gapPx" | "look" | "appearAt" | "doneAt">[] = [];
  for (const page of cardPages) {
    const own = composeRows(page.words, page.compose).map((row) => ({ ...row, page }));
    ordered = page.card?.above ? [...own, ...ordered] : [...ordered, ...own];
  }
  let blockWidth = 0;
  let blockHeight = 0;
  const rows = ordered.map((row, index): ComposedRow => {
    const { page } = row;
    const look = lookOf(style, row.role);
    const fontPx = (look.sizePct / 100) * height;
    const text = row.words
      .map((wordIndex) => cardText(page.words[wordIndex]?.text ?? ""))
      .join(" ");
    const pad = row.role === "band" ? (look.box?.paddingXEm ?? 0.2) * 2 * fontPx : 0;
    const ownFont = row.words.some((wordIndex) => {
      const start = page.words[wordIndex]?.start;
      return start !== undefined && Boolean(wordLookOf(moves, start)?.font);
    });
    // a word in another font: the row is measured word by word
    const rowWidth = ownFont
      ? row.words.reduce((sum, wordIndex, position) => {
          const word = page.words[wordIndex];
          if (!word) return sum;
          const own = applyWordLook(look, wordLookOf(moves, word.start));
          return (
            sum +
            (position > 0 ? WORD_GAP_EM * fontPx : 0) +
            measureText(cardText(word.text), fontOf(own, fontPx), own.letterSpacingEm * fontPx)
          );
        }, 0)
      : measureText(text, fontOf(look, fontPx), look.letterSpacingEm * fontPx);
    blockWidth = Math.max(blockWidth, rowWidth + pad);
    const gapPx = gapEm(ordered[index - 1]?.role, row.role) * fontPx;
    blockHeight += fontPx * ROW_HEIGHT + gapPx;
    const first = page.words[row.words[0] ?? 0];
    const last = page.words[row.words[row.words.length - 1] ?? 0];
    const lead = row.role === "band" ? BAND_LEAD_MS : TEXT_LEAD_MS;
    const appearAt = Math.max(page.start, (first?.start ?? page.start) - lead);
    return {
      ...row,
      look,
      fontPx,
      gapPx,
      appearAt,
      doneAt: Math.max(appearAt + 1, last?.end ?? appearAt + 1),
    };
  });
  const scale = fitScale(
    { width: blockWidth, height: blockHeight },
    {
      // room for the push-in, so the card never grows out of the frame
      width: ((style.maxWidthPct / 100) * width) / (1 + PUSH_MAX),
      height: (MAX_BLOCK_HEIGHT_PCT / 100) * height,
    },
  );
  const firstPage = cardPages[0];
  const lastPage = cardPages[cardPages.length - 1];
  return {
    rows,
    scale,
    centerY: safeCenterY((style.position.y / 100) * height, blockHeight * scale, height),
    start: firstPage?.start ?? 0,
    end: lastPage?.end ?? 0,
  };
}

function textLookCss(look: RowLook, fontPx: number): CSSProperties {
  return {
    fontFamily: fontFamily(look),
    fontWeight: look.weight,
    fontStyle: look.italic ? "italic" : "normal",
    fontSize: fontPx,
    letterSpacing: `${look.letterSpacingEm}em`,
    color: fillColor(look.fill),
    textShadow: look.shadow
      ? `0 ${look.shadow.offsetYEm}em ${look.shadow.blurEm}em ${look.shadow.color}`
      : undefined,
    whiteSpace: "pre",
    lineHeight: 1,
  };
}

type RowProps = {
  page: CaptionPage;
  row: ComposedRow;
  fontPx: number;
  timeMs: number;
  moves: StyleMoves | undefined;
  // the words can be double-tapped to change their colour (preview editor only)
  pickWords: boolean;
};

function wordAttrs(pickWords: boolean, start: number) {
  return pickWords ? { "data-caption-word": String(start) } : {};
}

function BoldRow({ page, row, fontPx, timeMs, moves, pickWords }: RowProps) {
  const t = interpolate(timeMs, [row.appearAt, row.appearAt + BOLD_IN_MS], [0, 1], {
    ...clamp,
    easing: easeOut,
  });
  return (
    <div
      style={{
        display: "flex",
        columnGap: fontPx * WORD_GAP_EM,
        opacity: interpolate(t, [0, 0.35], [0, 1], clamp),
        transform: `scale(${BOLD_FROM_SCALE + (1 - BOLD_FROM_SCALE) * t})`,
        filter: t < 1 ? `blur(${(1 - t) * BOLD_FROM_BLUR_EM * fontPx}px)` : undefined,
      }}
    >
      {row.words.map((wordIndex) => {
        const word = page.words[wordIndex];
        if (!word) return null;
        return (
          <span
            key={wordIndex}
            {...wordAttrs(pickWords, word.start)}
            style={textLookCss(applyWordLook(row.look, wordLookOf(moves, word.start)), fontPx)}
          >
            {cardText(word.text)}
          </span>
        );
      })}
    </div>
  );
}

function SerifRow({ page, row, fontPx, timeMs, moves, pickWords }: RowProps) {
  const letters = row.words.reduce(
    (sum, wordIndex) => sum + Array.from(cardText(page.words[wordIndex]?.text ?? "")).length,
    0,
  );
  // written at the pace of the voice, finished when its last word is said
  const step = Math.min(
    SERIF_MAX_LETTER_MS,
    Math.max(SERIF_MIN_LETTER_MS, (row.doneAt - row.appearAt) / Math.max(1, letters)),
  );
  let count = 0;
  return (
    <div style={{ display: "flex", columnGap: fontPx * WORD_GAP_EM }}>
      {row.words.map((wordIndex) => {
        const word = page.words[wordIndex];
        if (!word) return null;
        const css = textLookCss(applyWordLook(row.look, wordLookOf(moves, word.start)), fontPx);
        return (
          <span key={wordIndex} {...wordAttrs(pickWords, word.start)} style={css}>
            {Array.from(cardText(word.text)).map((letter, index) => {
              const at = row.appearAt + count * step;
              count += 1;
              return (
                <span
                  key={index}
                  style={{
                    opacity: interpolate(timeMs, [at, at + SERIF_LETTER_FADE_MS], [0, 1], clamp),
                  }}
                >
                  {letter}
                </span>
              );
            })}
          </span>
        );
      })}
    </div>
  );
}

function BandRow({ page, row, fontPx, timeMs, moves, pickWords }: RowProps) {
  const look = row.look;
  // the band takes the colour the user gave to one of its words
  const ownBand = row.words
    .map((wordIndex) => {
      const start = page.words[wordIndex]?.start;
      return start === undefined ? undefined : wordLookOf(moves, start)?.band;
    })
    .find(Boolean);
  const box = look.box && ownBand ? { ...look.box, color: ownBand } : look.box;
  const padX = (box?.paddingXEm ?? 0.2) * fontPx;
  const padY = (box?.paddingYEm ?? 0.04) * fontPx;
  const since = timeMs - row.appearAt;
  const lineIn = interpolate(since, [0, BAND_LINE_MS], [0, 1], clamp);
  const square = interpolate(since, [BAND_LINE_MS, BAND_LINE_MS + BAND_SQUARE_MS], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  const openAt = BAND_LINE_MS + BAND_SQUARE_MS;
  const open = interpolate(since, [openAt, openAt + BAND_OPEN_MS], [0, 1], {
    ...clamp,
    easing: easeOut,
  });
  const lineW = BAND_LINE_EM * fontPx;
  const squareW = BAND_SQUARE_EM * fontPx * 1.2;
  // the band's width: px while it is a line then a square, then a share of the word's own width
  const bandW =
    open > 0
      ? `calc(${squareW}px + (100% - ${squareW}px) * ${open})`
      : `${lineW + (squareW - lineW) * square}px`;
  // the letters show as the band runs over them, softly at its edge
  const edge = `calc(${bandW} - ${padX * 0.6}px)`;
  const mask = `linear-gradient(90deg, ${MIX_BLACK} calc(${edge} - ${fontPx * 0.35}px), transparent ${edge})`;
  return (
    <div
      style={{
        position: "relative",
        height: fontPx * ROW_HEIGHT + padY * 2,
        opacity: lineIn,
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: bandW,
          backgroundColor: box?.color ?? MIX_BAND,
          borderRadius: (box?.radiusEm ?? 0) * fontPx,
        }}
      />
      <div
        style={{
          position: "relative",
          height: "100%",
          display: "flex",
          alignItems: "center",
          paddingLeft: padX,
          paddingRight: padX,
          columnGap: fontPx * WORD_GAP_EM,
          WebkitMaskImage: mask,
          maskImage: mask,
        }}
      >
        {row.words.map((wordIndex) => {
          const one = page.words[wordIndex];
          if (!one) return null;
          return (
            <span
              key={wordIndex}
              {...wordAttrs(pickWords, one.start)}
              style={textLookCss(applyWordLook(look, wordLookOf(moves, one.start)), fontPx)}
            >
              {cardText(one.text)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// The rows of one composed caption (inside the block of captioned-video.tsx, which places it and
// lets it be moved), with the push-in and the blurred exit of the whole card.
export function ComposedRows({
  style,
  layout,
  timeMs,
  moves,
  pickWords,
}: {
  style: CaptionStyle;
  layout: ComposedLayout;
  timeMs: number;
  moves: StyleMoves | undefined;
  pickWords: boolean;
}) {
  const shown = Math.max(0, Math.min(timeMs, layout.end) - layout.start) / 1000;
  const push = Math.min(PUSH_MAX, shown * PUSH_PER_S);
  const outMs = Math.max(1, exitMs(style));
  const out = interpolate(timeMs, [layout.end, layout.end + outMs], [0, 1], clamp);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transform: `scale(${1 + push + out * 0.04})`,
        opacity: 1 - out,
        filter:
          out > 0
            ? `blur(${out * 0.3 * (layout.rows[0]?.fontPx ?? 40) * layout.scale}px)`
            : undefined,
      }}
    >
      {layout.rows.map((row, index) => {
        const fontPx = row.fontPx * layout.scale;
        const props = { page: row.page, row, fontPx, timeMs, moves, pickWords };
        return (
          <div
            key={index}
            style={{
              marginTop: row.gapPx * layout.scale,
              height: row.role === "band" ? undefined : fontPx * ROW_HEIGHT,
              display: "flex",
              alignItems: "center",
              // a row waiting for its words takes its place already: the card never jumps
              visibility: timeMs < row.appearAt ? "hidden" : undefined,
            }}
          >
            {row.role === "band" ? (
              <BandRow {...props} />
            ) : row.role === "serif" ? (
              <SerifRow {...props} />
            ) : (
              <BoldRow {...props} />
            )}
          </div>
        );
      })}
    </div>
  );
}
