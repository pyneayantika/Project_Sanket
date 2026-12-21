# Sanket: Testing Strategy

> Goal: every number is correct, reproducible and explainable; every flow works on a bad day.

---

## 1. Test pyramid

| Level | Tool | Scope | Runs |
|---|---|---|---|
| Unit | Vitest | Engine functions, formatters, validators, column mapper | Every commit (CI) |
| Golden | Vitest | Worked examples from METHODOLOGY.md §10 | Every commit |
| Property | Vitest + fast-check | Monotonicity, bounds, additivity | Every commit |
| Data contract | Vitest + Zod | `public/data/*` files match schemas and QA rules | Every commit |
| Pipeline QA | pytest / notebook asserts | Hazard outputs, synthetic generator determinism | Whenever data regenerates |
| Component | Testing Library | KPI cards, tables, upload wizard, assumptions editor | Every commit |
| E2E | Playwright | Critical user journeys (§5) | Every PR and every push to main (from 4.6) |
| Performance | Vitest (budget test) + Vitest bench + Playwright trace | Scoring speed (100k rows < 3 s, `engine.perf.test.ts`, every commit); timings (`pnpm bench`); first load | Budget: every commit · bench and trace: weekly / before release |
| Accessibility | axe (Playwright, every page) + Lighthouse | WCAG 2.1 AA basics | axe: every PR and push to main · Lighthouse gate: push to main |

Coverage target: **engine ≥ 95% lines and branches**; overall ≥ 70%. Enforced by the thresholds in `vitest.config.mts`, measured over every file in `src/` (`pnpm test:coverage` fails below them; ADR-042).

`src/engine/__tests__/test-integrity.test.ts` fails if a G-xx or P-xx ID in §2 or §3 is not named by an engine test, or if any test file skips, focuses or parks a test.

---

## 2. Golden tests (must match to 6 decimal places, in ₹ crore)

| ID | Case | Expected |
|---|---|---|
| G-01 | MSME, cyclone event, H=85, EAD 50 cr, PD 3%, LGD 60%, β 0.9 | PD_climate = 0.05295; ECL_climate = 1.5885; ΔECL = 0.6885 |
| G-02 | Home loan, cyclone event, H=85, EAD 80 cr, PD 1%, LGD 25%, β 0.4, γ 0.12, not insured | PD_climate = 0.0134; LGD_climate = 0.352; ECL_climate = 0.377344; ΔECL = 0.177344 |
| G-03 | Property, cyclone event, H=85 (Red), SI 50 cr | Claims = 4.0 |
| G-04 | Group event loss (G-01 + G-02 + G-03) | 4.865844 |
| G-05 | Same as G-02 but collateral insured | LGD_climate = 0.301; ΔECL = 80 × 0.0134 × 0.301 − 0.2 = 0.122672 |
| G-06 | MSME, PD 3%, chronic mode, all perils H=100 | U = 1 + 0.8 + 0.6 + 0.9 = 3.3 → capped at 3.0; PD = 0.09 |
| G-07 | PD_base 0.5, U = 3.0 | PD_climate capped at 0.99 |
| G-08 | Any segment, all H = 0 | PD_climate = PD_base; ΔECL = 0 |
| G-09 | Property, rain event, H=55 (Amber), SI 10 cr | Claims = 0.10 |
| G-10 | Motor, cyclone event, H=35 | Claims = 0 (below Amber) |
| G-11 | G-04 loans and policy placed in Puri, event = "Odisha coast cyclone" preset (cyclone 85, footprint from the preset on the real hazard file) | 4.865844 (PRD M5 "demo preset reproduces golden example"; `src/lib/event.test.ts`) |

### 2.0 Insurance exposure golden tests

Fixture: 4 districts with property SI 10, 20, 30, 40 cr; baseline CRS 80, 60, 50, 20; 2050 hothouse CRS 85, 75, 72, 30.

