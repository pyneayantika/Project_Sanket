// @vitest-environment node
/**
 * Privacy surface guard (SECURITY.md §1, RULES golden rule 2, ROADMAP 3.7, ADR-055).
 * The browser app may reach the network only to read its own public reference files, and
 * may store nothing. This test lists every place in `src/` that can send or store data and
 * fails when a new one appears, so it is reviewed (and added here with a reason) on purpose.
 * The runtime counterpart is `e2e/network-leak.spec.ts` (V-09).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_FILES } from "@/config";

const SRC = path.resolve(import.meta.dirname, "..");
const ROOT = path.resolve(SRC, "..");

/** APIs that send data off the page or keep it beyond the tab. */
const SURFACE: Record<string, RegExp> = {
  fetch: /\bfetch\s*\(/,
  XMLHttpRequest: /\bXMLHttpRequest\b/,
  sendBeacon: /\bsendBeacon\b/,
  WebSocket: /\bWebSocket\b/,
  EventSource: /\bEventSource\b/,
  localStorage: /\blocalStorage\b/,
  sessionStorage: /\bsessionStorage\b/,
  indexedDB: /\bindexedDB\b/,
  "Cache Storage": /\bcaches\s*\./,
  cookie: /\bdocument\.cookie\b/,
  serviceWorker: /\bserviceWorker\b/,
  "zustand persist": /\bpersist\s*\(|zustand\/middleware/,
};

/** Reviewed uses: file (relative to src) → API → reason. */
const ALLOWED: Record<string, Record<string, string>> = {
  "data/loaders.ts": {
    fetch:
      "GET of the public reference files in DATA_FILES (same origin, no body)",
  },
  "components/ask/ask-view.tsx": {
    fetch:
      "POST aggregate summaries only to same-origin /api/ask (no row-level portfolio data)",
  },
};

/** Server-only code never runs in the browser; it is checked by its own rules (no rows to /api/ask). */
const SERVER_ONLY = ["app/api/", "lib/llm/"];

/** Packages that would ship page data to a third party. */
const TELEMETRY =
  /analytics|sentry|posthog|mixpanel|segment|amplitude|datadog|logrocket|hotjar|fullstory|bugsnag|newrelic|gtag|google-tag/i;

const isTest = (f: string) =>
  /\.test\.tsx?$/.test(f) ||
  f.includes("__tests__/") ||
  f.includes("__bench__/");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
  });
}

/** Drops comments so a doc comment naming an API does not count as a use. */
const code = (text: string) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");

describe("privacy surface", () => {
  const files = sourceFiles(SRC)
    .map((f) => path.relative(SRC, f).split(path.sep).join("/"))
    .filter((f) => !isTest(f) && !SERVER_ONLY.some((p) => f.startsWith(p)));

  it("finds the source files", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain("data/loaders.ts");
  });

  it("uses network and storage APIs only where reviewed", () => {
    const found: string[] = [];
    for (const f of files) {
      const text = code(readFileSync(path.join(SRC, f), "utf8"));
      for (const [api, re] of Object.entries(SURFACE))
        if (re.test(text) && !ALLOWED[f]?.[api]) found.push(`${f}: ${api}`);
    }
    expect(found).toEqual([]);
  });

  it("every reviewed use is still there (the list stays current)", () => {
    for (const [f, apis] of Object.entries(ALLOWED)) {
      const text = code(readFileSync(path.join(SRC, f), "utf8"));
      for (const api of Object.keys(apis))
        expect(SURFACE[api].test(text), `${f}: ${api}`).toBe(true);
    }
  });

  it("the only files fetched are public, same-origin reference data", () => {
    for (const url of Object.values(DATA_FILES).filter((v) =>
      v.startsWith("/"),
    ))
      expect(url).toMatch(/^\/data\//);
  });

  it("ships no analytics or error-reporting package", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(ROOT, "package.json"), "utf8"),
    );
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => TELEMETRY.test(d))).toEqual([]);
  });

  it("the guard itself flags a planted use", () => {
    const planted = code(
      "// fetch( in a comment is fine\nconst x = 1;\nnavigator.sendBeacon('/x', rows);\nlocalStorage.setItem('a', b);",
    );
    const hits = Object.entries(SURFACE)
      .filter(([, re]) => re.test(planted))
      .map(([api]) => api);
    expect(hits).toEqual(["sendBeacon", "localStorage"]);
  });
});
