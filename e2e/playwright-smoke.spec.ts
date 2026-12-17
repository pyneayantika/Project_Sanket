import { expect, test } from "@playwright/test";

test("home page shows the shell", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Sanket", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("DEMO · synthetic data")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Correlated climate exposure across the group",
    }),
  ).toBeVisible();
  await expect(page.getByText("V1")).toBeVisible();
});
