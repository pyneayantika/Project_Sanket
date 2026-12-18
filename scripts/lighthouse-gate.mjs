#!/usr/bin/env node
/**
 * Lighthouse release gate (ROADMAP 4.6, ADR-073; PRD §7 and RELEASE-PLAN: Performance ≥ 80,
 * Accessibility ≥ 90). Runs Lighthouse 12 on the main pages of a running production build and
 * fails when the median of RUNS desktop runs is below a threshold on any page. Desktop is the
 * gated profile because the product is desktop-first (PRD: 1280px+, read-only summary on
 * mobile); one mobile run per page is printed for information and never fails the gate.
 *
 * Usage: node scripts/lighthouse-gate.mjs [base URL]   (default http://127.0.0.1:3000)
 * Set CHROME_PATH to use a particular Chrome or Chromium.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const THRESHOLDS = { performance: 0.8, accessibility: 0.9 };
export const PAGES = ["/", "/map", "/simulator", "/backtest", "/business-case"];
export const RUNS = 3;

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const out = mkdtempSync(path.join(tmpdir(), "lighthouse-"));

function lighthouse(url, desktop, file) {
  execFileSync(
    "npx",
    [
      "--yes",
      "lighthouse@12",
      url,
      ...(desktop ? ["--preset=desktop"] : []),
      "--only-categories=performance,accessibility",
      "--chrome-flags=--headless --no-sandbox --disable-gpu",
      "--output=json",
      `--output-path=${file}`,
      "--quiet",
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  const { categories } = JSON.parse(readFileSync(file, "utf8"));
  return {
    performance: categories.performance.score,
    accessibility: categories.accessibility.score,
  };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const pct = (x) => String(Math.round(x * 100)).padStart(3);

const failures = [];
console.log(
  `Lighthouse 12 on ${base}: desktop median of ${RUNS} (gated), mobile x1 (info)`,
);
console.log("page             desktop perf  a11y   mobile perf  a11y");
for (const page of PAGES) {
  const url = base + page;
  const slug = page === "/" ? "home" : page.slice(1);
  const runs = Array.from({ length: RUNS }, (_, i) =>
    lighthouse(url, true, path.join(out, `${slug}-desktop-${i}.json`)),
  );
  const desktop = {
    performance: median(runs.map((r) => r.performance)),
    accessibility: median(runs.map((r) => r.accessibility)),
  };
  const mobile = lighthouse(url, false, path.join(out, `${slug}-mobile.json`));
  console.log(
    `${page.padEnd(16)} ${pct(desktop.performance)}          ${pct(desktop.accessibility)}    ${pct(mobile.performance)}          ${pct(mobile.accessibility)}`,
  );
  for (const [category, min] of Object.entries(THRESHOLDS)) {
    if (desktop[category] < min) {
      failures.push(
        `${page}: ${category} ${pct(desktop[category]).trim()} < ${min * 100}`,
      );
    }
  }
}
console.log(`Reports: ${out}`);
if (failures.length > 0) {
  console.error(`Lighthouse gate failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(
  `Lighthouse gate passed (performance ≥ ${THRESHOLDS.performance * 100}, accessibility ≥ ${THRESHOLDS.accessibility * 100}).`,
);
