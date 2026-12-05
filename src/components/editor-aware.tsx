"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

import { Link, usePathname } from "@/i18n/routing";

// The header is shared by the list of projects and the editor of one project. In the editor it
// keeps only what the work needs (close, undo / redo, more options, export): the video gets the room.
const EDITOR_PATH = /^\/projects\/[0-9a-f-]{36}(\/|$)/i;

export function useInEditor(): boolean {
  return EDITOR_PATH.test(usePathname());
}

export function OutsideEditor({ children }: { children: ReactNode }) {
  return useInEditor() ? null : children;
}

// The cross in the top-left corner: straight back to the list of the user's projects.
export function CloseEditor({ label }: { label: string }) {
  if (!useInEditor()) return null;
  return (
    <Link
      href="/projects"
      aria-label={label}
      title={label}
      className="text-text hover:bg-surface-2 focus-visible:ring-focus inline-flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 lg:size-9"
    >
      <X className="size-5" aria-hidden="true" />
    </Link>
  );
}
