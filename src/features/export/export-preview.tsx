"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import type { FaceTrack } from "../reframe/track";
import type { ExportCaptions, ExportFit, ExportFormat } from "./options";

// The format picked in the export panel, shown live on the project video while the panel is open
// (null: the video keeps its own shape). The panel and the video are in different parts of the page
// (header and editor), so the choice goes through this context.
// "follow" with no path yet (being analysed, nobody found) shows the frame cut around the centre.
export type ExportPreview = {
  format: ExportFormat;
  fit: ExportFit;
  captions: ExportCaptions;
  track?: FaceTrack | null;
};

type PreviewContext = {
  preview: ExportPreview | null;
  setPreview: (preview: ExportPreview | null) => void;
};

const Context = createContext<PreviewContext | null>(null);

export function ExportPreviewProvider({ children }: { children: ReactNode }) {
  const [preview, setPreview] = useState<ExportPreview | null>(null);
  const value = useMemo(() => ({ preview, setPreview }), [preview]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// null outside the provider (labs, other players): nothing is previewed there.
export function useExportPreview(): ExportPreview | null {
  return useContext(Context)?.preview ?? null;
}

export function useSetExportPreview(): ((preview: ExportPreview | null) => void) | undefined {
  return useContext(Context)?.setPreview;
}
