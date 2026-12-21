import { expect, test, type Page } from "@playwright/test";
import { DATA_FILES, MAP } from "../src/config";
import {
  loadBoundaries,
  loadDemoPortfolio,
  loadHazardScores,
  type Fetcher,
  type Portfolio,
} from "../src/data/loaders";
import type { DistrictHazard } from "../src/data/schemas";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "../src/engine";
import { districtViews, fillColour } from "../src/lib/hazard-map";
import { formatCrore, formatPercent } from "../src/lib/format";
import { overviewKpis } from "../src/lib/overview";

/**
 * E-06 (TESTING.md §3, ROADMAP 5.3): switch the header to 2050 · Hothouse → the Overview KPIs
 * and the Hazard Map update. Every figure must equal the engine (or the hazard file) for the new
 * horizon and scenario, and move in the expected direction: exposure stays, the group score,
 * climate loss and number of Red districts rise.
 */

type Point = { horizon: "baseline" | "2050"; scenario: "delayed" | "hothouse" };
const BASELINE: Point = { horizon: "baseline", scenario: "delayed" };
const HOTHOUSE_2050: Point = { horizon: "2050", scenario: "hothouse" };

function kpisAt(hazard: DistrictHazard[], demo: Portfolio, at: Point) {
  return overviewKpis(
    runEngine({
      hazard,
      loans: demo.loans,
      policies: demo.policies,
      assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
      context: { mode: "chronic", ...at },
      meta: { dataVersion: DATA_FILES.version, computedAt: "e2e" },
    }),
  );
}

async function expectKpis(page: Page, kpis: ReturnType<typeof overviewKpis>) {
  const kpi = (label: string) =>
    page
      .getByRole("term")
      .filter({ hasText: label })
      .locator("xpath=following-sibling::dd[1]");
  await expect(kpi("Group exposure")).toHaveText(formatCrore(kpis.exposure));
  await expect(kpi("Group climate risk score (EWCRS)")).toContainText(
    kpis.ewcrs === null ? "—" : kpis.ewcrs.toFixed(1),
    { timeout: 30_000 },
  );
  await expect(kpi("Concentration (CI10)")).toHaveText(
    formatPercent(kpis.ci10),
  );
  await expect(kpi(`Climate loss (${kpis.lossLabel})`)).toHaveText(
    formatCrore(kpis.loss),
  );
}

/** How many district shapes the map fills with each colour. */
async function mapFills(page: Page): Promise<Record<string, number>> {
  return page.locator("path.leaflet-interactive").evaluateAll((paths) => {
    const counts: Record<string, number> = {};
    for (const p of paths) {
      const fill = (p.getAttribute("fill") ?? "").toLowerCase();
      counts[fill] = (counts[fill] ?? 0) + 1;
    }
    return counts;
  });
}

test("E-06 Scenario: switch to 2050 · Hothouse → Overview KPIs and Hazard Map update", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const fetcher: Fetcher = (url) => fetch(new URL(url, baseURL));
  const [hazard, demo, boundaries] = await Promise.all([
    loadHazardScores(fetcher),
    loadDemoPortfolio(fetcher),
    loadBoundaries(fetcher),
  ]);
  const before = kpisAt(hazard, demo, BASELINE);
  const after = kpisAt(hazard, demo, HOTHOUSE_2050);

  // The expected direction holds on the served data, so the test checks a real change.
  expect(after.exposure).toBe(before.exposure);
  expect(after.ewcrs!).toBeGreaterThan(before.ewcrs!);
  expect(after.loss).toBeGreaterThan(before.loss);

  const expectedFills = (at: Point) => {
    const views = districtViews(hazard, at.horizon, at.scenario, "all");
    const counts: Record<string, number> = {};
    for (const f of boundaries.features) {
      const code = f.properties.district_code;
      const view = code === null ? undefined : views.get(code);
      // Outline-only areas take the dark map's own grey (ADR-083); bands are unchanged.
      const fill = view ? fillColour(view) : MAP.darkColours.notAnalysed;
      counts[fill] = (counts[fill] ?? 0) + 1;
    }
    return counts;
  };
  const fillsBefore = expectedFills(BASELINE);
  const fillsAfter = expectedFills(HOTHOUSE_2050);
  const red = MAP.colours.red;
  expect(fillsAfter[red] ?? 0).toBeGreaterThan(fillsBefore[red] ?? 0);

  // 1. Overview on baseline, then switch the header.
  await page.goto("/");
  await expect(page.getByLabel("Horizon")).toHaveValue("baseline", {
    timeout: 60_000,
  });
  await expectKpis(page, before);

  await page.getByLabel("Horizon").selectOption("2050");
  await page.getByLabel("Scenario").selectOption("hothouse");
  await expectKpis(page, after);

  // 2. The Hazard Map, reached through the sidebar, keeps the header's choice.
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Hazard Map" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Hazard map" }),
  ).toBeVisible();
  await expect(page.getByLabel("Horizon")).toHaveValue("2050");
  await expect(page.getByLabel("Scenario")).toHaveValue("hothouse");
  await expect(page.locator("path.leaflet-interactive").first()).toBeAttached({
    timeout: 60_000,
  });
  await expect.poll(() => mapFills(page)).toEqual(fillsAfter);

  // Back to baseline on the same page: the map recolours to the baseline counts.
  await page.getByLabel("Horizon").selectOption("baseline");
  await expect.poll(() => mapFills(page)).toEqual(fillsBefore);

  // And forward again: a district's panel shows its 2050 · Hothouse scores, higher for heat.
  await page.getByLabel("Horizon").selectOption("2050");
  await page.getByLabel("Scenario").selectOption("hothouse");
  await expect.poll(() => mapFills(page)).toEqual(fillsAfter);
  const views = {
    base: districtViews(hazard, "baseline", "delayed", "all"),
    hot: districtViews(hazard, "2050", "hothouse", "all"),
  };
  // Barmer (Rajasthan): one of the biggest heat rises in the Scenario Explorer (5.1).
  const barmer = hazard.find(
    (d) => d.district_name === "Barmer" && d.state_name === "Rajasthan",
  )!;
  const heatBase = views.base.get(barmer.district_code)!.perils.heat!;
  const heatHot = views.hot.get(barmer.district_code)!.perils.heat!;
  expect(heatHot).toBeGreaterThan(heatBase);
  await page
    .getByRole("region", { name: "Table view" })
    .getByRole("button", { name: "Barmer", exact: true })
    .click();
  const panel = page.getByRole("complementary", { name: "Selected district" });
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Barmer");
  await expect(
    panel
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${MAP.perilLabels.heat}$`) })
      .locator("xpath=following-sibling::dd[1]"),
  ).toHaveText(heatHot.toFixed(1));
});
