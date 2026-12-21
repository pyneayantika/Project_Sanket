"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  isActivePath,
  isV1,
  NAV_GROUPS,
  type NavItem,
} from "@/components/layout/nav";
import { cn } from "@/lib/utils";

/** The desktop menu: four labelled groups on the ink sidebar (ADR-083). */
export function Sidebar({ className = "" }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Modules" className={cn("flex flex-col gap-5", className)}>
      {NAV_GROUPS.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <p
            id={`nav-${group.id}`}
            className="px-3 text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase"
          >
            {group.label}
          </p>
          <ul aria-labelledby={`nav-${group.id}`} className="flex flex-col">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavLink
                  item={item}
                  active={isActivePath(pathname, item.href)}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function NavLink({
  item,
  active,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center justify-between rounded-full px-3.5 py-1.5 text-sm transition-[background-color,color,translate] duration-200 hover:translate-x-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        active
          ? "bg-white/12 font-medium text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4),inset_0_-10px_14px_-12px_rgb(160_225_235/0.7)]"
          : "text-ink-foreground hover:bg-white/6 hover:text-white",
      )}
    >
      <span>{item.label}</span>
      {isV1(item) ? (
        <span className="rounded border border-white/25 px-1.5 py-0.5 text-[10px] font-medium tracking-wide">
          V1
        </span>
      ) : null}
    </Link>
  );
}
