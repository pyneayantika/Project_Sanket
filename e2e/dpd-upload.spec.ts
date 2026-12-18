import { expect, test } from "@playwright/test";
import { BACKTEST_TEXT, DATA_FILES } from "../src/config";
import { leakChecker } from "./leak-check";

/**
 * E-13 (TESTING.md §3, V-09 rule): upload a DPD history in the template's format → YOUR DATA
 * banner → the backtest runs on it → nothing with the data leaves the page or is stored.
 *
 * The file has the template's header and the demo history's rows, with every exposure set to a
 * marker value, so any row that leaves the page is detectable.
 */
const AMOUNT_MARKER = "8765432";
const { recordLeaks, storageProblems } = leakChecker([AMOUNT_MARKER]);

test("E-13 DPD upload: YOUR DATA, the backtest runs, nothing leaves the page", async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(240_000);
  const template = await (
    await request.get(`${DATA_FILES.templates}/dpd_history_template.csv`)
  ).text();
  const header = template.trim().split(/\r?\n/)[0]!;
  const cols = header.split(",");
  const demo = (await (await request.get(DATA_FILES.demoDpd)).text())
    .trim()
    .split(/\r?\n/);
  const demoCols = demo[0]!.split(",");
  const exposure = cols.indexOf("exposure_inr");
  expect(exposure, "the template has an exposure column").toBeGreaterThan(-1);
  const rows = demo.slice(1).map((line) => {
    const cells = line.split(",");
    return cols
      .map((c, i) =>
        i === exposure ? AMOUNT_MARKER : cells[demoCols.indexOf(c)],
      )
      .join(",");
  });
  const csv = [header, ...rows].join("\n");
  expect(csv).toContain(AMOUNT_MARKER);

  await page.goto("/backtest");
  const input = page.getByLabel(/Choose a file/);
  await expect(input).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByRole("note", { name: "Method demo" })).toBeVisible();
  const origin = new URL(page.url()).origin;

  // From here on, record everything that could leave the page.
  const { problems, seen } = recordLeaks(page, context, origin);

  await input.setInputFiles({
    name: "my_dpd.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const check = page.getByRole("button", { name: "Check the rows" });
  const use = page.getByRole("button", { name: /^Use this DPD history/ });
  await expect(check.or(use)).toBeVisible({ timeout: 60_000 });
  if (await check.isVisible()) await check.click();
  await expect(use).toBeVisible({ timeout: 60_000 });
  await use.click();

  // YOUR DATA in the Lab, and the backtest runs on it.
  const notice = page.getByRole("note", { name: "Your data" });
  await expect(notice).toContainText(BACKTEST_TEXT.yourDataBanner);
  await expect(page.getByRole("note", { name: "Method demo" })).toHaveCount(0);
  await expect(page.getByText(/^Backtest ready:/)).toBeAttached({
    timeout: 120_000,
  });
  await expect(
    page.getByRole("table", { name: /Backtest metrics/ }),
  ).toBeVisible();
  await expect(page.getByText(/YOUR DATA from my_dpd\.csv/)).toBeVisible();

  // The slide and the Business Case read the same run, still in memory.
  await page.getByRole("link", { name: "Export slide" }).click();
  await expect(
    page.getByText("Ready to print: one landscape page."),
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByRole("note", { name: "Your data" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Modules" })
    .getByRole("link", { name: /^Business Case/ })
    .click();
  await expect(
    page.getByRole("switch", { name: BACKTEST_TEXT_SWITCH }),
  ).toBeEnabled({ timeout: 120_000 });
  await page.waitForTimeout(1000);

  expect(
    seen.requests,
    "the recorder saw the in-app navigation",
  ).toBeGreaterThan(0);
  expect(problems).toEqual([]);
  expect(await storageProblems(page, context)).toEqual([]);

  // Never persisted: a reload is back on the demo DPD history.
  await page.goto("/backtest");
  await expect(page.getByRole("note", { name: "Method demo" })).toBeVisible({
    timeout: 60_000,
  });
});

const BACKTEST_TEXT_SWITCH = "Use the Backtest Lab's measured hit rate";
