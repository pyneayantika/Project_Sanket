/** Security headers (SECURITY.md §2, ADR-072). */
import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  securityHeaders,
} from "@/config/security-headers";

const directive = (csp: string, name: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.slice(name.length + 1)
    .split(" ");

describe("content security policy", () => {
  it("lets the page connect only to its own origin", () => {
    for (const dev of [false, true]) {
      expect(directive(contentSecurityPolicy(dev), "connect-src")).toEqual([
        "'self'",
      ]);
    }
  });

  it("allows eval only in development", () => {
    expect(directive(contentSecurityPolicy(false), "script-src")).not.toContain(
      "'unsafe-eval'",
    );
    expect(directive(contentSecurityPolicy(true), "script-src")).toContain(
      "'unsafe-eval'",
    );
  });

  it("blocks framing, plugins and off-site forms; no wildcard source anywhere", () => {
    const csp = contentSecurityPolicy(false);
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "form-action")).toEqual(["'self'"]);
    expect(csp).not.toMatch(/(^|\s)\*|https?:/);
  });
});

describe("security headers", () => {
  it("sends the CSP and the hardening headers", () => {
    const keys = securityHeaders(false).map((h) => h.key);
    expect(keys).toEqual([
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]);
  });
});
