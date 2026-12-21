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

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
