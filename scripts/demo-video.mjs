#!/usr/bin/env node
/**
 * Demo video (ADR-100): a scripted 80–90 s tour of Sanket, recorded with Playwright at 1440 × 900
 * with on-screen captions and a visible cursor. No audio. Every shot shows DEMO · synthetic data;
 * the Backtest Lab shot keeps its method-demo banner.
 *
 * Usage: node scripts/demo-video.mjs [base URL]   (default https://sanket-ashen.vercel.app)
 *    or: pnpm demo:video [base URL]
 * Writes .screens/sanket-demo.mp4 (git-ignored). Needs ffmpeg on PATH to trim the off-camera
 * warm-up and encode H.264; without it the raw .webm is kept and its path printed.
 * First run on a new machine: `npx playwright install chromium ffmpeg`. Or set CHROMIUM_PATH to a
 * Chromium binary, or PLAYWRIGHT_MODULE to another Playwright install (a cloud container's
 * pre-installed one, say) whose browser and ffmpeg match it.
 *
 * To change the words or the pacing, edit SCENES below: `caption`, `sub` and `holdMs`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

// PLAYWRIGHT_MODULE: path to another Playwright install whose browsers and ffmpeg are present
// (for example a machine-wide one); default is the project's @playwright/test.
const { chromium } = process.env.PLAYWRIGHT_MODULE
  ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE)
  : await import("@playwright/test");

const base = (process.argv[2] ?? "https://sanket-ashen.vercel.app").replace(
  /\/$/,
  "",
);
const outDir = path.resolve(import.meta.dirname, "../.screens");
const rawDir = path.join(outDir, "demo-raw");
const outFile = path.join(outDir, "sanket-demo.mp4");
const VIEW = { width: 1440, height: 900 };
const LONG = { timeout: 90_000 };
const SCENARIOS_BUSY = /Running the \d+ scenarios|The map appears once/;

/** Words on screen and how long each shot holds. Total ≈ 86 s. */
const SCENES = {
  title: {
    caption: "Sanket",
    sub: "Climate risk signals for Indian finance",
    foot: "District-level climate risk for lending and insurance groups · Demo on synthetic data",
    holdMs: 4200,
  },
  overview: {
    caption: "One command view of group climate exposure",
    sub: "NBFC lending, housing finance and general insurance, scored district by district",
    holdMs: 4200,
  },
  hotspots: {
    caption:
      "Hotspots: where a loss in one entity lands with a loss in another",
    sub: "Correlated group loss, the view a single-entity tool cannot give",
    holdMs: 4800,
  },
  map: {
    caption: "Heat, extreme rain and cyclone hazard for every district",
    sub: "IMD, World Bank CCKP (CMIP6) and NOAA IBTrACS · today, 2030 and 2050",
    holdMs: 4200,
  },
  simulator: {
    caption: "Event Simulator: run a cyclone on today’s book",
    sub: "Odisha coast preset · climate-adjusted PD and LGD, ECL overlay and claims by entity",
    holdMs: 4500,
  },
  chronic: {
    caption: "Back to the chronic view",
    sub: "One click returns every page to long-run climate risk",
    holdMs: 1200,
  },
  scenariosRun: {
    caption: "Scenarios: seven climate pathways run in the browser",
    sub: "Today, 2030 and 2050 under orderly, delayed and hothouse · nothing leaves the device",
    holdMs: 1500,
  },
  scenarios: {
    caption: "Scenarios: how the picture shifts by 2050",
    sub: "NGFS-style pathways: orderly, delayed, hothouse",
    holdMs: 3200,
  },
  backtest: {
    caption: "Backtest Lab: would the flags have come before the stress?",
    sub: "Point-in-time on the 2024 North India heatwave · method demo on synthetic repayment data",
    holdMs: 4600,
  },
  business: {
    caption: "Business case: payback and 3-year ROI",
    sub: "Every lever editable · exports to Excel with live formulas",
    holdMs: 6000,
  },
  alerts: {
    caption: "Next: 7-day early warning (V1)",
    sub: "Forecast → detect → alert → act · portfolio data never leaves the browser",
    holdMs: 4800,
  },
  end: {
    caption: "Sanket",
    sub: "Demo · synthetic data",
    foot: 'Illustrative prototype. Not regulatory, credit or investment advice.<br><span style="color:#5cc9cd">sanket-ashen.vercel.app</span>',
    holdMs: 4200,
  },
};

