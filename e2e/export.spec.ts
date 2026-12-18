import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import readXlsxFile from "read-excel-file/node";
import { DISCLAIMER, METHODOLOGY_VERSION } from "../src/config";

/**
 * E-08 (TESTING.md §3): the Excel workbook and the board summary PDF carry the methodology
 * version, data mode and disclaimer; the PDF is two A4 pages.
 */
test("E-08 exports: Excel and board summary PDF carry version, mode, disclaimer", async ({
  page,
}) => {
  await page.goto("/export");
  const excel = page.getByRole("button", { name: "Download Excel" });
  await expect(excel).toBeEnabled({ timeout: 60_000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    excel.click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^sanket-\d{4}-\d{2}-\d{2}\.xlsx$/,
  );
  const sheets = await readXlsxFile(await readFile((await download.path())!));
  expect(sheets.map((s) => s.sheet)).toEqual([
    "Metadata",
    "Districts",
    "Segments",
    "Entities",
    "Assumptions",
  ]);
  for (const s of sheets) {
    const cells = s.data.flat().map(String);
    expect(cells).toContain(DISCLAIMER);
    expect(
      cells.some((c) => c.includes(`Methodology ${METHODOLOGY_VERSION}`)),
    ).toBe(true);
    expect(cells.some((c) => c.includes("DEMO · synthetic data"))).toBe(true);
  }

  await page.getByRole("link", { name: "Open the board summary" }).click();
  await expect(page.getByText("Summary ready.")).toBeVisible({
    timeout: 60_000,
  });
  for (const name of [/^Group climate risk/, "Event result"]) {
    const section = page.getByRole("region", { name });
    await expect(section).toContainText(DISCLAIMER);
    await expect(section).toContainText(`Methodology ${METHODOLOGY_VERSION}`);
    await expect(section).toContainText("DEMO · synthetic data");
  }
  await page.emulateMedia({ media: "print" });
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [];
  expect(pages).toHaveLength(2);
});
