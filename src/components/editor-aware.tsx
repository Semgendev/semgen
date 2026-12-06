"use client";

import { X } from "lucide-react";
import { Suspense, type ReactNode } from "react";

import { Link, usePathname } from "@/i18n/routing";

// The header is shared by the list of projects and the editor of one project. In the editor it
// keeps only what the work needs (close, undo / redo, more options, export): the video gets the room.
const EDITOR_PATH = /^\/projects\/[0-9a-f-]{36}(\/|$)/i;

export function useInEditor(): boolean {
  return EDITOR_PATH.test(usePathname());
}

function OutsideEditorInner({ children }: { children: ReactNode }) {
  return useInEditor() ? null : children;
}

// The page's address is only known at request time: these parts stream in (Next.js prerendering
// refuses usePathname outside a Suspense boundary).
export function OutsideEditor({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <OutsideEditorInner>{children}</OutsideEditorInner>
    </Suspense>
  );
}

// The cross in the top-left corner: straight back to the list of the user's projects.
export function CloseEditor({ label }: { label: string }) {
  return (
    <Suspense fallback={null}>
      <CloseEditorInner label={label} />
    </Suspense>
  );
}

function CloseEditorInner({ label }: { label: string }) {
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
