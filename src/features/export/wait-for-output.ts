// Remotion reports a render as done a few seconds before its file can be read from S3. Saying
// "ready" in that gap made the first "Download" click fail, so the render job waits for the file.

export const OUTPUT_CHECK_TRIES = 15;
export const OUTPUT_CHECK_DELAY_MS = 2000;

// `exists` answers whether the file can be read (an error counts as "not yet").
export async function waitForOutput(
  exists: () => Promise<boolean>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  tries = OUTPUT_CHECK_TRIES,
  delayMs = OUTPUT_CHECK_DELAY_MS,
): Promise<boolean> {
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    const found = await exists().catch(() => false);
    if (found) return true;
    if (attempt < tries) await sleep(delayMs);
  }
  return false;
}
