"use client";

import { Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { validateVideoFile } from "@/features/projects/limits";
import { uploadVideo } from "@/features/projects/upload-video";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

import { registerUpload } from "../actions";
import { ErrorText, SecondaryButton } from "./common";

// Sends a video straight to the private storage (resumable), then records it on the project.
export function UploadButton({
  projectId,
  role,
  label,
  disabled,
  onDone,
}: {
  projectId: string;
  role: "reference" | "asset";
  label: string;
  disabled?: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("forge");
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(files: FileList | null) {
    const list = Array.from(files ?? []);
    setError(null);
    for (const file of list) {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setError(check.error === "too_large" ? "file_too_large" : "file_type");
        continue;
      }
      const name = `${role === "reference" ? "ref" : "asset"}-${crypto.randomUUID()}.${check.extension}`;
      setProgress(0);
      try {
        const handle = await uploadVideo({
          file,
          projectId,
          extension: check.extension,
          contentType: check.contentType,
          fileName: name,
          onProgress: setProgress,
        });
        await handle.promise;
        const { data } = await createSupabaseBrowserClient().auth.getSession();
        const userId = data.session?.user.id ?? "";
        const result = await registerUpload(projectId, `${userId}/${projectId}/${name}`, file.name, role);
        if (!result.ok) setError(result.code);
      } catch {
        setError("upload_failed");
      }
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    onDone();
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-matroska"
        multiple={role === "asset"}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => void send(event.target.files)}
      />
      <SecondaryButton onClick={() => input.current?.click()} disabled={disabled || progress !== null}>
        {progress !== null ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
        {progress !== null ? t("uploading", { percent: progress }) : label}
      </SecondaryButton>
      <ErrorText code={error} />
    </div>
  );
}
