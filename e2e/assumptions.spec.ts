import { expect, test, type Page } from "@playwright/test";

/** E-04 (TESTING.md §3): change MSME β heat → badge → ΔECL changes → reset restores. */
const nbfcDeltaEcl = async (page: Page) => {
  await page.getByRole("link", { name: "Entities" }).click();
  await expect(
    page.getByRole("heading", { name: /NBFC lending: headline figures/ }),
  ).toBeVisible({ timeout: 60_000 });
  const value = page
    .locator("dt", { hasText: "ΔECL, climate overlay" })
    .locator("xpath=following-sibling::dd[1]");
  await expect(value).toContainText("₹");
  return (await value.textContent())!.trim();
};

const badge = (page: Page) => page.getByTestId("assumptions-state");

test("E-04 assumptions: edit β, badge, ΔECL moves, reset restores", async ({
  page,
}) => {
  await page.goto("/");
  const before = await nbfcDeltaEcl(page);
  await expect(badge(page)).toHaveText("Default assumptions");

  await page.getByRole("link", { name: "Assumptions" }).click();
  const cell = page.getByRole("spinbutton", {
    name: "β MSME / small business loans, Heat",
  });
  await cell.fill("1.6");
  await cell.press("Enter");
  await expect(badge(page)).toHaveText("Custom assumptions");

  await expect
    .poll(() => nbfcDeltaEcl(page), { timeout: 60_000 })
    .not.toBe(before);

  await page.getByRole("link", { name: "Assumptions" }).click();
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(badge(page)).toHaveText("Default assumptions");
  await expect.poll(() => nbfcDeltaEcl(page), { timeout: 60_000 }).toBe(before);
});
