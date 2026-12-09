import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PlayerLab } from "./player-lab";

// Internal lab for the preview player with many cuts (not translated on purpose, like /dev/export).
// Hidden in production unless SEMGEN_DEV_PAGES=1. ?src=<video url> (default public/_dev/test.mp4,
// not in git) &cuts=0 to compare without the auto-edit.
export default function DevPlayerPage() {
  if (process.env.NODE_ENV === "production" && process.env.SEMGEN_DEV_PAGES !== "1") notFound();
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Player lab — /dev/player</h1>
      <Suspense fallback={null}>
        <PlayerLab />
      </Suspense>
    </main>
  );
}
