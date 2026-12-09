import { additionalFiles, ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk";

type BuildExtension = ReturnType<typeof ffmpeg>;

// yt-dlp (Unlicense) for YouTube links in make-clips, installed from pip: only its own code, not the
// all-in-one executables (they bundle GPL code). yt-dlp-ejs (Unlicense) solves YouTube's player
// challenges with Node. Unpinned on purpose: YouTube changes often, each deploy takes the latest.
function ytdlp(): BuildExtension {
  return {
    name: "yt-dlp",
    onBuildComplete(context) {
      if (context.target === "dev") return;
      context.addLayer({
        id: "yt-dlp",
        image: {
          instructions: [
            "RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates" +
              " && pip3 install --no-cache-dir --break-system-packages -U yt-dlp yt-dlp-ejs" +
              " && apt-get clean && rm -rf /var/lib/apt/lists/*",
          ],
        },
        deploy: { env: { YTDLP_PATH: "/usr/local/bin/yt-dlp" }, override: true },
      });
    },
  };
}

export default defineConfig({
  project: "proj_cufdcyzzcdrndjgsbnxy",
  dirs: ["./src/trigger"],
  maxDuration: 60 * 30,
  build: {
    // Installs ffmpeg/ffprobe in the deployed worker and sets FFPROBE_PATH.
    // The face detector model (track-faces) ships next to the code, read from models/.
    extensions: [ffmpeg(), ytdlp(), additionalFiles({ files: ["./models/*.onnx"] })],
    // native binaries: installed in the worker image, not bundled
    external: ["onnxruntime-node"],
  },
});
