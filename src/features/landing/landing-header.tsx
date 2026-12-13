"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

import { GLASS_SHADOW } from "./landing-colors";

type Props = {
  links: { href: string; label: string }[];
  menuLabel: string;
  closeLabel: string;
  /** sign-in / start buttons, or "my workspace" when signed in (rendered by the server) */
  actions: ReactNode;
};

// Floating glass bar: transparent at the top of the page, frosted once the visitor scrolls.
// On phones the links fold into a sheet that keeps the main button in reach.
export function LandingHeader({ links, menuLabel, closeLabel, actions }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-5">
      <div
        className={cn(
          "mx-auto flex max-w-6xl items-center gap-2 rounded-2xl border px-3 py-2 transition-[background-color,border-color,box-shadow] duration-300 sm:px-4",
          scrolled || open
            ? "border-border bg-bg/75 backdrop-blur-xl"
            : "border-transparent bg-transparent",
        )}
        style={scrolled || open ? { boxShadow: GLASS_SHADOW } : undefined}
      >
        <Link
          href="/"
          className="font-heading text-text flex min-h-11 items-center gap-2 px-1 text-lg font-bold tracking-tight"
        >
          <span className="bg-brand text-on-brand flex size-8 items-center justify-center rounded-xl text-sm font-black">
            S
          </span>
          SemGen
        </Link>

        <nav className="ms-6 hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-text-2 hover:text-text hover:bg-surface-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
          <div className="hidden items-center gap-2 md:flex">{actions}</div>
          <button
            type="button"
            className="text-text hover:bg-surface-2 focus-visible:ring-focus flex size-11 items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:outline-none lg:hidden"
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? closeLabel : menuLabel}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="landing-menu"
          className="border-border bg-bg/90 animate-in fade-in slide-in-from-top-2 mx-auto mt-2 max-w-6xl rounded-2xl border p-3 backdrop-blur-xl duration-200 lg:hidden"
          style={{ boxShadow: GLASS_SHADOW }}
        >
          <nav className="flex flex-col">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="text-text hover:bg-surface-2 flex min-h-12 items-center rounded-xl px-3 text-base font-medium"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="border-border mt-2 flex items-center gap-2 border-t pt-3 sm:hidden">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
          <div className="mt-3 flex flex-col gap-2 md:hidden [&>*]:w-full">{actions}</div>
        </div>
      )}
    </header>
  );
}
