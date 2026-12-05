// Captions never sit on the face (docs/features/cardboard-analyse.md, "placement selon le visage").
// When the video is cut around the person (auto-reframe), we know where their face is in the frame:
// a caption that would cover it moves just below it, or above it when there is no room below.
// Pure and decided once per caption (at its start), so the text never jumps while it is on screen,
// and the preview and the export place it the same way.

// Zone of the frame taken by a face around its centre (fraction of the frame height), plus half
// the height of a usual caption block.
const CLEAR_ABOVE = 0.22;
const CLEAR_BELOW = 0.24;
// where the caption goes, from the centre of the face
const BELOW_GAP = 0.28;
const ABOVE_GAP = 0.26;
// the caption must stay inside the safe area of the frame (phone buttons, titles)
const LOWEST = 0.86;
const HIGHEST = 0.12;

// captionYPct: centre of the caption block, in % of the frame height. faceY: centre of the face, in
// fractions of the frame height (null = no face known). Returns the centre to use, in %.
export function faceSafeY(captionYPct: number, faceY: number | null): number {
  if (faceY === null || !Number.isFinite(faceY)) return captionYPct;
  const caption = captionYPct / 100;
  const covers = caption > faceY - CLEAR_ABOVE && caption < faceY + CLEAR_BELOW;
  if (!covers) return captionYPct;
  const below = faceY + BELOW_GAP;
  if (below <= LOWEST) return round(below * 100);
  const above = faceY - ABOVE_GAP;
  if (above >= HIGHEST) return round(above * 100);
  return captionYPct;
}

const round = (value: number) => Math.round(value * 100) / 100;