const card = ({
  caption,
  sub,
  foot,
}) => `<!doctype html><html><body style="margin:0;height:100vh;
display:grid;place-items:center;background:radial-gradient(1200px 700px at 30% 20%,#0f3a40,#04151a 70%);
font-family:Inter,system-ui,sans-serif;color:#e8f4f4"><div style="text-align:center;max-width:1000px">
<div style="font-size:18px;letter-spacing:.22em;text-transform:uppercase;color:#5cc9cd;margin-bottom:22px">${sub}</div>
<div style="font-size:64px;font-weight:700;letter-spacing:-.02em;line-height:1.1">${caption}</div>
<div style="margin-top:28px;font-size:20px;color:#9fb8ba">${foot}</div></div></body></html>`;

rmSync(rawDir, { recursive: true, force: true });
mkdirSync(rawDir, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {},
);
const context = await browser.newContext({
  viewport: VIEW,
  recordVideo: { dir: rawDir, size: VIEW },
});
const page = await context.newPage();
const started = Date.now();
const wait = (ms) => page.waitForTimeout(ms);

/** Caption pill and cursor dot, added once; they survive client-side navigation. */
async function overlay() {
  await page.evaluate(() => {
    if (document.getElementById("demo-cap")) return;
    const style = document.createElement("style");
    style.textContent = `#demo-cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%) translateY(8px);
      z-index:99999;max-width:980px;padding:14px 26px;border-radius:14px;background:rgba(4,21,26,.92);
      border:1px solid #5cc9cd;color:#eef7f7;font:600 22px/1.35 Inter,system-ui,sans-serif;text-align:center;
      box-shadow:0 10px 40px rgba(0,0,0,.5);opacity:0;transition:opacity .35s,transform .35s}
      #demo-cap.on{opacity:1;transform:translateX(-50%)}
      #demo-cap small{display:block;font-weight:500;font-size:15px;color:#9fd8da;margin-top:4px}
      #demo-cur{position:fixed;left:720px;top:450px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
      z-index:100000;pointer-events:none;background:rgba(255,255,255,.9);border:3px solid #5cc9cd;
      box-shadow:0 2px 10px rgba(0,0,0,.5);transition:left .7s ease,top .7s ease,transform .15s}
      #demo-cur.down{transform:scale(.7)}`;
    document.head.appendChild(style);
    for (const id of ["demo-cap", "demo-cur"]) {
      const el = document.createElement("div");
      el.id = id;
      document.body.appendChild(el);
    }
  });
}

async function say({ caption, sub }) {
  await overlay();
  await page.evaluate(
    ([text, small]) => {
      const el = document.getElementById("demo-cap");
      el.classList.remove("on");
      setTimeout(() => {
        el.innerHTML = text + (small ? `<small>${small}</small>` : "");
        el.classList.add("on");
      }, 250);
    },
    [caption, sub],
  );
}

