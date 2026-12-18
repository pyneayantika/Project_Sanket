#!/usr/bin/env node
/**
 * README screenshots (ROADMAP 4.7, ADR-074): one per step of the 2-minute demo script, taken
 * from a running production build on the demo data (DEMO · synthetic data in every shot).
 *
 * Usage: node scripts/readme-screenshots.mjs [base URL]   (default http://127.0.0.1:3000)
 * Writes docs/screenshots/*.png at 1350 × 940 (Lighthouse's desktop window). Set
 * CHROMIUM_PATH to use a particular Chromium.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const out = path.resolve(import.meta.dirname, "../docs/screenshots");
mkdirSync(out, { recursive: true });

const LONG = { timeout: 120_000 };

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {},
);
const page = await browser.newPage({ viewport: { width: 1350, height: 940 } });

async function shot(name, url, prepare) {
  await page.goto(base + url);
  await page.getByTestId("data-mode").waitFor(LONG);
  await prepare();
  // Let charts and map tiles settle.
  await page.waitForTimeout(800);
  const file = path.join(out, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}

// 1 Problem: group KPIs and hotspots.
await shot("1-overview", "/", async () => {
  await page.getByText("Group exposure").waitFor(LONG);
});

// 1 Problem: the hazard map on heat, a district open.
await shot("2-hazard-map", "/map", async () => {
  await page
    .locator("path.leaflet-interactive")
    .first()
    .waitFor({ state: "attached", ...LONG });
  await page
    .getByRole("group", { name: "Peril" })
    .getByText("Heat", { exact: true })
    .click();
  await page
    .getByRole("region", { name: "Table view" })
    .getByRole("button", { name: "Jaisalmer", exact: true })
    .click();
});

// 2 Insurance shift: General insurance at 2050 · hothouse.
await shot("3-insurance-2050", "/entities", async () => {
  await page.getByLabel("Horizon").selectOption("2050");
  await page.getByLabel("Scenario").selectOption("hothouse");
  await page.getByRole("tab", { name: "General insurance" }).click();
  await page
    .getByRole("tabpanel")
    .getByText(/sum insured/i)
    .first()
    .waitFor(LONG);
});

// 3 Event: Odisha coast cyclone results.
await shot("4-event-simulator", "/simulator", async () => {
  await page.getByLabel("Horizon").selectOption("baseline");
  await page.getByRole("button", { name: "Odisha coast cyclone" }).click(LONG);
  await page.getByRole("button", { name: "Run event" }).click();
  const results = page.getByRole("region", {
    name: "Odisha coast cyclone: results",
  });
  await results.waitFor(LONG);
  // Results heading just under the sticky header, KPIs and actions in view.
  await results.evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140);
  });
});

// 4 Proof: Backtest Lab on the 2024 heatwave, with the method-demo banner.
await shot("5-backtest-lab", "/backtest", async () => {
  await page
    .getByText("Backtest ready:")
    .first()
    .waitFor({ state: "attached", ...LONG });
});

// 5 Money: Business Case at conservative assumptions.
await shot("6-business-case", "/business-case", async () => {
  await page
    .getByRole("radiogroup", { name: "Case" })
    .locator("label", { hasText: /^Conservative/ })
    .click();
  await page.getByText("Annual benefit").first().waitFor(LONG);
});

await browser.close();
