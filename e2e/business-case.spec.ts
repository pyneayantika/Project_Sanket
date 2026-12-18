import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import {
  BUSINESS_CASE_CASE_LABELS,
  BUSINESS_CASE_EXAMPLE,
  DISCLAIMER,
  METHODOLOGY_VERSION,
  RUPEES_PER_CRORE,
} from "../src/config";
import type { BusinessCaseCase } from "../src/engine/business-case";
import { formatCrore } from "../src/lib/format";
import type { SheetTable } from "../src/lib/export/workbook";
import { Workbook } from "../src/lib/export/__tests__/formula-eval";
import { readWorkbook } from "./xlsx-reader";

/**
 * E-12 (TESTING.md §3): Business Case → switch Conservative / Base / Optimistic → export Excel.
 * The downloaded file is read back with its formulas; Calculations must hold formulas. The
 * file's own formulas are then evaluated: with the engine's ΔECL they give the page's figure,
 * and with ΔECL set to the §13.4 example (₹20 crore) they give R-01 to R-03.
 */
const R = {
  conservative: { benefit: 5.25, roi: 13.318182 },
  base: { benefit: 10.5, net: 10.3, payback: 0.582524, roi: 27.636364 },
  optimistic: { benefit: 15.75 },
} as const;

/** A Summary value by its label, evaluated from the file's formulas. */
function summaryValue(sheets: SheetTable[], label: RegExp) {
  const s = sheets.find((x) => x.name === "Summary")!;
  const i = s.rows.findIndex((r) => label.test(String(r[0])));
  expect(i, `Summary row ${label}`).toBeGreaterThanOrEqual(0);
  return new Workbook(sheets).value("Summary", `B${i + 2}`);
}

test("E-12 Business Case: each case exports live formulas that give R-01 to R-03", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto("/business-case");
  const benefitKpi = page
    .locator("dt", { hasText: /^Annual benefit$/ })
    .locator("..");
  await expect(benefitKpi).toContainText("₹", { timeout: 120_000 });

  for (const c of [
    "conservative",
    "base",
    "optimistic",
  ] as BusinessCaseCase[]) {
    await page
      .getByRole("radiogroup", { name: "Case" })
      .locator("label", {
        hasText: new RegExp(`^${BUSINESS_CASE_CASE_LABELS[c]} \\(`),
      })
      .click();
    await expect(
      page.getByRole("radio", {
        name: new RegExp(`^${BUSINESS_CASE_CASE_LABELS[c]} \\(`),
      }),
    ).toBeChecked();
    const shown = (await benefitKpi.locator("dd").first().innerText()).trim();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export Excel" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
      /^sanket-business-case-\d{4}-\d{2}-\d{2}\.xlsx$/,
    );
    const sheets = readWorkbook(await readFile((await download.path())!));
    expect(sheets.map((s) => s.name)).toEqual([
      "Summary",
      "Inputs",
      "Calculations",
    ]);

    // Formulas in the Calculations sheet (every step) and in the Summary.
    const calc = sheets.find((s) => s.name === "Calculations")!;
    const steps = calc.rows.filter(
      (r) => /\S/.test(String(r[0] ?? "")) && r[1] !== null,
    );
    const formulas = steps.filter(
      (r) => typeof r[1] === "object" && r[1] !== null && "formula" in r[1],
    );
    expect(formulas.length).toBeGreaterThanOrEqual(19);
    expect(JSON.stringify(formulas)).toContain("SUM(B5:B9)");
    expect(JSON.stringify(formulas)).toContain("Inputs!C");

    // Disclaimer and stamp on every sheet.
    for (const s of sheets) {
      const text = s.rows.flat().map(String);
      expect(text, s.name).toContain(DISCLAIMER);
      expect(
        text.some((t) => t.includes(`Methodology ${METHODOLOGY_VERSION}`)),
      ).toBe(true);
    }

    // With the engine's ΔECL, the file gives the figure on the page.
    expect(summaryValue(sheets, /^Case$/)).toBe(c);
    const fileBenefit = summaryValue(sheets, /^Annual benefit/) as number;
    expect(formatCrore(fileBenefit * RUPEES_PER_CRORE)).toBe(shown);

    // With the §13.4 ΔECL (₹20 crore), R-01 to R-03.
    const inputs = sheets.find((s) => s.name === "Inputs")!;
    const delta = inputs.rows.find((r) => r[4] === "from engine")!;
    delta[2] = BUSINESS_CASE_EXAMPLE.climateCreditCostInr / RUPEES_PER_CRORE;
    const r = R[c];
    expect(summaryValue(sheets, /^Annual benefit/)).toBeCloseTo(r.benefit, 9);
    if ("roi" in r)
      expect(summaryValue(sheets, /^3-year ROI/)).toBeCloseTo(r.roi, 6);
    if ("net" in r) {
      expect(summaryValue(sheets, /^Net annual benefit/)).toBeCloseTo(r.net, 9);
      expect(summaryValue(sheets, /^Payback/)).toBeCloseTo(r.payback, 6);
    }
  }
});
