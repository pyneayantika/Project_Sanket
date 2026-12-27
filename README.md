# Sanket

**Climate risk signals for Indian finance.** MVP prototype · release v0.2.1 · methodology v0.12 · demo data only

Sanket is a district-level climate risk engine for retail-heavy financial groups. It turns heat, extreme rain and cyclone hazard into climate-adjusted credit losses, a forward-looking view of insurance exposure, and group-level correlated risk across lending and insurance, with an event simulator, backtest and business case.

**Live demo:** [sanket-ashen.vercel.app](https://sanket-ashen.vercel.app) (synthetic data; uploads stay in your browser).

> ⚠️ **Illustrative prototype. Coefficients not validated. Not regulatory, credit or investment advice.** Runs on synthetic data; see [Disclaimers](#disclaimers).

![Group overview on the demo data](docs/screenshots/1-overview.png)

## Why

Climate risk in Indian finance arrives through millions of small borrowers and policyholders, district by district. Global tools are built for sovereigns and large corporates, and each entity in a group sees only its own book. Sanket shows the combined picture and turns it into decisions. See [`docs/BRIEF.md`](docs/BRIEF.md).

## What is built

Status as of methodology v0.12. The plan is in [`docs/RELEASE-PLAN.md`](docs/RELEASE-PLAN.md); progress is tracked in [`docs/ROADMAP.md`](docs/ROADMAP.md).

| Module | Status |
|---|---|
| Hazard Map: heat, rain and cyclone by district; baseline, 2030 and 2050 under NGFS-proxy scenarios | Built |
| Entity scorecards: climate-adjusted PD, LGD and ECL overlay for lending; sum insured in Red districts and illustrative AAL for insurance | Built |
| Group Overview: correlated exposure, concentration, hotspots | Built |
| Event Simulator: preset or custom event → group loss, waterfall, suggested actions; compare up to 3 events | Built |
| Assumptions: every coefficient editable, with a sensitivity view | Built |
| Backtest Lab: point-in-time flags on the 2024 heatwave and the Dec 2023 Chennai floods; your own DPD history | Built (method demo on synthetic DPD) |
| Business Case: annual benefit, payback and 3-year ROI; Excel with live formulas | Built |
| Bring-Your-Own-Data: upload a portfolio, processed in your browser only | Built |
| Exports: Excel workbook and a 2-page board summary PDF | Built |
| Scenario Explorer: scenario × horizon matrix, change map, biggest movers | Built |
| Regulatory mapping: RBI, IRDAI, IFRS S2, BRSR and Ind AS 109, with what Sanket does not cover | Built |
| Ask Sanket: plain-language Q&A on aggregated results via a swappable open model; shows the provider, the model and the exact data sent | Built (v0.2; needs an LLM API key on the server, see Quick start) |
| 7-day early warning, NatCat output import, crop insurance exposure | V1 |

## Screenshots

All on the demo data (DEMO · synthetic data in the header); every figure is illustrative. They follow the demo script below, and `node scripts/readme-screenshots.mjs <url>` retakes them from a running production build.

| | |
|---|---|
| ![Hazard map on heat with Jaisalmer selected](docs/screenshots/2-hazard-map.png) **Hazard Map:** heat, with a district's scores and group exposure | ![General insurance scorecard at 2050 hothouse](docs/screenshots/3-insurance-2050.png) **Insurance shift:** sum insured in Red districts, baseline → 2050 hothouse |
| ![Odisha coast cyclone results](docs/screenshots/4-event-simulator.png) **Event:** Odisha coast cyclone, group loss and suggested actions | ![Backtest Lab with the method-demo banner](docs/screenshots/5-backtest-lab.png) **Proof:** Backtest Lab, two methods on the 2024 heatwave (method demo) |
| ![Business Case at conservative assumptions](docs/screenshots/6-business-case.png) **Money:** Business Case, conservative case | |

## Quick start

Needs Node 24 and pnpm 12.29 (`corepack enable` picks the version in `package.json`).

```bash
pnpm install
pnpm dev              # http://localhost:3000
```

No keys or downloads are needed: the hazard scores, boundaries and synthetic portfolio are precomputed in `public/data/` (see [`docs/DATA.md`](docs/DATA.md)). Every page works without keys; only Ask Sanket needs one, and without it the page shows example answers and how to enable it. The Python scripts that rebuild the data live in `pipeline/` ([`pipeline/README.md`](pipeline/README.md)).

**Optional: turn on Ask Sanket.** Copy `.env.example` to `.env.local`, set `GROQ_API_KEY` (Groq is the default; OpenRouter and Gemini are fallbacks, in the order of `LLM_FALLBACK_ORDER`), and restart the server. Keys stay on the server and are never exposed to the browser. Set `NEXT_PUBLIC_DEPLOYMENT=enterprise` to allow only a self-hosted model (`SELFHOSTED_*`).

| Command | What it does |
|---|---|
| `pnpm lint` · `pnpm typecheck` | ESLint and TypeScript |
| `pnpm test` · `pnpm test:coverage` | Unit, golden, property and data-contract tests (coverage gate: engine ≥ 95%, overall ≥ 70%) |
| `pnpm test:perf` | Timing budgets: 100k rows read, checked and scored in < 3 s (median of 3, no coverage) |
| `pnpm test:e2e` | Playwright journeys E-01 to E-06, E-08 to E-14 and E-16, leak check, security headers, axe on every page. Builds a production server first for E-14 and E-16 |
| `pnpm bench` | Engine timings at 10k, 70k and 100k rows |
| `pnpm build` · `pnpm start` | Production build and server |
| `node scripts/lighthouse-gate.mjs <url>` | Lighthouse gate on a running production build (desktop median of 3: Performance ≥ 80, Accessibility ≥ 90) |

## Privacy and security

- **Your data stays in your browser.** Uploaded portfolios and DPD histories are read, checked and scored in Web Workers on the page. Nothing is sent to a server or written to browser storage (unless you choose to share totals with Ask Sanket, below), and reloading the page returns to the demo. A Playwright test plants marker values in an upload and fails if any request, storage or log carries them ([`docs/SECURITY.md`](docs/SECURITY.md)).
- **The browser enforces it.** The Content Security Policy allows connections only to the app's own origin (`connect-src 'self'`).
- **Ask Sanket sends aggregates only.** A question goes to the app's own `/api/ask`, which forwards it to the configured LLM provider with group, entity and district totals, never loan or policy rows. Every answer shows the provider, the model and the exact data sent. With your own uploaded data, nothing is sent until you tick the box to share those aggregates, and the server refuses the request without it.
- **No personal data.** Uploads with personal-data columns (names, mobile numbers, email, PAN, Aadhaar, account numbers, dates of birth, addresses) are refused, and the templates carry no identities.
- The repository and the public deployment hold synthetic data only, with generic entity labels (NBFC, HFC, GI) and no real institution's name or data.

## Demo script (2 minutes)

The five-part narrative from [`docs/BRIEF.md`](docs/BRIEF.md) §9, then the ask. `pnpm demo:video` records a captioned ~85 s version of the tour (ADR-100). Run it on the demo data (DEMO · synthetic data in the header). Every figure is illustrative.

| # | Part | Where | Do | Say |
|---|---|---|---|---|
| 1 | **Problem** | Overview, then Hazard Map | Show the group KPIs and the hotspot table; open the map on heat. | "Each entity sees only its own book. The same districts drive risk in lending and insurance at once." |
| 2 | **Insurance shift** | Entities → GI | Read sum insured in Red districts today, then switch the header to 2050 · hothouse. | "The exposure in high-hazard districts grows on today's book, before any growth." |
| 3 | **Event** | Event Simulator | Run the preset "Odisha coast cyclone". | "One event: group loss across NBFC, HFC and GI, the split by district, and suggested actions." |
| 4 | **Proof** | Backtest Lab | Keep "North India heatwave 2024". Compare the two methods; open the hits / misses map; Export slide. | "Point-in-time: each flag uses only data available on its date. This is a method demo on synthetic DPD (see the banner), not evidence." |
| 5 | **Money** | Business Case | Choose Conservative; walk through the levers; Export Excel. | "Annual benefit, payback and 3-year ROI at conservative assumptions. The workbook has live formulas, so your team can replace every input." |
| 6 | **Ask** | — | — | "Share anonymised district-level DPD history and NatCat outputs by district for a real pilot. The Backtest Lab and Data page take your files in the browser; nothing is uploaded." |

Before the meeting: open each page once so the data is loaded, and keep the header on Baseline for parts 1 and 3 to 5.

## Docs

| Doc | Purpose |
|---|---|
| [PROMPT](PROMPT.md) | Prompts for building with Cursor and Claude Code, including handover |
| [PROGRESS](docs/PROGRESS.md) | Session log and current state |
| [SECURITY](docs/SECURITY.md) | PR and release security / privacy checklist |
| [RELEASE-PLAN](docs/RELEASE-PLAN.md) | MVP, V1, V2, V3 scope and gates |
| [BUSINESS](docs/BUSINESS.md) | Business case in plain words: problem, product, how it works, value for finance, next versions, end goal, how to try it |
| [CASE-STUDY](docs/CASE-STUDY.md) | Portfolio case study: problem, users, decisions, trade-offs, results, what's next |
| [BRIEF](docs/BRIEF.md) | Problem statement, UVP, goals, metrics |
| [PRD](docs/PRD.md) | Modules, user stories, acceptance criteria |
| [METHODOLOGY](docs/METHODOLOGY.md) | Every formula and assumption |
| [DATA](docs/DATA.md) | Sources, schemas, pipeline, data modes |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Stack, structure, reliability, scalability |
| [RULES](docs/RULES.md) | Product, data, engineering and AI rules |
| [TESTING](docs/TESTING.md) | Test strategy, golden tests, E2E |
| [ROADMAP](docs/ROADMAP.md) | Phased task checklist |
| [DECISIONS](docs/DECISIONS.md) | Decision log |
| [GLOSSARY](docs/GLOSSARY.md) | Terms |

## Disclaimers

- **Illustrative prototype. Coefficients not validated. Not regulatory, credit or investment advice.** The same line is on every page and every export.
- **Synthetic data.** The demo portfolio, DPD history and all figures in the screenshots are synthetic. The demo book's geography follows population (GHSL), not any real lender or insurer.
- **Coefficients are assumptions.** Every formula and default is in [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) (v0.12), and every coefficient can be changed on the Assumptions page; the header shows when you do.
- **Insurance figures are illustrative.** AAL and event claims use simple damage ratios, not a catastrophe model: no PML, EP curves or reinsurance. Replace them with your NatCat outputs (V1).
- **The Backtest Lab is a method demo** on synthetic DPD history with a planted climate effect, not evidence of real-world performance. The banner says so whenever the demo history is used.
- **Business Case defaults** come from the METHODOLOGY §13.4 worked example; replace them with your own figures.
- **Regulatory references** on the Regulatory page show what Sanket's outputs are *mapped to* or *support*. They are references, not a regulatory opinion.
- **Ask Sanket answers can be wrong.** The model explains engine results through tool calls; it does not calculate risk. Check its numbers on the Map, Overview and scorecards.

## Data attribution

India Meteorological Department (IMD) gridded rainfall and temperature · World Bank Climate Change Knowledge Portal: Copernicus ERA5 and CMIP6 (CC BY-SA 4.0) · NOAA IBTrACS (public domain) · District boundaries: LGD / Bharatmaps, Government of India, via DataMeet (CC0) · GHSL population 2020, European Commission JRC (CC BY 4.0), for the synthetic demo book · NGFS scenario names (proxies only). Full list with URLs, dates and licences: `public/data/manifest.json`. Open-Meteo (CC BY 4.0) will be credited when the V1 7-day forecast goes live.
