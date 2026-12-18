import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { NAV_ITEMS } from "../src/components/layout/nav";

/**
 * V-09 (TESTING.md §4, SECURITY.md §1, ROADMAP 3.7): with an uploaded portfolio in use,
 * visit every page and re-run the engine; no request, websocket frame, console message,
 * cookie or browser store may carry anything from the upload, and nothing survives a reload.
 *
 * The upload is the three templates with every ID replaced by a marker and every amount
 * set to a marker value, so a leak of any row (ID or number) is detectable.
 */
const ID_MARKER = "LEAKCHECK";
const AMOUNT_MARKER = "9876543";
const MARKERS = [ID_MARKER, AMOUNT_MARKER];

const ID_COLUMNS = ["loan_id", "policy_id"];
const AMOUNT_COLUMNS = ["ead_inr", "sum_insured_inr", "exposure_inr"];

async function markedTemplate(
  request: APIRequestContext,
  file: string,
): Promise<string> {
  const text = await (await request.get(`/data/templates/${file}`)).text();
  const [header, ...rows] = text.trim().split(/\r?\n/);
  const cols = header.split(",");
  const marked = rows.map((row, i) =>
    row
      .split(",")
      .map((cell, c) =>
        ID_COLUMNS.includes(cols[c])
          ? `${ID_MARKER}-${file.slice(0, 1).toUpperCase()}-${i + 1}`
          : AMOUNT_COLUMNS.includes(cols[c])
            ? AMOUNT_MARKER
            : cell,
      )
      .join(","),
  );
  return [header, ...marked].join("\n");
}

const leaks = (text: string) => MARKERS.filter((m) => text.includes(m));

async function upload(page: Page, name: string, csv: string) {
  await page
    .getByLabel(/(Choose a file|Add another file)/)
    .setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(
    page.getByRole("heading", { name: `Validation report: ${name}` }),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Add .* rows to my data$/ }).click();
}

/** Records every request, websocket frame and console message that carries a marker. */
function recordLeaks(page: Page, context: BrowserContext, origin: string) {
  const problems: string[] = [];
  const seen = { requests: 0 };
  context.on("request", (r) => {
    seen.requests += 1;
    const url = r.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    const where = `${r.method()} ${url}`;
    if (new URL(url).origin !== origin) problems.push(`off-site: ${where}`);
    if (!["GET", "HEAD"].includes(r.method()))
      problems.push(`not a read: ${where}`);
    if (r.postData()) problems.push(`has a body: ${where}`);
    const found = leaks(url + JSON.stringify(r.headers()));
    if (found.length) problems.push(`${found} in ${where}`);
  });
  page.on("websocket", (ws) =>
    ws.on("framesent", (f) => {
      const found = leaks(String(f.payload));
      if (found.length) problems.push(`${found} in websocket ${ws.url()}`);
    }),
  );
  page.on("console", (m) => {
    const found = leaks(m.text());
    if (found.length) problems.push(`${found} in console: ${m.text()}`);
  });
  return { problems, seen };
}

/** What the browser has stored for this origin; anything with a marker is a leak. */
async function storageProblems(page: Page, context: BrowserContext) {
  const stored = await page.evaluate(async () => ({
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
    idb: indexedDB.databases
      ? (await indexedDB.databases()).map((d) => d.name ?? "")
      : [],
    caches: "caches" in self ? await caches.keys() : [],
  }));
  const problems: string[] = [];
  if (leaks(stored.local).length) problems.push("localStorage");
  if (leaks(stored.session).length) problems.push("sessionStorage");
  if (stored.idb.length) problems.push(`IndexedDB: ${stored.idb}`);
  if (stored.caches.length) problems.push(`Cache Storage: ${stored.caches}`);
  if (leaks(JSON.stringify(await context.cookies())).length)
    problems.push("cookies");
  return problems;
}

test("V-09 no portfolio data leaves the page or is stored", async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(180_000);
  const files = {
    "my_loans.csv": await markedTemplate(request, "loans_template.csv"),
    "my_policies.csv": await markedTemplate(request, "policies_template.csv"),
    "my_aggregated.csv": await markedTemplate(
      request,
      "aggregated_template.csv",
    ),
  };
  for (const csv of Object.values(files))
    expect(csv, "the test file itself carries the markers").toContain(
      AMOUNT_MARKER,
    );

  await page.goto("/data");
  await expect(page.getByLabel(/Choose a file/)).toBeEnabled({
    timeout: 60_000,
  });
  const origin = new URL(page.url()).origin;

  // From here on, record everything that could leave the page.
  const { problems, seen } = recordLeaks(page, context, origin);

  for (const [name, csv] of Object.entries(files))
    await upload(page, name, csv);
  await page.getByRole("button", { name: /^Use my data/ }).click();
  const mode = page.getByTestId("data-mode");
  await expect(mode).toContainText("YOUR DATA");

  // Every page in the navigation, reached in-app so the data stays in memory.
  const visit = async (label: string) => {
    await page
      .getByRole("navigation", { name: "Modules" })
      .getByRole("link", { name: new RegExp(`^${label}`) })
      .click();
    await expect(page.locator("main h1").first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(mode).toContainText("YOUR DATA");
    await page.waitForTimeout(500);
  };
  for (const item of NAV_ITEMS) await visit(item.label);

  // Re-run the engine under other settings.
  await page.getByLabel("Horizon").selectOption("2050");
  await page.getByLabel("Scenario").selectOption("hothouse");
  for (const label of ["Overview", "Entities", "Hazard Map", "Assumptions"])
    await visit(label);
  await page.getByRole("button", { name: /Run ±50% on all β/ }).click();
  await page.waitForTimeout(3000);

  expect(
    seen.requests,
    "the recorder saw the in-app navigation",
  ).toBeGreaterThan(0);
  expect(problems).toEqual([]);

  // Nothing stored in the browser.
  expect(await storageProblems(page, context)).toEqual([]);

  // Never persisted: a reload is back on the demo.
  await page.reload();
  await expect(mode).toContainText("DEMO", { timeout: 60_000 });
});

test("V-09 self-check: the recorder catches a planted leak", async ({
  page,
  context,
}) => {
  await page.goto("/data");
  const origin = new URL(page.url()).origin;
  const { problems } = recordLeaks(page, context, origin);
  await page.evaluate(
    async ([id, amount]) => {
      await fetch(`/data/manifest.json?row=${id}-L-1`);
      navigator.sendBeacon("/data/manifest.json", amount);
      console.log(`row ${id}-L-2`);
      localStorage.setItem("portfolio", `${id}-L-3`);
      indexedDB.open("portfolio");
    },
    [ID_MARKER, AMOUNT_MARKER],
  );
  await expect
    .poll(() => problems.length, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(4);
  expect(problems.join("\n")).toMatch(/LEAKCHECK in GET .*manifest/);
  expect(problems.join("\n")).toMatch(/not a read: POST/);
  expect(problems.join("\n")).toMatch(/has a body: POST/);
  expect(problems.join("\n")).toMatch(/in console/);
  await expect
    .poll(() => storageProblems(page, context))
    .toEqual(["localStorage", "IndexedDB: portfolio"]);
});