| ID | Expected |
|---|---|
| I-01 | SI_Red(baseline) = 10 |
| I-02 | SI_Red(2050 hothouse) = 10 + 20 + 30 = 60 |
| I-03 | ΔSI_Red = 50; ΔSI_Red_pct = 0.5 |
| I-04 | Claims and AAL outputs carry `illustrative: true` unless NatCat import present |

### 2.1 Backtest golden tests

Fixture: 100 districts; 20 stressed; 25 flagged, of which 15 stressed; lead times of TP districts include a set whose median is 4 weeks.

| ID | Expected |
|---|---|
| B-01 | TP 15, FP 10, FN 5, TN 70 |
| B-02 | Recall = 0.75; precision = 0.60 |
| B-03 | Lift = 0.60 / (5 / 75) = 9.0 |
| B-04 | Median lead time = 4 weeks; negative lead times floored to 0 |
| B-05 | No unflagged districts → lift "n/a" (no division error) |
| B-06 | Headline sentence renders "75% … 4 weeks … precision 60% … lift 9.0×" |

### 2.2 Business case golden tests

| ID | Case | Expected (₹ cr) |
|---|---|---|
| R-01 | METHODOLOGY.md §13.4, Base | AnnualBenefit 10.5; NetAnnual 10.3; Payback 0.582524 months; ROI_3yr 27.636364 |
| R-02 | Same, Conservative | AnnualBenefit 5.25; ROI_3yr = (15.75 − 1.1) / 1.1 = 13.318182 |
| R-03 | Same, Optimistic | AnnualBenefit 15.75 |
| R-04 | All levers off | AnnualBenefit 0; payback "n/a" |
| R-05 | CurrentBlanketBuffer < ΔECL | B3 = 0 (never negative) |
| R-06 | Backtest link on, recall 0.75 | PreventableShare unchanged (0.20); recall 1.0 → 0.266667; cap at 0.50 |
| R-07 | Backtest link with demo-data recall, or with chronic-method recall | Link unavailable; PreventableShare stays 0.20; B1 still = ΔECL × 0.20 (A-30) |

R-01 to R-07 are in `src/engine/__tests__/business-case.golden.test.ts`, built from the §13.4 worked example in rupees (`business-case-fixture.ts`). Unit and property tests (link states, team-time costs, cumulative series, case multiplier scales benefits and never costs, levers never negative) are in `business-case.test.ts`. The integrity check also requires every R ID (ADR-068). The Business Case Excel formulas are checked in `src/lib/export/business-case-workbook.test.ts`: a test-only evaluator runs the exported formula strings and must give R-01 to R-03, and must match `businessCase()` for random inputs (ADR-070). E-12 drives the same export end to end (4.5.9).

### 2.3 Leakage tests (point-in-time)

| ID | Test |
|---|---|
| L-01 | Backtest loader given `as_of` date never passes a hazard record dated after `as_of` to the engine (property test over random dates) |
| L-02 | Chronic flag method uses only 1991–2020 climatology |
| L-03 | Changing post-flag hazard data does not change any flag |

B-01 to B-06 are in `src/engine/__tests__/backtest.golden.test.ts`. They run DPD rows through `evaluateBacktest`, not only the metrics function. L-01 to L-03 are fast-check properties in `backtest.leakage.test.ts`. The CI integrity check (`test-integrity.test.ts`) requires every B and L ID to be named by an engine test (ADR-065).

---

## 3. Property-based tests

| ID | Property |
|---|---|
| P-01 | PD_climate is non-decreasing in every H_p and every β_p |
| P-02 | 0 ≤ PD_climate ≤ max(0.99, PD_base) (floor A-22, v0.6); 0 ≤ LGD_climate ≤ 1; 0 ≤ scores ≤ 100 |
| P-03 | ΔECL ≥ 0 for every loan |
| P-04 | Σ district results = Σ segment results = Σ entity results = group total (within 1e-6) |
| P-05 | Engine is deterministic: same input twice → deep-equal output |
| P-06 | Scaling all EAD by k scales all ECL figures by k |
| P-07 | Unsecured segments: LGD_climate = LGD_base |
| P-08 | Event mode: districts outside footprint have ΔECL = 0 and claims = 0 |
| P-09 | Loan-level input and its aggregated equivalent give the same district totals (within 1e-6), for loans that share LGD and collateral flags with no cap binding (ADR-039) |
| P-10 | Peril contributions add up to the composite score (segment) and to the group district score (district, exposures 0 or ≥ ₹0.01); shares in [0, 1] sum to 1; drivers largest first (A-25, ADR-040) |

