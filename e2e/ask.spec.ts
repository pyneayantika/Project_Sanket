import { expect, test } from "@playwright/test";

/**
 * E-14 UI when the server used a fallback provider (response mocked at /api/ask).
 * Project "chromium-llm-key": production server with a fake key (playwright.config.ts).
 */
test("E-14 shows provider used after fallback response", async ({ page }) => {
  test.setTimeout(180_000);

  await page.route("**/api/ask", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        json: { configured: true, enabled: true, disclaimer: "test" },
      });
      return;
    }
    await route.fulfill({
      json: {
        answer: "OpenRouter fallback answer for E2E.",
        provider: "openrouter",
        model: "deepseek/deepseek-chat:free",
        dataSent: [{ tool: "getGroupSummary", args: {}, result: {} }],
        disclaimer:
          "Illustrative prototype. Answers may be wrong; check the numbers.",
      },
    });
  });

  await page.goto("/");
  await expect(page.getByText("DEMO · synthetic data")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText(/^(Loading|Running)\b/)).toHaveCount(0, {
    timeout: 60_000,
  });

  await page.goto("/ask");
  // Runs on the keyed production server (ADR-079): the form must be there.
  const field = page.getByLabel(/Your question/i);
  await expect(field).toBeEnabled({ timeout: 60_000 });

  await page.getByLabel(/Your question/i).fill("What is group EWCRS?");
  await page.getByRole("button", { name: /^Ask$/i }).click();

  await expect(page.getByText(/OpenRouter fallback answer/i)).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Provider: openrouter/i)).toBeVisible();
  await expect(page.getByText(/may be wrong/i)).toBeVisible();
});
