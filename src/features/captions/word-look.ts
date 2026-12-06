import { fontChoiceOf } from "./font-choices";
import type { WordLook } from "./moves";
import type { TextLook } from "./style";

// A word's look with what the user changed on it (double tap): its colour, its font (at the weight
// and slant that suit that font), the colour of its band. Same in the preview and the export.
export function applyWordLook(look: TextLook, own: WordLook | undefined): TextLook {
  if (!own) return look;
  let next = look;
  if (own.color) next = { ...next, fill: { type: "solid", color: own.color } };
  if (own.font && own.font !== look.font) {
    const choice = fontChoiceOf(own.font);
    next = {
      ...next,
      font: own.font,
      weight: choice?.weight ?? look.weight,
      italic: choice?.italic ?? false,
      // letter spacing tuned for the style's font would squeeze or spread another one
      letterSpacingEm: Math.max(-0.02, Math.min(0.02, look.letterSpacingEm)),
    };
  }
  if (own.band && next.box) next = { ...next, box: { ...next.box, color: own.band } };
  return next;
}
