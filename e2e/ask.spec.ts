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

/**
 * E-16 real-size Ask request, not mocked (ADR-081). The demo context must pass every
 * guard and reach the provider step; the fake key then fails, so the server answers
 * 503 "busy" and the page shows that instead of hanging on "Thinking…".
 */
test("E-16 real demo context reaches the provider step", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/");
  await expect(page.getByText(/^(Loading|Running)\b/)).toHaveCount(0, {
    timeout: 60_000,
  });
  await page.goto("/ask");
  const field = page.getByLabel(/Your question/i);
  await expect(field).toBeEnabled({ timeout: 60_000 });
  await field.fill("Which districts carry the most group climate risk?");

  const posted = page.waitForRequest(
    (r) => r.url().endsWith("/api/ask") && r.method() === "POST",
  );
  const answered = page.waitForResponse(
    (r) => r.url().endsWith("/api/ask") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^Ask$/i }).click();

  const req = await posted;
  expect(req.headers()["x-sanket-encoding"]).toBe("gzip");
  // Well under Vercel's 4.5 MB function body limit and our 1.5 MB wire cap.
  expect(req.postDataBuffer()!.byteLength).toBeLessThan(1_000_000);

  const res = await answered;
  expect(res.status()).toBe(503);
  expect(((await res.json()) as { error: string }).error).toMatch(/busy/i);
  await expect(page.getByText(/AI assistant busy/i)).toBeVisible();
});

/** E-17 (ADR-083): runs on the keyed server, where the question form renders. */
test("E-17 the header Ask box opens Ask Sanket with the question, unsent", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask about your portfolio" });
  await box.fill("How exposed is Pune?");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/ask$/);
  // The question is in memory, never in the address.
  expect(page.url()).not.toContain("Pune");
  await expect(page.getByLabel(/Your question/i)).toHaveValue(
    "How exposed is Pune?",
    { timeout: 60_000 },
  );
});
