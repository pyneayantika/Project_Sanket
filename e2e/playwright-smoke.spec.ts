import { expect, test } from "@playwright/test";

test("home page shows the shell", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Sanket", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("DEMO · synthetic data")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("V1")).toBeVisible();
});