/** Move the cursor dot to the element, press, click. */
async function click(locator) {
  await overlay();
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.evaluate(
    ([x, y]) => {
      const el = document.getElementById("demo-cur");
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    },
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  await wait(800);
  await page.evaluate(() =>
    document.getElementById("demo-cur").classList.add("down"),
  );
  await locator.click();
  await wait(150);
  await page.evaluate(() =>
    document.getElementById("demo-cur").classList.remove("down"),
  );
}

const nav = (name) =>
  click(page.getByRole("navigation").getByRole("link", { name }).first());

/** Title and end cards sit over the running app, so it is never reloaded on camera. */
async function showCard(scene) {
  await page.evaluate((html) => {
    let frame = document.getElementById("demo-card");
    if (!frame) {
      frame = document.createElement("iframe");
      frame.id = "demo-card";
      frame.style.cssText =
        "position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:100001;opacity:0;transition:opacity .5s;background:#04151a";
      document.body.appendChild(frame);
    }
    frame.srcdoc = html;
    requestAnimationFrame(() => (frame.style.opacity = "1"));
  }, card(scene));
  await wait(scene.holdMs);
}

async function hideCard() {
  await page.evaluate(() => {
    const frame = document.getElementById("demo-card");
    if (!frame) return;
    frame.style.opacity = "0";
    setTimeout(() => frame.remove(), 600);
  });
  await wait(500);
}

const scenariosReady = () =>
  page.waitForFunction(
    (source) => !new RegExp(source).test(document.body.innerText),
    SCENARIOS_BUSY.source,
    LONG,
  );

// Off camera: load the app and warm the scenario runs (they stay cached while it is not reloaded).
await page.goto(`${base}/`);
await page.getByTestId("data-mode").waitFor(LONG);
await page.locator("path.leaflet-interactive").first().waitFor(LONG);
await nav(/^Scenarios$/);
await scenariosReady();
await nav(/^Overview$/);
await page.locator("path.leaflet-interactive").first().waitFor(LONG);
await wait(1200);
const trimSeconds = (Date.now() - started) / 1000;

// On camera.
await showCard(SCENES.title);
await hideCard();

await say(SCENES.overview);
await wait(SCENES.overview.holdMs);
await click(
  page
    .getByRole("list", { name: "Hotspot register" })
    .getByRole("button")
    .first(),
);
await say(SCENES.hotspots);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await wait(SCENES.hotspots.holdMs);

await nav(/^Hazard Map$/);
await page.locator("path.leaflet-interactive").first().waitFor(LONG);
await say(SCENES.map);
await wait(3000);
await click(page.getByRole("button", { name: /^2050/ }).first());
await wait(SCENES.map.holdMs);

await nav(/^Event Simulator$/);
await wait(600);
await say(SCENES.simulator);
await click(page.getByRole("button", { name: "Odisha coast cyclone" }));
await wait(1200);
const run = page.getByRole("button", { name: "Run event" });
if (await run.isEnabled().catch(() => false)) await click(run);
await page.waitForFunction(
  () =>
    !/This event is running|Running the event/.test(document.body.innerText),
  null,
  LONG,
);
await wait(SCENES.simulator.holdMs);
await page.mouse.wheel(0, 380);
await wait(2200);
await page.mouse.wheel(0, -380);
await say(SCENES.chronic);
await click(page.getByText("Back to chronic").first());
await wait(SCENES.chronic.holdMs);

await nav(/^Scenarios$/);
await say(SCENES.scenariosRun);
await scenariosReady();
await wait(SCENES.scenariosRun.holdMs);
await say(SCENES.scenarios);
const header = page.locator("header select");
await click(header.nth(0));
await header.nth(0).selectOption("2050");
await wait(900);
await click(header.nth(1));
await header.nth(1).selectOption("hothouse");
await scenariosReady();
await wait(SCENES.scenarios.holdMs);

await nav(/^Backtest Lab$/);
await page.getByText("Backtest ready:").first().waitFor(LONG);
await say(SCENES.backtest);
await wait(SCENES.backtest.holdMs);
await page.mouse.wheel(0, 420);
await wait(4200);

await nav(/^Business Case$/);
await page.getByText("Annual benefit").first().waitFor(LONG);
await say(SCENES.business);
await wait(SCENES.business.holdMs);

await nav(/^Early Warning/);
await wait(600);
await say(SCENES.alerts);
await wait(SCENES.alerts.holdMs);

await showCard(SCENES.end);

const video = page.video();
await context.close();
await browser.close();
const raw = await video.path();

try {
  execFileSync(
    "ffmpeg",
    [
      ...["-v", "error", "-y", "-ss", trimSeconds.toFixed(2), "-i", raw],
      ...["-c:v", "libx264", "-preset", "slow", "-crf", "20"],
      ...["-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart"],
      outFile,
    ],
    { stdio: "inherit" },
  );
  rmSync(rawDir, { recursive: true, force: true });
  const seconds = execFileSync("ffprobe", [
    ...["-v", "error", "-show_entries", "format=duration"],
    ...["-of", "csv=p=0", outFile],
  ])
    .toString()
    .trim();
  console.log(
    `wrote ${path.relative(process.cwd(), outFile)} (${Number(seconds).toFixed(1)} s)`,
  );
} catch {
  const kept = path.join(outDir, "sanket-demo.webm");
  renameSync(raw, kept);
  rmSync(rawDir, { recursive: true, force: true });
  console.log(
    `ffmpeg not found: kept ${path.relative(process.cwd(), kept)}; trim the first ${trimSeconds.toFixed(1)} s (warm-up) when editing.`,
  );
}
