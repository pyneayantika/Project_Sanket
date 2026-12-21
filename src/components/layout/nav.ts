export const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/map", label: "Hazard Map" },
  { href: "/entities", label: "Entities" },
  { href: "/simulator", label: "Event Simulator" },
  { href: "/scenarios", label: "Scenarios" },
  { href: "/alerts", label: "Early Warning", v1: true },
  { href: "/data", label: "Data" },
  { href: "/assumptions", label: "Assumptions" },
  { href: "/backtest", label: "Backtest Lab" },
  { href: "/business-case", label: "Business Case" },
  { href: "/regulatory", label: "Regulatory" },
  { href: "/ask", label: "Ask Sanket" },
  { href: "/export", label: "Export" },
] as const;

/** Tabs already in the dashboard look (ADR-083); the others keep the light palette. */
export const DASH_THEMES: readonly string[] = ["/map"];

export function isDashPath(pathname: string): boolean {
  return DASH_THEMES.some((href) => isActivePath(pathname, href));
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
