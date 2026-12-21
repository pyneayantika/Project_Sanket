import { expect, test } from "@playwright/test";

/** E-17 (ADR-083): the phone layout navigates by section tabs. The Ask box half is in ask.spec.ts. */
test("E-17 phone tab bar reaches a page in another section", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/");

  // No desktop menu on a phone: content comes first, sections sit in the bottom bar.
  await expect(page.getByRole("navigation", { name: "Modules" })).toBeHidden();
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(sections).toBeVisible();

  await sections.getByRole("button", { name: "Prove" }).click();
  await page
    .getByRole("navigation", { name: "Prove pages" })
    .getByRole("link", { name: "Business Case" })
    .click();
  await expect(page).toHaveURL(/\/business-case$/);
  await expect(page.locator("main h1").first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    page.getByRole("navigation", { name: "Prove pages" }),
  ).toBeHidden();
  await context.close();
});
