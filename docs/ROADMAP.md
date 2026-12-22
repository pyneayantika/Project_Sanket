# Sanket: Roadmap and Task Checklist

> Scope and release boundaries: see `RELEASE-PLAN.md`. This checklist covers the **MVP** (v0.1 → v0.2).
> Agents (Cursor or Claude Code): work top to bottom. Log each session in `PROGRESS.md`; run `SECURITY.md` §1 on every PR and §2 before each release tag. Tick `[x]` when a task meets the Definition of Done (TESTING.md §9).
> One task = one commit/PR where possible.

---

## Phase 0: Setup (2–3 days)

- [x] 0.1 Create Next.js + TypeScript (strict) app with pnpm; Tailwind; shadcn/ui init
- [x] 0.2 Add ESLint, Prettier, Husky + lint-staged; scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `test:coverage`
- [x] 0.3 Add Vitest, Testing Library, fast-check, Playwright, axe
- [x] 0.4 GitHub Actions CI per TESTING.md §8
- [x] 0.5 Folder structure per ARCHITECTURE.md §3; `.env.example`
- [x] 0.6 `src/config/` files: `segments.ts`, `coefficients.ts`, `thresholds.ts`, `version.ts`, `regulatory-map.ts` with values from METHODOLOGY.md
- [x] 0.7 App shell: header (mode banner, methodology version, scenario selector), sidebar nav, footer with disclaimer + attributions
- [x] 0.8 Connect repo to Vercel; first preview deploy (2026-12-21: project `sanket`, production https://sanket-ashen.vercel.app, ADR-080)

## Phase 1: Data (≈1 week; scripts in `pipeline/`, see DATA.md §1–2)

- [x] 1.0 Python venv + `pipeline/requirements.txt`; `.gitignore` for `pipeline/cache/` and `pipeline/raw/`
- [x] 1.1 Boundaries: download, confirm source/licence with user, attach LGD codes, sample points, simplify to TopoJSON < 3 MB
- [x] 1.2 IMD rain + Tmax 1991–2024 via `imdlib` / `imddata` (cached)
- [x] 1.3 CCKP ERA5 `hd40` climatology 1991–2020 → cross-check vs IMD hot days (correlation report)
- [x] 1.4 CCKP CMIP6 climatologies (`hd40`, `r50mm`, `rx1day`; 1995–2014 ref; 2020–39 and 2040–59 × SSP1-2.6 / 2-4.5 / 3-7.0; median, p10, p90), cropped to India
- [x] 1.5 IBTrACS North Indian Ocean CSV → cyclone index per district
- [x] 1.6 Baseline raw metrics + scores + confidence (METHODOLOGY §3)
- [x] 1.7 Future deltas → 2030 / 2050 × 3 scenarios (§3.3, §4, A-18, A-19), with p10–p90 range
- [x] 1.8 Event windows: 2024 heatwave, Dec 2023 Chennai floods (dated daily)
- [x] 1.9 `manifest.json` (sources, URLs, dates, package versions, commit)
- [x] 1.10 Synthetic portfolio (seed 42) + aggregated file + synthetic DPD (seed 7) + checksums
- [x] 1.11 BYOD templates + data dictionary
- [x] 1.12 QA script + plots reviewed by user; data contract tests (TESTING.md §6)

> Shortcut if Phase 1 blocks progress: generate a **mock hazard file** with plausible patterns (coastal cyclone, north-central heat, Western Ghats / northeast rain) so Phase 2–4 can proceed. Label it `mock` in the manifest and replace later.

## Phase 2: Engine (≈1 week)

- [x] 2.1 Types + Zod schemas (`src/data/schemas.ts`)
- [x] 2.2 `hazard.ts`: composite score, RAG, event-mode hazard
- [x] 2.3 `credit.ts`: PD uplift, LGD uplift, ECL, ΔECL
- [x] 2.4 `insurance.ts`: damage ratios, event claims, AAL
- [x] 2.5 `aggregate.ts`: district / segment / entity / group roll-ups, EWCRS, CI10, hotspots
- [x] 2.6 `explain.ts`: peril contributions, top drivers
- [x] 2.7 `index.ts`: `runEngine(input): output` per ARCHITECTURE.md §4
- [x] 2.8 Golden tests G-01 to G-10; property tests P-01 to P-09
- [x] 2.9 Web Worker wrapper + benchmark (100k rows < 3 s)

## Phase 3: Core UI (≈1–1.5 weeks)

- [x] 3.1 Data loaders + Zustand stores (mode, scenario, assumptions, results)
- [x] 3.2 M1 Hazard Map (choropleth, peril toggle, tooltip, side panel, table alternative)
- [x] 3.3 M4 Group Overview (KPIs, entity × RAG chart, hotspots, mini-map)
- [x] 3.4 M3 Lending scorecards
- [x] 3.4b M3b Insurance exposure layer: SI by district, climate-shifted exposure (SI in Red baseline vs scenario), CI10, illustrative labels; golden I-01 to I-04
- [x] 3.5 M8 Assumptions Panel (edit, reset, badge, sensitivity)
- [x] 3.6 M2 Data page: demo, templates, upload, column mapping, validation report, clear data
- [x] 3.7 Network-leak E2E test (V-09)

## Phase 4: Event Simulator and Exports (≈1 week) → **MVP demo-ready**

- [x] 4.1 M5 footprint selection (map click, state, presets)
- [x] 4.2 Event results: group loss, waterfall, entity / segment / district split
- [x] 4.3 Suggested actions (rule-based)
- [x] 4.4 Compare up to 3 events
- [x] 4.5 M11 PDF board summary + Excel export
- [x] 4.6 E2E E-01 to E-05, E-08; Lighthouse and axe pass. Done 2026-12-18 (ADR-073): E-01 to E-03 added (E-04, E-05, E-08 existed); axe on every page; start-up data loaded in the worker; Lighthouse gate in CI (desktop median of 3: Performance ≥ 80, Accessibility ≥ 90; mobile printed for information)
- [x] 4.7 README with screenshots, demo script, attributions, disclaimers. Done 2026-12-18 (ADR-074): status table, six screenshots from `scripts/readme-screenshots.mjs`, quick start, privacy, disclaimers; README contract test
- [x] 4.8 SECURITY.md §2 full check, then **MVP release tag `v0.1.0`** (§2 check done 2026-12-19, ADR-077, SECURITY.md §4; tag to be created by the PO, see PROGRESS)

## Phase 4.5: Proof and Money (≈1 week)

- [x] 4.5.1 Pipeline: dated daily hazard for event windows (2024 heat, Dec 2023 Chennai floods) + monthly excess hot days
- [x] 4.5.2 Synthetic DPD history generator (seed 7, real 2024 hazard timing) + DPD template
- [x] 4.5.3 `src/engine/backtest.ts`: point-in-time loader, flag methods, stress, confusion matrix, metrics, headline
- [x] 4.5.4 Golden B-01 to B-06 and leakage tests L-01 to L-03
- [x] 4.5.5 M12 Backtest Lab UI (presets, settings, metrics, hits/misses map, banner, slide export)
- [x] 4.5.5b BYOD DPD history upload for the Backtest Lab (template kind, month-coverage rules, district match, YOUR DATA banner; browser only; split from 4.5.5 by the PO, ADR-066)
- [x] 4.5.6 `src/engine/business-case.ts` + golden R-01 to R-07
- [x] 4.5.7 M13 Business Case UI (levers, cases, costs, charts, source tags)
- [x] 4.5.8 Excel export with live formulas (inputs / calculations / summary)
- [x] 4.5.9 E2E E-11 to E-13; update README demo script to the 5-part narrative (BRIEF.md §9)
- [x] 4.5.10 SECURITY.md §2, then **release `v0.1.5`** (§2 check done 2026-12-19 with v0.1.0, ADR-077; tag to be created by the PO) (demo-ready with proof and money). §2 done 2026-12-18 (SECURITY.md §4, ADR-072); the tag is held by the PO until 4.6 to 4.8 and Phase 5 are done

## Phase 5: Scenarios and Regulatory Mapping (≈1 week)

- [x] 5.1 M6 scenario matrix + map compare + biggest movers (2026-12-19, ADR-075)
- [x] 5.2 M9 Regulatory mapping with RBI and IRDAI views (incl. IRDAI climate self-assessment) (2026-12-19, ADR-076; the "self-assessment" wording was not found in the IRDAI texts, see METHODOLOGY §15.3)
- [x] 5.3 E2E E-06 (2026-12-19, `e2e/scenario-switch.spec.ts`)

## Phase 6: AI Analyst and polish (≈1 week)

- [x] 6.1 Aggregates query API (tool functions over engine output)
- [x] 6.2 `src/lib/llm/` adapter + providers (groq, openrouter, gemini, ollama, selfhosted) + fallback + guard; `/api/ask` route; unit tests with mocked providers
- [x] 6.2b Evaluation question set (~20) run against each provider; record in `docs/research/llm-eval.md`; pick default
- [x] 6.3 M10 UI with "data sent" disclosure; opt-in in YOUR DATA mode
- [x] 6.4 E2E E-09, E-10, E-14, E-15
- [ ] 6.4b UI design pass: dark dashboard look, one tab per branch (ADR-083). Done: Hazard Map, Event Simulator (ADR-085), Entities (ADR-086), Overview (ADR-087), Scenarios (ADR-088), Backtest Lab (ADR-089), Business Case (ADR-090), Assumptions (ADR-091), Data, Regulatory, Ask Sanket and Export on the dark ground (ADR-092). UI pass complete; printable pages stay light
- [x] 6.4c Trial setup (PO request): pilot label, methodology page in the app, version-freeze note for trial participants (ADR-094)
- [ ] 6.5 Demo video (2 minutes) + case study write-up for portfolio (case study done: `docs/CASE-STUDY.md`; video after the UI design pass, PO decision 2026-12-21)
- [x] 6.6 SECURITY.md §2, then **release `v0.2.0`**

## After MVP

V1 (internal pilot) and V2 (scale) scope, success metrics and gates are in `RELEASE-PLAN.md` §4–5. Early warning (M7, E-07), historical event replay, NatCat import, PMFBY crop exposure map, drought and flood-zone layers start in V1. A new ROADMAP checklist is written when the MVP gate is passed.

---

## Validation track (in parallel, not code)

- [ ] Interview ≥ 5 stakeholders (credit risk, collections, HFC risk, insurance risk / actuarial, finance) using `docs/research/interview-guide.md`
- [ ] Capture NatCat / CAT discovery answers (interview guide §A)
- [ ] Record findings in `docs/research/interviews.md`
- [ ] Assess MVP gate (RELEASE-PLAN.md §3.7) and write one-page V1 proposal
- [ ] Request anonymised DPD history (DATA.md §3.5) for the real backtest, framed as the demo's closing "ask"
- [ ] Update β / damage-ratio assumptions or problem framing based on findings
