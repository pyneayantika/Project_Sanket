import { expect, test, type Page } from "@playwright/test";
import { MAP, PERILS } from "../src/config";
import { loadHazardScores, type Fetcher } from "../src/data/loaders";
import type { DistrictHazard } from "../src/data/schemas";
import { districtPerilScores } from "../src/engine/hazard";

/**
 * E-02 (TESTING.md §3): Hazard Map → toggle perils → click a district → side panel. The
 * panel's scores must match the `hazard_scores` file the server serves (baseline, the store's
 * default horizon), with excluded perils (ADR-023) shown as "No reliable … data".
 */
async function expectPanelMatches(page: Page, hazard: DistrictHazard[]) {
  const panel = page.getByRole("complementary", { name: "Selected district" });
  const name = (
    await panel.getByRole("heading", { level: 2 }).innerText()
  ).trim();
  const state = (await panel.locator("h2 + p").innerText()).trim();
  const district = hazard.find(
    (d) => d.district_name === name && d.state_name === state,
  );
  expect(district, `${name}, ${state} is in the hazard file`).toBeDefined();
  const scores = districtPerilScores(district!, "baseline", "delayed");
  const file = district!.scores.baseline.observed;
  for (const p of PERILS) {
    const s = scores[p] ?? null;
    if (s !== null) expect(s).toBe(file[p]);
    const value = panel
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${MAP.perilLabels[p]}$`) })
      .locator("xpath=following-sibling::dd[1]");
    await expect(value).toHaveText(
      s === null ? MAP.noDataLabel(p) : s.toFixed(1),
    );
  }
  return district!;
}

test("E-02 Hazard Map: toggle perils, click a district, panel matches the hazard file", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const fetcher: Fetcher = (url) => fetch(new URL(url, baseURL));
  const hazard = await loadHazardScores(fetcher);

  await page.goto("/map");
  await expect(
    page.getByRole("heading", { level: 1, name: "Hazard map" }),
  ).toBeVisible();
  const paths = page.locator("path.leaflet-interactive");
  await expect(paths.first()).toBeAttached({ timeout: 60_000 });

  // Toggle every peril; the radio follows.
  const perilGroup = page.getByRole("group", { name: "Peril" });
  for (const p of [...PERILS, "all"] as const) {
    const radio = page.getByRole("radio", { name: MAP.perilLabels[p] });
    await perilGroup.getByText(MAP.perilLabels[p], { exact: true }).click();
    await expect(radio).toBeChecked();
  }

  // Click a district on the map: the panel opens for it.
  await perilGroup.getByText(MAP.perilLabels.cyclone, { exact: true }).click();
  const count = await paths.count();
  expect(count).toBeGreaterThan(500);
  await paths.nth(Math.floor(count / 2)).dispatchEvent("click");
  await expectPanelMatches(page, hazard);

  // And from the table: a coastal district with a cyclone score.
  const puri = hazard.find((d) => d.district_code === "369")!;
  await page
    .getByRole("region", { name: "Table view" })
    .getByRole("button", { name: puri.district_name, exact: true })
    .click();
  const shown = await expectPanelMatches(page, hazard);
  expect(shown.district_code).toBe("369");
});
