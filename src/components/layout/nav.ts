/**
 * The app's pages, grouped by what a risk team does with them (UI design pass, ADR-083):
 * analyse the book, act on it, prove the method, set it up. The flat list keeps the same
 * pages for tests and for Ask Sanket's screen links.
 */
export const NAV_GROUPS = [
  {
    id: "analyse",
    label: "Analyse",
    items: [
      { href: "/", label: "Overview" },
      { href: "/map", label: "Hazard Map" },
      { href: "/entities", label: "Entities" },
      { href: "/scenarios", label: "Scenarios" },
    ],
  },
  {
    id: "act",
    label: "Act",
    items: [
      { href: "/simulator", label: "Event Simulator" },
      { href: "/alerts", label: "Early Warning", v1: true },
      { href: "/ask", label: "Ask Sanket" },
    ],
  },
  {
    id: "prove",
    label: "Prove",
    items: [
      { href: "/backtest", label: "Backtest Lab" },
      { href: "/business-case", label: "Business Case" },
      { href: "/regulatory", label: "Regulatory" },
    ],
  },
  {
    id: "setup",
    label: "Set up",
    items: [
      { href: "/data", label: "Data" },
      { href: "/assumptions", label: "Assumptions" },
      { href: "/export", label: "Export" },
    ],
  },
] as const;

export type NavGroup = (typeof NAV_GROUPS)[number];
export type NavItem = NavGroup["items"][number];

export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(
  (g) => g.items as readonly NavItem[],
);

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The group holding the current page, or null (e.g. an unknown path). */
export function activeGroupId(pathname: string): NavGroup["id"] | null {
  for (const g of NAV_GROUPS) {
    if (g.items.some((item) => isActivePath(pathname, item.href))) return g.id;
  }
  return null;
}

export function isV1(item: NavItem): boolean {
  return "v1" in item && item.v1 === true;
}
