// Colours drawn ON the demo video of the login page: video content, like the caption presets, so
// they do not follow the app palette (white captions with a dark shade read on any picture, in light
// and dark mode alike). Allowed by tests/unit/no-raw-colors.test.ts.
export const SHOWCASE_COLORS = {
  word: "#FFFFFF",
  activeWord: "#FFC857",
  shadow: "0 2px 14px rgba(0, 0, 0, 0.75), 0 1px 2px rgba(0, 0, 0, 0.9)",
  shade: "linear-gradient(to top, rgba(0, 0, 0, 0.62), rgba(0, 0, 0, 0))",
} as const;
