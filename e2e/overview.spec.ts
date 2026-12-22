import { expect, test } from "@playwright/test";
import { DATA_FILES, METHODOLOGY_VERSION } from "../src/config";
import {
  loadDemoPortfolio,
  loadHazardScores,
  type Fetcher,
} from "../src/data/loaders";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "../src/engine";
import { formatCrore, formatPercent } from "../src/lib/format";
import { overviewKpis } from "../src/lib/overview";

/** PRD: Overview visible within 3 s (TESTING.md §3, E-01), measured on a warm server. */
const VISIBLE_WITHIN_MS = 3_000;

/**
 * E-01 (TESTING.md §3): open the app → the Overview shows the demo KPIs, the DEMO banner and
 * the methodology version, all within 3 s. The KPIs must equal the engine run in Node on the
 * files the server serves, with the store's defaults (baseline, demo portfolio, METHODOLOGY
 * coefficients).
 */
test("E-01 Overview: demo KPIs, DEMO banner and methodology version within 3 s", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const fetcher: Fetcher = (url) => fetch(new URL(url, baseURL));
  const [hazard, demo] = await Promise.all([
    loadHazardScores(fetcher),
    loadDemoPortfolio(fetcher),
  ]);
  const kpis = overviewKpis(
    runEngine({
      hazard,
      loans: demo.loans,
      policies: demo.policies,
      assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
      context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
      meta: { dataVersion: DATA_FILES.version, computedAt: "e2e" },
    }),
  );

  // Warm the server (first compile in dev), then time a fresh visit.
  await page.goto("/");
  await expect(page.getByText("Group exposure")).toBeVisible({
    timeout: 60_000,
  });
  // Leave the warm-up page so its background work (the Overview's horizon runs, ADR-087)
  // does not share the CPU with the timed visit: a visitor has one Overview open, not two.
  await page.goto("about:blank");

  const fresh = await page.context().newPage();
  const started = Date.now();
  await fresh.goto("/");
  const within = { timeout: VISIBLE_WITHIN_MS };
  await expect(fresh.getByTestId("data-mode")).toHaveText(
    "DEMO · synthetic data",
    within,
  );
  await expect(
    fresh.getByText(`Methodology ${METHODOLOGY_VERSION}`),
  ).toBeVisible(within);
  const kpi = (label: string) =>
    fresh
      .getByRole("term")
      .filter({ hasText: label })
      .locator("xpath=following-sibling::dd[1]");
  await expect(kpi("Group exposure")).toHaveText(
    formatCrore(kpis.exposure),
    within,
  );
  const elapsed = Date.now() - started;
  expect(elapsed).toBeLessThan(VISIBLE_WITHIN_MS);

  await expect(kpi("Group climate risk score (EWCRS)")).toContainText(
    kpis.ewcrs === null ? "—" : kpis.ewcrs.toFixed(1),
  );
  await expect(kpi("Concentration (CI10)")).toHaveText(
    formatPercent(kpis.ci10),
  );
  await expect(kpi(`Climate loss (${kpis.lossLabel})`)).toHaveText(
    formatCrore(kpis.loss),
  );
});

/** Lighthouse's "good" cumulative layout shift (4.6, ADR-073). */
const MAX_LAYOUT_SHIFT = 0.1;

test("layout stays put while results load (CLS < 0.1, desktop window)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 1350, height: 940 },
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as { cls: number };
    w.cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[])
        if (!e.hadRecentInput) w.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  for (const [path, ready] of [
    ["/", "Group exposure"],
    ["/backtest", "Backtest ready:"],
    ["/business-case", "Annual benefit"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByText(ready).first()).toBeAttached({
      timeout: 120_000,
    });
    await page.waitForTimeout(500);
    const cls = await page.evaluate(
      () => (window as unknown as { cls: number }).cls,
    );
    expect(cls, path).toBeLessThan(MAX_LAYOUT_SHIFT);
  }
  await context.close();
});
