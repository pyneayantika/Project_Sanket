import { expect, test } from "@playwright/test";

/** E-09 (default dev server: no LLM API keys). */
test("E-09 Ask Sanket without API key shows a graceful unavailable state", async ({
  page,
}) => {
  await page.goto("/ask");
  const { configured } = (await (
    await page.request.get("/api/ask")
  ).json()) as {
    configured: boolean;
  };
  // Mirror of E-14: the local dev server gets a fake key (playwright.config.ts), CI gets none.
  test.skip(
    configured,
    "E-09 skipped: this dev server has an LLM key (expected locally).",
  );
  await expect(page.getByRole("heading", { name: "Ask Sanket" })).toBeVisible();
  await expect(
    page.getByText(/Add an API key to enable Ask Sanket/i),
  ).toBeVisible();
  await expect(page.getByText(/examples only/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ask$/i })).toHaveCount(0);
});
