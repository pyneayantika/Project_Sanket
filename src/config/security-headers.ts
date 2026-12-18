/**
 * HTTP security headers for every route (SECURITY.md §2, ROADMAP 4.5.10, ADR-072). Read by
 * `next.config.ts`; no "@/" imports here, as the config file loads it directly.
 *
 * - `connect-src 'self'`: the browser may only talk to this origin. Open-Meteo (V1 forecast)
 *   and the LLM providers (v0.2) are called server-side by `/api/forecast` and `/api/ask`,
 *   so portfolio data cannot be sent off-site from the page, even by injected script.
 * - Scripts: Next.js inlines its bootstrap, so `'unsafe-inline'` stays until nonces (which
 *   need dynamic rendering of every page). `'unsafe-eval'` only in development (React refresh).
 * - Styles: `'unsafe-inline'` for Leaflet's and React's style attributes.
 * - `blob:` for workers and file downloads; `data:` for images and fonts.
 */
export type SecurityHeader = { key: string; value: string };

export function contentSecurityPolicy(dev: boolean): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

export function securityHeaders(dev: boolean): SecurityHeader[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(dev) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
  ];
}
