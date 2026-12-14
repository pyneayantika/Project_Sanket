"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, NAV_ITEMS } from "@/components/layout/nav";

export function Sidebar({ className = "" }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Modules" className={className}>
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "flex items-center justify-between rounded-md bg-brand/10 px-3 py-2 text-sm font-medium text-brand"
                    : "flex items-center justify-between rounded-md px-3 py-2 text-sm text-foreground hover:bg-muted"
                }
              >
                <span>{item.label}</span>
                {"v1" in item && item.v1 ? (
                  <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground">
                    V1
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
