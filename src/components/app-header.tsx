import { getTranslations } from "next-intl/server";

import { CloseEditor, OutsideEditor } from "@/components/editor-aware";
import { ThemeToggle } from "@/components/theme-toggle";
import { EditorToolbarSlot } from "@/features/projects/editor-toolbar";
import { UserNav } from "@/components/user-nav";
import { Link } from "@/i18n/routing";

export async function AppHeader() {
  const t = await getTranslations("projects");

  return (
    <header className="border-border bg-bg/90 sticky top-0 z-30 border-b backdrop-blur">
      {/* Full width: the buttons sit near the right edge of the screen, right where the export panel
          opens. In the editor one thin line: close + undo / redo on the left, "more" + export on
          the right (theme, share, credits and profile live in the "more" menu). */}
      <div className="flex w-full items-center gap-x-1 px-2 py-1 sm:gap-x-2 sm:px-4 lg:min-h-15 lg:gap-x-4 lg:px-6 lg:py-2">
        <CloseEditor label={t("closeEditor")} />
        <OutsideEditor>
          <Link
            href="/"
            className="font-heading inline-flex min-h-11 items-center px-2 text-lg font-bold tracking-tight"
          >
            SemGen
          </Link>
          <nav className="flex flex-1 items-center gap-1">
            <Link
              href="/projects"
              className="text-text-2 hover:text-text hover:bg-surface-2 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors"
            >
              {t("myProjects")}
            </Link>
          </nav>
        </OutsideEditor>
        {/* undo / redo + save status (filled by the transcript of an open project) */}
        <EditorToolbarSlot
          name="history"
          className="flex items-center gap-1 empty:hidden sm:gap-2"
        />
        <div className="ms-auto flex items-center gap-1 sm:gap-2">
          <OutsideEditor>
            <ThemeToggle />
          </OutsideEditor>
          <UserNav />
          {/* the last button, at the very right edge of the screen */}
          <EditorToolbarSlot name="export" className="flex items-center empty:hidden" />
        </div>
      </div>
    </header>
  );
}
