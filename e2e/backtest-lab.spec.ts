import { expect, test } from "@playwright/test";
import {
  BACKTEST_FLAG_METHODS,
  BACKTEST_METHOD_LABELS,
  BACKTEST_PRESETS,
  BACKTEST_TEXT,
  DISCLAIMER,
  METHODOLOGY_VERSION,
} from "../src/config";
import {
  loadDemoDpd,
  loadHazardDailyEvents,
  loadHazardScores,
  type Fetcher,
} from "../src/data/loaders";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "../src/engine";
import { DEFAULT_STRESS_SETTINGS, runBacktest } from "../src/engine/backtest";
import { backtestInputs, metricRows } from "../src/lib/backtest-lab";

/**
 * E-11 (TESTING.md §3): Backtest Lab on the preset "North India heatwave 2024" → metrics, map,
 * headline and the method-demo banner → the slide. "Matches engine": the test runs the same
 * engine in Node on the files the server serves, and the page must show the same headlines and
 * metric values.
 */
test("E-11 Backtest Lab: heatwave preset matches the engine; banner; slide", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const preset = BACKTEST_PRESETS.find((p) => p.id === "heat_2024")!;
  expect(preset.label).toBe("North India heatwave 2024");

  // The expected results, from the engine and the served data.
  const fetcher: Fetcher = (url) => fetch(new URL(url, baseURL));
  const [hazard, events, dpd] = await Promise.all([
    loadHazardScores(fetcher),
    loadHazardDailyEvents(fetcher),
    loadDemoDpd(fetcher),
  ]);
  const inputs = backtestInputs(
    { events, dpd },
    hazard,
    DEFAULT_ENGINE_ASSUMPTIONS,
    { presetId: preset.id, stress: DEFAULT_STRESS_SETTINGS },
  );
  const expected = {
    chronic: runBacktest(inputs.chronic),
    acute: runBacktest(inputs.acute),
  };

  await page.goto("/backtest");
  await expect(page.getByLabel("Event")).toHaveValue(preset.id);
  await expect(page.getByText(`Backtest ready: ${preset.label}.`)).toBeAttached(
    { timeout: 120_000 },
  );

  // Method-demo banner on the demo DPD history.
  const banner = page.getByRole("note", { name: "Method demo" });
  await expect(banner).toContainText(BACKTEST_TEXT.methodDemoBanner);

  // Headlines, per method.
  for (const m of BACKTEST_FLAG_METHODS) {
    const card = page.getByRole("region", {
      name: BACKTEST_METHOD_LABELS[m],
      exact: true,
    });
    await expect(card).toContainText(expected[m].headline);
  }

  // Every metric value in the table.
  const table = page.getByRole("table", { name: /Backtest metrics/ });
  for (const r of metricRows(expected)) {
    const row = table.getByRole("row", {
      name: new RegExp(`^${r.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    });
    await expect(row.getByRole("cell").nth(0)).toHaveText(r.chronic);
    await expect(row.getByRole("cell").nth(1)).toHaveText(r.acute);
  }

  // The outcome map with its legend.
  const map = page.getByRole("region", {
    name: "Hits, misses and false alarms",
  });
  await expect(map.getByLabel("Map legend")).toBeVisible();
  await expect(map.locator(".leaflet-interactive").first()).toBeAttached({
    timeout: 60_000,
  });

  // The slide: same headlines, banner, disclaimer and stamp; one landscape page.
  await page.getByRole("link", { name: "Export slide" }).click();
  await expect(
    page.getByText("Ready to print: one landscape page."),
  ).toBeVisible({
    timeout: 120_000,
  });
  const slide = page.getByRole("region", { name: new RegExp(preset.label) });
  await expect(slide.getByRole("note", { name: "Method demo" })).toBeVisible();
  for (const m of BACKTEST_FLAG_METHODS) {
    await expect(slide).toContainText(expected[m].headline);
  }
  await expect(slide).toContainText(DISCLAIMER);
  await expect(slide).toContainText(`Methodology ${METHODOLOGY_VERSION}`);
  await expect(slide).toContainText("DEMO · synthetic data");
  await page.emulateMedia({ media: "print" });
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [];
  expect(pages).toHaveLength(1);
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
    pdf.toString("latin1"),
  );
  expect(box, "the PDF has a page size").not.toBeNull();
  expect(Number(box![1])).toBeGreaterThan(Number(box![2]));
});
