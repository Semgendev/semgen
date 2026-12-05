import { additionalFiles, ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: "proj_cufdcyzzcdrndjgsbnxy",
  dirs: ["./src/trigger"],
  maxDuration: 60 * 30,
  build: {
    // Installs ffmpeg/ffprobe in the deployed worker and sets FFPROBE_PATH.
    // The face detector model (track-faces) ships next to the code, read from models/.
    extensions: [ffmpeg(), additionalFiles({ files: ["./models/*.onnx"] })],
    // native binaries: installed in the worker image, not bundled
    external: ["onnxruntime-node"],
  },
});