Each property runs at function level (credit, insurance, hazard, aggregate, explain tests) and P-02 to P-06 and P-08 also at engine level, on random portfolios through `runEngine` (`engine.property.test.ts`, ADR-042).

Contract: `src/config/regulatory-map.test.ts` keeps the regulatory config equal to METHODOLOGY §15 (sources, rows, not-covered items), allows only the issuers' https sites as links, and rejects compliance or validation wording (ADR-076).

Outside the engine, `src/lib/scenario-explorer.test.ts` also checks a property: the Scenario Explorer's change bin never goes down as the score change goes up (ADR-075).

---

## 4. Upload and validation tests

| ID | Input | Expected |
|---|---|---|
| V-01 | Valid loan template | All rows accepted |
| V-02 | `pd_base` column with every value in [0, 100] and one above 1 (e.g. PD given as 3) | Whole column read as percentages: 3 → 0.03, warning names the column |
| V-10 | `lgd_base` column of percentages (e.g. 45, 65) or mixed (0.45, 65) | Whole column divided by 100 with warning (0.45 → 0.0045) |
| V-11 | `dpd30_rate` column with a value above 100 or below 0 (e.g. 2 and 150) | No conversion; every value outside [0, 1] rejects its row |
| V-12 | DPD history with fewer than 13 months, or no month with the same month a year earlier | Rejected with a clear message: no year-on-year comparison possible |
| V-13 | DPD history of 13–23 months | Runs with a warning; only months with a same-month-last-year value evaluated; count reported |
| V-14 | DPD history of 24 months | Runs without warning; 12 months evaluated |
| V-15 | `secured = true` for `NBFC_MSME` (no γ) | No LGD haircut; warning "no collateral haircut defined for this segment" |
| V-03 | Negative EAD | Row rejected, reason shown |
| V-04 | Unknown district name | Suggest closest match; row held until confirmed |
| V-05 | Column `PAN` or `customer_name` present | Upload blocked with privacy message |
| V-06 | Unknown segment | Row rejected, allowed values listed |
| V-07 | Empty file / wrong format | Friendly error, no crash |
| V-08 | 100k-row file | Parsed and scored < 3 s; UI stays responsive (scoring part, in the worker, covered by `engine.perf.test.ts` since 2.9; parsing added with 3.6). Runs in `pnpm test:perf`: no coverage, one file at a time, median of 3 after a warm-up (ADR-078) |
| V-09 | Network monitor during BYOD scoring | **Zero** requests containing portfolio data (Playwright request interception): `e2e/network-leak.spec.ts` uploads loans, policies and aggregated files carrying marker IDs and amounts, visits every page and re-runs the engine; every request same-origin GET without a body and free of markers, no marker in websocket frames or the console, no browser storage, DEMO after reload; a self-check plants leaks and expects them caught. Static guard: `src/security/privacy-surface.test.ts` |

---

## 5. End-to-end journeys (Playwright)

