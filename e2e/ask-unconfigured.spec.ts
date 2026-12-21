import { expect, test } from "@playwright/test";

/** E-09: the main dev server never has an LLM key (playwright.config.ts, ADR-079). */
test("E-09 Ask Sanket without API key shows a graceful unavailable state", async ({
  page,
}) => {
  await page.goto("/ask");
  await expect(page.getByRole("heading", { name: "Ask Sanket" })).toBeVisible();
  await expect(
    page.getByText(/Add an API key to enable Ask Sanket/i),
  ).toBeVisible();
  await expect(page.getByText(/examples only/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ask$/i })).toHaveCount(0);
});
