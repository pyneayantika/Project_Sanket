"use client";
/**
 * Phone navigation (ADR-083): a bottom tab bar with the four groups. A tab opens a sheet with
 * the group's pages; choosing one, Escape or tapping outside closes it. Hidden from lg up,
 * where the sidebar takes over.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  activeGroupId,
  isActivePath,
  NAV_GROUPS,
  type NavGroup,
} from "@/components/layout/nav";
import { NavLink } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";

const ICONS: Record<NavGroup["id"], React.ReactNode> = {
  analyse: <path d="M3 17l5-6 4 3 6-8 3 3" />,
  act: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </>
  ),
  prove: <path d="M5 12l4 4L19 6" />,
  setup: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  ),
};

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<NavGroup["id"] | null>(null);
  const current = activeGroupId(pathname);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node))
        setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const group = NAV_GROUPS.find((g) => g.id === open);

  return (
    <div
      ref={barRef}
      className="print:hidden fixed inset-x-0 bottom-0 z-30 lg:hidden"
    >
      {group ? (
        <nav
          id="mobile-sheet"
          aria-label={`${group.label} pages`}
          className="mx-3 mb-2 rounded-xl bg-ink p-2 shadow-[0_-8px_30px_rgb(14_34_51/0.35)] ring-1 ring-white/15"
        >
          <p
            aria-hidden
            className="px-3 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase"
          >
            {group.label}
          </p>
          <ul className="flex flex-col">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavLink
                  item={item}
                  active={isActivePath(pathname, item.href)}
                  onNavigate={() => setOpen(null)}
                />
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <nav
        aria-label="Sections"
        className="border-t border-border bg-background/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-4">
          {NAV_GROUPS.map((g) => {
            const here = current === g.id;
            return (
              <li key={g.id}>
                <button
                  type="button"
                  aria-expanded={open === g.id}
                  aria-controls={open === g.id ? "mobile-sheet" : undefined}
                  onClick={() => setOpen(open === g.id ? null : g.id)}
                  className={cn(
                    "flex w-full flex-col items-center gap-1 py-2 text-xs",
                    here
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {ICONS[g.id]}
                  </svg>
                  {g.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