| ID | Journey | Pass condition |
|---|---|---|
| E-01 | Open app → Overview shows demo KPIs, DEMO banner, methodology version | All visible within 3 s |
| E-02 | Hazard Map → toggle perils → click a district → side panel | Values match `hazard_scores` file |
| E-03 | **Event Simulator demo:** preset "Odisha coast cyclone" → group loss + waterfall + actions | Numbers match engine; actions listed |
| E-04 | Assumptions: change MSME β heat → badge appears → ΔECL changes → reset restores | Consistent |
| E-05 | Data: download template → upload valid file → validation report → YOUR DATA banner → results | Works; no network leak (V-09) |
| E-06 | Scenario: switch to 2050 hothouse → map and KPIs update | Values change in expected direction |
| E-07 | Early Warning with API mocked down → cached snapshot + warning | No blank page |
| E-08 | Export PDF and Excel → files contain version, mode, disclaimer | Present |
| E-09 | Ask Sanket with no API key → graceful unavailable state | No error page; dev server with every LLM key empty (ADR-079) |
| E-10 | Keyboard-only navigation through main pages | All interactive elements reachable |
| E-11 | Backtest Lab: preset "North India heatwave 2024" → metrics, map, headline, method-demo banner → export slide | Matches engine; banner present |
| E-12 | Business Case: switch Conservative / Base / Optimistic → export Excel → formulas present in calculations sheet | Values match R-01 to R-03 |
| E-14 | Ask Sanket with first provider mocked to return 429 → answer comes from next provider; UI shows provider used | Fallback works; own production server with a fake key, project `chromium-llm-key` (ADR-079) |
| E-15 | Enterprise flag set + external provider configured → adapter refuses external call | Only `selfhosted` allowed; `src/app/api/ask/route.test.ts` |
| E-16 | Ask Sanket with the real demo context, not mocked, on the keyed server | Request is gzip and under 1 MB; guards pass; the fake key gives 503 "busy" shown on the page (ADR-081) |
| E-17 | Phone tab bar, and the header Ask box (keyed server) | On a 390 px screen the desktop menu is hidden and a section tab opens its pages; the Ask box opens Ask Sanket with the question filled in, not in the URL and not sent (ADR-083) |
| E-13 | Upload DPD history template → YOUR DATA banner → backtest runs → zero network requests with data | Passes V-09 rule |

E-06 (5.3): `e2e/scenario-switch.spec.ts` switches the header from Baseline to 2050 · Hothouse on the Overview. The KPIs must equal `runEngine` run in the test process on the served files, at both points. The served data must move in the expected direction (exposure unchanged; group score, climate loss and Red districts up), so the test checks a real change. On the Hazard Map, reached through the sidebar, the header choice stays, and the count of district shapes per fill colour must equal the hazard file's bands for the boundaries, before and after switching back and forth. Barmer's panel shows its higher 2050 heat score. A mutation that pins the map to baseline makes it fail.

E-11 to E-13 (4.5.9, ADR-071):
- `e2e/backtest-lab.spec.ts` (E-11) runs `runBacktest` in the test process on the files the server serves. The page and the slide must show the same headlines and metric values. It also checks the method-demo banner and the map legend, and that the slide PDF is one landscape page.
- `e2e/business-case.spec.ts` (E-12) reads each downloaded workbook back with its formulas (`e2e/xlsx-reader.ts`, Node zlib only) and evaluates them with the unit-test evaluator. With the engine's ΔECL they must give the page's figure; with ΔECL set to ₹20 crore they must give R-01 to R-03.
- `e2e/dpd-upload.spec.ts` (E-13) uses the V-09 recorder (`e2e/leak-check.ts`, shared with V-09). The upload has the template's header and the demo rows, with marker exposures.

README contract (4.7, ADR-074): `src/config/readme.contract.test.ts` checks that the README has the exact disclaimer and every data credit, that its images exist, and that it never says "compliant" or "validated".

E-01 to E-03, axe and Lighthouse (4.6, ADR-073):
- `e2e/overview.spec.ts` (E-01): the KPIs must equal `overviewKpis(runEngine(…))` on the served files with the store's defaults. After one warm-up visit, the DEMO label, methodology version and group exposure must be visible within 3 s. A second test measures layout shift on `/`, `/backtest` and `/business-case` in a 1350 × 940 window and fails at 0.1 or more.
- `e2e/hazard-map.spec.ts` (E-02): toggles every peril, then clicks a district shape on the Leaflet map and a named district (Puri) in the table. The panel's scores must equal the `hazard_scores` file, or show "No reliable … data" where ADR-023 excludes a peril.
- `e2e/event-simulator.spec.ts` (E-03): runs the "Odisha coast cyclone" preset. The four KPIs, the four waterfall values and the suggested actions (id and text, in order) must equal `eventResults` and `suggestedActions` on the engine output.
- `e2e/axe-smoke.spec.ts`: axe on every page in the navigation once data has loaded, plus the map with a district panel open and the simulator with event results.
- `scripts/lighthouse-gate.mjs` (CI, push to main): Lighthouse 12 on five main pages. The desktop median of 3 runs must reach Performance 80 and Accessibility 90; mobile scores are printed only. Run it locally on a production build with `node scripts/lighthouse-gate.mjs http://127.0.0.1:3210`.

