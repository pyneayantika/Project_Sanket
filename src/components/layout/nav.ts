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

/** Accent of a dashboard tab (Sanket design system: one accent per tab). */
export type DashAccent = "map" | "event" | "lending" | "overview";

/** Tabs already in the dashboard look (ADR-083, ADR-085, ADR-086, ADR-087, ADR-088, ADR-089, ADR-090, ADR-091, ADR-092, ADR-094, ADR-097); the others keep the light palette. */
export const DASH_THEMES: Readonly<Record<string, DashAccent>> = {
  "/": "overview",
  "/map": "map",
  "/simulator": "event",
  "/entities": "lending",
  "/scenarios": "map",
  "/backtest": "overview",
  "/business-case": "lending",
  "/assumptions": "lending",
  // Simple pages: panels on the dark ground, the base accent (ADR-092).
  "/data": "map",
  "/regulatory": "map",
  "/ask": "map",
  "/alerts": "map",
  "/export": "map",
  "/methodology": "map",
};

/** Pages under a dark tab that stay light: the printable slide and board summary (ADR-089, ADR-092). */
const LIGHT_PATHS = ["/backtest/slide", "/export/board"];

export function dashAccent(pathname: string): DashAccent | null {
  if (LIGHT_PATHS.some((p) => isActivePath(pathname, p))) return null;
  const hit = Object.keys(DASH_THEMES).find((href) =>
    isActivePath(pathname, href),
  );
  return hit ? DASH_THEMES[hit]! : null;
}

export function isDashPath(pathname: string): boolean {
  return dashAccent(pathname) !== null;
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
