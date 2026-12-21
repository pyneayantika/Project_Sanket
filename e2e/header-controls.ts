import { expect, type Page } from "@playwright/test";

/** The header's segmented controls (ADR-083): a fieldset of radios named by its legend. */
const group = (page: Page, name: "Horizon" | "Scenario") =>
  page.locator("header").getByRole("group", { name });

/** Picks an option by its visible label, as a user would. */
export async function choose(
  page: Page,
  name: "Horizon" | "Scenario",
  label: string,
): Promise<void> {
  await group(page, name).locator("label", { hasText: label }).click();
  await expect(
    group(page, name).getByRole("radio", { name: label }),
  ).toBeChecked();
}

/** Asserts the option currently chosen. */
export async function expectChosen(
  page: Page,
  name: "Horizon" | "Scenario",
  label: string,
  options?: { timeout?: number },
): Promise<void> {
  await expect(
    group(page, name).getByRole("radio", { name: label }),
  ).toBeChecked(options);
}
