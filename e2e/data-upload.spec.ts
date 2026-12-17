import { expect, test, type Request } from "@playwright/test";

/**
 * E-05 + V-09 (TESTING.md §3, §4): download a template → upload it → validation report →
 * YOUR DATA banner → results; no request carries portfolio data. Every request after the
 * upload must be a same-origin GET for the app's own code or public reference data, and
 * none may contain an ID or value from the uploaded file.
 */
test("E-05 / V-09 upload: template → report → YOUR DATA → results, no data leaves", async ({
  page,
}) => {
  await page.goto("/data");
  await expect(page.getByTestId("data-mode")).toContainText("DEMO");

  // Download the loan template through its link (what a user would do).
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /^Loan-level/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("loans_template.csv");
  const template = await (
    await download.createReadStream()
  )
    .toArray()
    .then((chunks) => Buffer.concat(chunks).toString("utf8"));
  // Fill it in: keep the header and the rows, give them our own IDs.
  const filled = template.replaceAll("EXAMPLE-L-", "PORTFOLIO-SECRET-");
  expect(filled).toContain("PORTFOLIO-SECRET-001");

  const fileInput = page.getByLabel(/Choose a file/);
  await expect(fileInput).toBeEnabled({ timeout: 60_000 });

  const after: Request[] = [];
  page.on("request", (r) => after.push(r));

  await fileInput.setInputFiles({
    name: "my_loans.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(filled, "utf8"),
  });
  await expect(
    page.getByRole("heading", { name: "Validation report: my_loans.csv" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Accepted", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /^Add .* rows to my data$/ }).click();
  await page.getByRole("button", { name: /^Use my data/ }).click();
  await expect(page.getByTestId("data-mode")).toContainText("YOUR DATA");

  // Results for the uploaded portfolio.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.getByTestId("data-mode")).toContainText("YOUR DATA");
  await expect(page.getByText("₹").first()).toBeVisible({ timeout: 60_000 });

  // V-09: nothing that left the page carries the file's content.
  const origin = new URL(page.url()).origin;
  for (const r of after) {
    const url = r.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) continue;
    expect(new URL(url).origin, url).toBe(origin);
    expect(r.method(), url).toBe("GET");
    expect(r.postData() ?? "", url).toBe("");
    expect(url).not.toContain("PORTFOLIO-SECRET");
    expect(url).not.toMatch(/\/api\//);
  }

  // Clear my data returns to the demo.
  await page.getByRole("link", { name: "Data", exact: true }).click();
  await page.getByRole("button", { name: "Clear my data" }).click();
  await expect(page.getByTestId("data-mode")).toContainText("DEMO");
});
