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

test("no axe violations on any page", async ({ page }) => {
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
    found.push(...(await violations(page, item.href)));
  }
  expect(found).toEqual([]);
});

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

test("the header's methodology link opens the in-app methodology (ADR-094)", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/regulatory");
  await page.getByTestId("methodology-link").click();
  await expect(page).toHaveURL(/\/methodology$/);
  // A role locator: Next keeps the page left behind mounted but hidden.
  await expect(
    page.getByRole("heading", { level: 1, name: /^Methodology v/ }),
  ).toContainText("Pilot");
  // A section link lands on its heading, as the ⓘ references do.
  await page
    .getByRole("navigation", { name: "Methodology sections" })
    .getByRole("link", {
      name: "6. Layer 3 and 4: Vulnerability and financial translation",
    })
    .click();
  await expect(page).toHaveURL(
    /#6-layer-3-and-4-vulnerability-and-financial-translation$/,
  );
  expect(await violations(page, "/methodology")).toEqual([]);
});
