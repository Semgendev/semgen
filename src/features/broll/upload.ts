import { createSupabaseBrowserClient } from "@/lib/supabase/client";

import {
  brollContentType,
  brollKey,
  brollKindOf,
  brollThumbKey,
  MAX_BROLL_BYTES,
  MAX_BROLL_VIDEO_MS,
  type BrollExtension,
  type BrollMedia,
} from "./plan";

// Browser side of the b-roll: checks a file, reads its size (and length), makes its small preview,
// and uploads both into the user's own folder of the private bucket. The server then checks the
// file's real type before using it (actions.ts addBrollMedia).

export type BrollFileError = "unsupported_type" | "too_large" | "too_long" | "unreadable";

const THUMB_SIZE = 512;

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join("");
}

function canvasJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, THUMB_SIZE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("thumb"))),
      "image/jpeg",
      0.82,
    ),
  );
}

async function readImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const thumb = await canvasJpeg(bitmap, bitmap.width, bitmap.height);
  const result = { width: bitmap.width, height: bitmap.height, thumb };
  bitmap.close();
  return result;
}

function readVideo(
  file: File,
): Promise<{ width: number; height: number; durationMs: number; thumb: Blob }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => {
      done();
      reject(new Error("unreadable"));
    };
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, (video.duration || 0) / 2);
    };
    video.onseeked = () => {
      canvasJpeg(video, video.videoWidth, video.videoHeight)
        .then((thumb) => {
          done();
          resolve({
            width: video.videoWidth,
            height: video.videoHeight,
            durationMs: Math.round((video.duration || 0) * 1000),
            thumb,
          });
        })
        .catch((error: unknown) => {
          done();
          reject(error instanceof Error ? error : new Error("thumb"));
        });
    };
    video.src = url;
  });
}

export type PreparedBroll = { media: BrollMedia; file: File; thumb: Blob };

export async function prepareBrollFile(
  file: File,
): Promise<{ ok: true; prepared: PreparedBroll } | { ok: false; error: BrollFileError }> {
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const kind = brollKindOf(ext);
  if (!kind) return { ok: false, error: "unsupported_type" };
  if (file.size <= 0 || file.size > MAX_BROLL_BYTES) return { ok: false, error: "too_large" };
  try {
    const name = file.name.slice(0, 120);
    if (kind === "image") {
      const { width, height, thumb } = await readImage(file);
      return {
        ok: true,
        prepared: {
          media: { id: newId(), kind, ext: ext as BrollExtension, width, height, name },
          file,
          thumb,
        },
      };
    }
    const { width, height, durationMs, thumb } = await readVideo(file);
    if (durationMs > MAX_BROLL_VIDEO_MS) return { ok: false, error: "too_long" };
    return {
      ok: true,
      prepared: {
        media: { id: newId(), kind, ext: ext as BrollExtension, width, height, durationMs, name },
        file,
        thumb,
      },
    };
  } catch {
    return { ok: false, error: "unreadable" };
  }
}

// Sends the file and its preview into <user>/<project>/broll/.
export async function uploadBrollFile(projectId: string, prepared: PreparedBroll): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("not_authenticated");
  const bucket = supabase.storage.from("videos");
  const { error } = await bucket.upload(
    brollKey(userId, projectId, prepared.media),
    prepared.file,
    {
      contentType: brollContentType(prepared.media.ext),
      upsert: false,
    },
  );
  if (error) throw error;
  const { error: thumbError } = await bucket.upload(
    brollThumbKey(userId, projectId, prepared.media.id),
    prepared.thumb,
    { contentType: "image/jpeg", upsert: false },
  );
  if (thumbError) throw thumbError;
}