---

## 6. Data contract and pipeline QA

- `hazard_scores` file: schema valid; district count within ±2% of manifest; no NaN; scores 0–100
- No null score except an approved peril exclusion (`pipeline/reference/excluded_perils.csv`); excluded perils are null, never 0, and the district has `partial_hazard = true`
- Sanity (ADR-024, replaces "≥ 90% of districts hothouse ≥ orderly"): (i) all-India unweighted mean of 2050 hothouse heat ≥ 2050 orderly heat (raw median hot days); (ii) 2050 hothouse heat ≥ 2030 hothouse heat in ≥ 90% of districts
- Coastal spot-check list (e.g., Puri, Ganjam, Chennai, Nellore) has cyclone score > 0; inland spot-check list (e.g., Jaipur, Bhopal) has cyclone score 0
- Synthetic generator: same seed → identical checksum
- QA plots reviewed and saved before committing new data
- Map layer (`districts.topo.json` < 3 MB, one polygon per own-polygon district, uncoded polygons outline only), `hazard_raw` (same districts, finite values ≥ 0) and sample points (one centroid, ≤ 4 interior points): `src/data/map-layer.contract.test.ts`
- Every public file listed in `manifest.json` with a current checksum and methodology version
- Every JSON file in `public/data/`, every synthetic CSV row and every template example row parses with its Zod schema (`src/data/schemas.ts`); a new data file without a schema fails the test: `src/data/schemas.contract.test.ts` (ADR-035). Row-schema unit tests (V-01, V-03, V-06, blanks never 0, entity/segment match, columns equal to `TEMPLATES`): `src/data/schemas.test.ts`

`pipeline/30_qa.py` runs all of these on the committed files (check IDs H-01–H-08, M-01–M-03, E-01, S-01–S-04, X-01), writes `pipeline/qa/qa_summary.md` and the review plots in `pipeline/qa/review/`, and exits non-zero on a failure (ADR-034). The TS contract tests in `src/data/*.contract.test.ts` check the same files in CI.

---

## 7. Model validation (post-MVP, private environment)

1. **Backtest** vs past events (Cyclone Fani 2019, Chennai floods Dec 2023, 2024 heatwave): hit rate of Red districts vs realised DPD / claims stress.
2. **Sensitivity:** ±50% on each coefficient; report ΔECL range and rank stability of top-10 districts.
3. **Benchmark:** compare hazard ranking against public vulnerability indices where available.
4. **Review sign-off** by risk / model validation before any internal use.

---

## 8. CI pipeline (`.github/workflows/ci.yml`)

```
install → dependency audit → lint → typecheck → unit + golden + property + data-contract tests
       (coverage gate) → performance budgets (`pnpm test:perf`, V-08) → build → Playwright E2E + axe (PR and main) → Lighthouse gate (main: desktop median of 3,
         Performance ≥ 80, Accessibility ≥ 90)
```

Merge is blocked if any step fails. Golden tests can never be skipped.

---

## 9. Definition of Done (any task)

- [ ] Acceptance criteria in PRD met
- [ ] Tests added/updated; all pass locally and in CI
- [ ] No new lint / type errors
- [ ] Docs updated if behaviour, formula or data changed
- [ ] ROADMAP task ticked; DECISIONS entry if a choice was made
- [ ] Manually checked in browser (demo mode)
