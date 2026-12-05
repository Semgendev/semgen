"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/routing";

import { requestPreview } from "./actions";
import type { PreviewStatus } from "./service";

const REFRESH_MS = 4000;

// Shown in place of the video while its browser-safe preview is being prepared.
// A "pending" project (old upload, or the queue was down) is started once on mount;
// the page then refreshes itself until the preview is ready.
export function PreviewStatusPanel({
  projectId,
  status,
}: {
  projectId: string;
  status: Exclude<PreviewStatus, "ready">;
}) {
  const t = useTranslations("projects");
  const router = useRouter();
  const [retrying, startTransition] = useTransition();
  const [requestFailed, setRequestFailed] = useState(false);
  // After a retry the server still says "failed" until the worker picks the job up: keep polling
  // and show the spinner until it is seen working (then a new "failed" is real).
  const [waiting, setWaiting] = useState(false);
  const sawProcessing = useRef(false);
  const started = useRef(false);

  function start() {
    setRequestFailed(false);
    startTransition(async () => {
      const result = await requestPreview(projectId);
      if (result.ok) {
        sawProcessing.current = false;
        setWaiting(true);
        router.refresh();
      } else setRequestFailed(true);
    });
  }

  useEffect(() => {
    if (status === "pending" && !started.current) {
      started.current = true;
      start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start only once per mount
  }, [status]);

  useEffect(() => {
    if (status === "processing") sawProcessing.current = true;
    else if (status === "failed" && sawProcessing.current) setWaiting(false);
  }, [status]);

  useEffect(() => {
    if ((status === "failed" && !waiting) || requestFailed) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [status, waiting, requestFailed, router]);

  const failed = (status === "failed" && !waiting) || requestFailed;

  return (
    <div
      role="status"
      className="bg-muted text-muted-foreground flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-xl p-6 text-center"
    >
      {failed ? (
        <>
          <p>{t("previewFailed")}</p>
          <Button onClick={start} disabled={retrying} variant="outline">
            {t("previewRetry")}
          </Button>
        </>
      ) : (
        <>
          <Loader2 className="size-8 animate-spin" aria-hidden="true" />
          <p>{t("previewPreparing")}</p>
        </>
      )}
    </div>
  );
}
