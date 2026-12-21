import { expect, test } from "@playwright/test";
import { NAV_ITEMS } from "../src/components/layout/nav";

/** E-10 keyboard-only path through main module pages (sidebar links). */
test("E-10 keyboard navigation reaches each main page", async ({ page }) => {
  test.setTimeout(300_000);

  await page.goto("/");
  const modules = page.getByRole("navigation", { name: "Modules" });

  for (const item of NAV_ITEMS) {
    // By href: a link's accessible name can carry a badge (Early Warning reads "Early Warning V1").
    const link = modules.locator(`a[href="${item.href}"]`);
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main h1").first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText(/^(Loading|Running)\b/)).toHaveCount(0, {
      timeout: 60_000,
    });
  }
});
