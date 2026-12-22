import { expect, test } from "@playwright/test";
import { DATA_FILES, EVENT_PRESETS } from "../src/config";
import {
  loadDemoPortfolio,
  loadHazardScores,
  type Fetcher,
} from "../src/data/loaders";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "../src/engine";
import { suggestedActions } from "../src/engine/alerts";
import { presetFootprint } from "../src/lib/event";
import { eventResults } from "../src/lib/event-results";
import { formatCrore } from "../src/lib/format";

/**
 * E-03 (TESTING.md §3): Event Simulator, preset "Odisha coast cyclone" → group loss, waterfall
 * and suggested actions. Numbers must match the engine run in Node on the served files with the
 * store's defaults (baseline, demo portfolio); the actions must be the §8 rules that fire.
 */
test("E-03 Event Simulator: Odisha coast cyclone matches the engine; actions listed", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const preset = EVENT_PRESETS.find((p) => p.id === "odisha_coast_cyclone")!;
  expect(preset.title).toBe("Odisha coast cyclone");

  const fetcher: Fetcher = (url) => fetch(new URL(url, baseURL));
  const [hazard, demo] = await Promise.all([
    loadHazardScores(fetcher),
    loadDemoPortfolio(fetcher),
  ]);
  const footprint = presetFootprint(preset, hazard);
  expect(footprint).toHaveLength(7);
  const event = { peril: preset.peril, intensity: preset.intensity, footprint };
  const output = runEngine({
    hazard,
    loans: demo.loans,
    policies: demo.policies,
    assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
    context: { mode: "event", horizon: "baseline", scenario: "delayed", event },
    meta: { dataVersion: DATA_FILES.version, computedAt: "e2e" },
  });
  const names = new Map(hazard.map((d) => [d.district_code, d]));
  const expected = eventResults(output, footprint, names);
  const actions = suggestedActions(output, event);
  expect(expected.groupLoss).toBeGreaterThan(0);
  expect(actions.length).toBeGreaterThan(0);

  await page.goto("/simulator");
  await page
    .getByRole("button", { name: preset.title })
    .click({ timeout: 60_000 });
  await page.getByRole("button", { name: "Run event" }).click();

  const results = page.getByRole("region", {
    name: `${preset.title}: results`,
  });
  await expect(results).toBeVisible({ timeout: 60_000 });
  const kpi = (label: string) =>
    results
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${label}$`) })
      .locator("xpath=following-sibling::dd[1]");
  await expect(kpi("Group event loss")).toHaveText(
    formatCrore(expected.groupLoss),
  );
  await expect(kpi("ΔECL lending")).toHaveText(formatCrore(expected.deltaEcl));
  await expect(kpi("Illustrative claims")).toHaveText(
    formatCrore(expected.claims),
  );
  await expect(kpi("Exposure in the footprint")).toHaveText(
    formatCrore(expected.footprintExposure),
  );

  // Waterfall: the chart floats over the map (ADR-085) and its value table, with the
  // detail tables, matches step by step.
  await expect(page.getByTestId("event-waterfall")).toBeVisible();
  const waterfall = results.getByRole("table", { name: "Waterfall values" });
  for (const step of expected.waterfall) {
    await expect(
      waterfall
        .getByRole("row")
        .filter({ hasText: step.label })
        .getByRole("cell"),
    ).toHaveText(formatCrore(step.value));
  }

  // Side panel: the largest loss is selected, and the suggested actions are the same rules,
  // in the same order.
  const panel = page.getByRole("complementary", { name: "Event panel" });
  const top = expected.byDistrict[0]!;
  await expect(
    panel.getByRole("heading", { name: top.label.split(", ")[0] }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Suggested actions" }).click();
  const listed = panel
    .getByRole("region", { name: "Suggested actions" })
    .locator("li[data-action]");
  await expect(listed).toHaveCount(actions.length);
  for (const [i, a] of actions.entries()) {
    await expect(listed.nth(i)).toHaveAttribute("data-action", a.id);
    await expect(listed.nth(i)).toContainText(a.action);
  }
});
