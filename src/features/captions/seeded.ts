// Deterministic "random" number in [0, 1) from a seed and an index (same input → same output, so
// the preview and the export always match). Kept apart from motion.ts so server code can use it
// without loading Remotion.
export function seeded(seed: number, index: number): number {
  let x = (seed * 374761393 + index * 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
