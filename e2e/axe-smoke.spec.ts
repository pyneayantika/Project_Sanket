import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NAV_ITEMS } from "../src/components/layout/nav";

/**
 * Axe on every page in the navigation (ROADMAP 4.6), once the page's data has loaded, and on
 * the states that only appear after an action: the map's district panel and an event's
 * results. Violations are listed per page so a failure says where to look.
 */
async function violations(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.map(
    (v) => `${where}: ${v.id} (${v.impact}) × ${v.nodes.length}: ${v.help}`,
  );
}

/** Both modes of ADR-084. The choice is held in memory, so it is set again on every load. */
async function setMode(page: Page, mode: "light" | "dark") {
  const toggle = page.locator("header").getByRole("button", {
    name: `Switch to ${mode} mode`,
  });
  if (await toggle.isVisible()) await toggle.click();
  await expect(toggle).toHaveCount(0);
}

for (const mode of ["light", "dark"] as const) {
  test(`no axe violations on any page, ${mode} mode`, async ({ page }) => {
    test.setTimeout(300_000);
    const found: string[] = [];
    for (const item of NAV_ITEMS) {
      await page.goto(item.href);
      await expect(page.locator("main h1").first()).toBeVisible({
        timeout: 60_000,
      });
      // Data loaded and any engine or backtest run finished (no "Loading…"/"Running…" left).
      await expect(page.getByText(/^(Loading|Running)\b/)).toHaveCount(0, {
        timeout: 60_000,
      });
      await setMode(page, mode);
      found.push(...(await violations(page, `${item.href} (${mode})`)));
    }
    expect(found).toEqual([]);
  });
}

test("no axe violations in the map panel and event results", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const found: string[] = [];

  await page.goto("/map");
  await page
    .getByRole("region", { name: "Table view" })
    .getByRole("button")
    .first()
    .click({ timeout: 60_000 });
  await expect(
    page
      .getByRole("complementary", { name: "Selected district" })
      .getByRole("heading", { level: 2 }),
  ).toBeVisible();
  found.push(...(await violations(page, "/map with a district selected")));

  await page.goto("/simulator");
  await page
    .getByRole("button", { name: "Odisha coast cyclone" })
    .click({ timeout: 60_000 });
  await page.getByRole("button", { name: "Run event" }).click();
  await expect(
    page.getByRole("region", { name: "Odisha coast cyclone: results" }),
  ).toBeVisible({ timeout: 60_000 });
  found.push(...(await violations(page, "/simulator with event results")));

  expect(found).toEqual([]);
});
