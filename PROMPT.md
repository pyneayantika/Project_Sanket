# PROMPT.md: How to build Sanket with Cursor and Claude Code

> A playbook of prompts for building Sanket step by step.
> Both Cursor and Claude Code read `CLAUDE.md` automatically, so the same rules apply in either tool. This file is for **you**: copy a prompt, paste it into the agent, review, approve.
> "The agent" below means Cursor Agent or Claude Code, whichever you're using.
> Scope rules live in `docs/RELEASE-PLAN.md`; task order lives in `docs/ROADMAP.md`.

---

## 0. How to use this file

**One session = one task.** Start each task fresh (Claude Code: `/clear`; Cursor: new Agent chat), then paste the prompt for that task.

**The loop for every task:**
1. Paste the **session starter** (§1) followed by the **task prompt**.
2. Use **plan mode** for anything touching more than one file (Claude Code: Shift+Tab; Cursor: Plan mode in the Agent chat). Read the plan; push back if it drifts from the docs.
3. Approve → Claude Code implements, tests and reports.
4. You check in the browser (or read the data QA report).
5. Commit, tick the ROADMAP task, update `docs/PROGRESS.md`, push, move on.

**Your approvals matter most at:** any download or API call · any new dependency · any change under `src/engine/` or `src/config/` · anything touching data privacy · deleting files.

**Placeholders:** text in `{curly braces}` is yours to fill in.

---

## 0.5 Working across Cursor (home) and Claude Code (cloud)

**GitHub is the handover point.** Whatever one tool finishes is pushed; the other tool starts by pulling. Never rely on unpushed local work.

| Where | Tool | Best for |
|---|---|---|
| Home laptop | Cursor | **Phase 1 data work** (downloads, Python pipeline, large files), UI work you want to see live, anything needing local secrets |
| Anywhere, in the browser | Claude Code cloud sessions (claude.ai/code) | Engine logic, tests, UI components, docs, refactors, fixing CI on PRs |
| Home laptop | Claude Code in terminal | Same as Cursor; can also pull a cloud session down with `claude --teleport` |

**Why data work stays local:** cloud sessions run in an isolated VM where network access is limited by default to an allowlist, so climate downloads (IMD, Open-Meteo, IBTrACS) may be blocked. Do Phase 1 in Cursor, commit the small processed files in `public/data/`, and the cloud sessions can use them.

**Branches:**
- `main` is always green and deployable (Vercel production)
- One branch per task: `p{phase}/{task}`, e.g. `p2/credit-engine`
- Open a PR → CI runs → Vercel preview → merge. Cloud sessions push to their own branch; you review the PR
- Never work on the same branch in both tools at the same time

**Switching rule:** before you close one tool → run the **session end** prompt (§11). When you open the other → run the **session start** prompt (§11).

**One-time setup for cloud sessions:**
1. Push the repo to GitHub
2. At claude.ai/code, connect GitHub (install the Claude GitHub App on the `sanket` repo)
3. Create a cloud environment: setup script `corepack enable && pnpm install`; add any needed env vars (e.g., `GROQ_API_KEY` later) in the environment settings, never in the repo; keep network access at the default limited level

**Testing and security are continuous, not a final step.** CI runs on every push and PR; `docs/SECURITY.md` §1 runs on every PR and §2 before every release tag. Don't save all testing for the end.

> Use your personal laptop, personal accounts and your own time for this portfolio project. Avoid office devices and office networks, so the work stays clearly yours (see BRIEF.md §10 on IP).

---

## 1. Session starter (paste before every task)

```
You are the senior engineer on Sanket, a district-level climate risk engine for Indian financial groups (lending + insurance). I am the product owner.

Before acting:
0. Run `git pull` (or confirm the branch is up to date) and read docs/PROGRESS.md "Current state" and the latest session entry.
1. Read CLAUDE.md, docs/RULES.md and docs/RELEASE-PLAN.md.
2. Read only the other docs this task needs (PRD module, METHODOLOGY section, DATA section, TESTING section).
3. Confirm the task is inside the current release (MVP). If it isn't, stop and tell me.

Working protocol:
- Plan first: list files to create/change, tests to add, commands to run, and any decision I need to make.
- Tests with the code, not after. Golden and property tests must match METHODOLOGY.md exactly.
- No hard-coded coefficients; all values from src/config/.
- Ask before: any download or external API call, any new dependency, anything needing a login, deleting files, or changing a formula.
- Run `pnpm lint && pnpm typecheck && pnpm test` (and pipeline checks for data tasks) before saying done.
- If docs are ambiguous, choose the simplest option consistent with them and state the assumption.

When finished, report in this format:
## Done
- What was built (1–3 bullets)
## Evidence
- Commands run and results (tests passed / failed counts)
## How to check it
- What I should open or run to see it
## Decisions / assumptions
- Anything you chose; propose a DECISIONS.md entry if non-trivial
## Next
- The next ROADMAP task
Then tick the task in docs/ROADMAP.md, add a session entry to docs/PROGRESS.md, commit with a conventional commit message and push the branch.
```

---

## 2. Phase 0: Setup

### P0.1 Understand before building
```
Task: Read CLAUDE.md, PROMPT.md and every file in docs/. Do not write code.
Give me:
1. A 10-bullet summary of what we're building and what the MVP includes and excludes.
2. A list of contradictions, gaps or unclear points across the docs, with file and section.
3. The 5 riskiest parts of the MVP build and how you'd de-risk each.
```

### P0.2 Scaffold
```
Task: ROADMAP 0.1–0.3.
Scaffold a Next.js (App Router, latest stable) + TypeScript strict + Tailwind + shadcn/ui app with pnpm INTO this existing folder. Keep CLAUDE.md, PROMPT.md, README.md, .env.example and docs/ unchanged.
Add ESLint, Prettier, Husky + lint-staged, Vitest, Testing Library, fast-check, Playwright and axe.
Scripts: dev, build, lint, typecheck, test, test:coverage, test:e2e.
Add one trivial passing test per tool so I can see the setup works.
```

### P0.3 Structure, config and CI
```
Task: ROADMAP 0.4–0.6.
- Folder structure exactly as docs/ARCHITECTURE.md §3 (empty modules with index files are fine).
- src/config/: segments.ts, coefficients.ts, thresholds.ts, version.ts, regulatory-map.ts populated with every value from docs/METHODOLOGY.md (β, γ, damage ratios, frequency scalars, caps, RAG bands, hazard thresholds, A-18 and A-19 notes, backtest defaults, business-case defaults). Add a test that each value matches the methodology table.
- GitHub Actions CI as docs/TESTING.md §8.
- .gitignore must include .env.local, pipeline/cache/, pipeline/raw/, pipeline/.venv/.
```

### P0.4 App shell
```
Task: ROADMAP 0.7.
Build the app shell:
- Header: data-mode banner (DEMO · synthetic data), methodology version from src/config/version.ts, custom-assumptions badge slot, scenario + horizon selector (baseline / 2030 / 2050; orderly / delayed / hothouse).
- Sidebar with every module in docs/PRD.md §1 (placeholder pages; mark Early Warning as "V1").
- Footer: disclaimer from docs/RULES.md §1.7 and data attributions.
Design direction: calm, data-dense, professional risk tool. Neutral background, one accent colour, colour-blind-safe RAG palette with text labels, generous whitespace, tabular numbers, Indian number formatting via formatCrore().
Then run pnpm dev and tell me what I should see.
```

### P0.5 Deploy
```
Task: ROADMAP 0.8.
Push to GitHub, confirm CI is green, and give me step-by-step instructions to: (1) import the repo into Vercel (Hobby), (2) protect `main` so merges need green CI, (3) connect the repo to Claude Code cloud sessions (PROMPT.md §0.5). Do not create accounts or enter credentials yourself.
```

---

## 3. Phase 1: Data (the most important phase)

> Run Phase 1 **locally in Cursor** (or Claude Code in a terminal), not in a cloud session: downloads need open network access. Read docs/DATA.md §1 first. Approve each download.

### P1.0 Data plan and environment
```
Task: ROADMAP 1.0.
Read docs/DATA.md §1–2 and docs/METHODOLOGY.md §3–4, §12.5.
1. Create a Python 3.11 venv in pipeline/.venv and pipeline/requirements.txt (pandas, numpy, xarray, geopandas, shapely, rioxarray, requests, requests-cache, imdlib or imddata, topojson or mapshaper via npx, matplotlib, pytest).
2. Write pipeline/README.md: each script, its inputs, outputs, run order, expected runtime and disk use.
3. Estimate total downloads (MB/GB) and number of API calls per source BEFORE fetching anything. Show me the estimate and wait for approval.
```

### P1.1 Boundaries
```
Task: ROADMAP 1.1.
Find a downloadable India district boundary dataset (e.g., DataMeet on GitHub). Before downloading, show me: source URL, licence, number of districts, vintage year, and whether it is consistent with the official depiction of India. Wait for my approval.
Then: download to pipeline/cache/, attach LGD district codes from {path to LGD CSV I downloaded}, generate sample points (centroid + up to 4 interior points per district, DATA.md §1.2), simplify to TopoJSON < 3 MB in public/data/, and save a QA map to pipeline/qa/.
```

### P1.2 IMD baseline
```
Task: ROADMAP 1.2.
Write pipeline/01_fetch_imd.py using imdlib (or imddata if imdlib fails) to download IMD gridded daily rainfall (0.25°) and Tmax (1°) for 1991–2024 into pipeline/cache/. Make it resumable (skip years already cached), log progress, and stop on repeated errors.
Run it for ONE year first, show me the file sizes and a quick plot of one day over India, then ask before running all years.
```

### P1.3 Climate projections and cross-check (World Bank CCKP)
```
Task: ROADMAP 1.3–1.4. Read DATA.md §1.1 and §1.4, METHODOLOGY.md §3.3–4. Do not use the Open-Meteo free tier for this.
Source: World Bank Climate Change Knowledge Portal (CCKP), global gridded NetCDF climatologies on the AWS Registry of Open Data (wbg-cckp) or the CCKP download page. No login.
1. Discover the bucket / file paths (registry.opendata.aws/wbg-cckp; worldbank.github.io/climateknowledgeportal docs). Show me the exact files you will download and their sizes; wait for approval.
2. Download: collection cmip6-x0.25, product climatology, annual aggregation, variables hd40, r50mm, rx1day; periods 1995-2014 (historical reference), 2020-2039, 2040-2059; scenarios ssp126, ssp245, ssp370; ensemble median plus p10 and p90. Also era5-x0.25 hd40 climatology 1991-2020 for the cross-check.
3. Crop to India's bounding box, save small NetCDFs to pipeline/cache/cckp/, and compute district values (area-weighted, DATA.md §1.2–1.3).
4. Cross-check: correlate CCKP ERA5 hd40 (1991–2020) with IMD hot days per district; report correlation and the 20 largest differences.
5. Record files, URLs, access date and the citation "World Bank, Climate Change Knowledge Portal (2025), accessed {date}" in manifest.json.
```

### P1.4 Cyclones
```
Task: ROADMAP 1.5.
Write pipeline/04_fetch_ibtracs.py to download the IBTrACS North Indian Ocean CSV from NOAA NCEI. Compute the cyclone index per district exactly as METHODOLOGY.md §3.1 (tracks within 100 km of district centroid, 1980–2024, IMD intensity weights). Save a QA map of the top 30 districts and confirm coastal districts (Puri, Ganjam, Chennai, Nellore) are > 0 and inland ones (Jaipur, Bhopal) are 0.
```

### P1.5 Scores and future
```
Task: ROADMAP 1.6–1.7.
Implement pipeline/10_hazard_baseline.py, 11_hazard_future.py and 12_scores.py exactly per METHODOLOGY.md §3–4:
- Baseline raw metrics (IMD primary; CCKP ERA5 hd40 cross-check for heat).
- Delta method per METHODOLOGY §3.3 with CCKP multi-model median (keep p10–p90 as range); 2030 = 2020–2039; 2050 = 2040–2059.
- Scenarios: SSP1-2.6 / SSP2-4.5 / SSP3-7.0 directly from CCKP (no scaling).
- Percentile / ECDF scoring, confidence flags, exceeds_baseline.
Output public/data/hazard_scores.v0.1.json and hazard_raw.v0.1.json matching the schema in DATA.md §3.1.
Generate pipeline/qa/report.md with maps per peril and horizon, histograms, null counts and the sanity checks from TESTING.md §6. Show me the report before committing.
```

### P1.6 Event windows, synthetic data, templates
```
Task: ROADMAP 1.8–1.11.
- 13_event_windows.py: dated daily hazard for Mar–Jul 2024 (heat) and Nov–Dec 2023 (Chennai floods) + monthly excess hot days 2023–24.
- 20_synthetic_portfolio.py and 21_synthetic_dpd.py exactly per DATA.md §4 and METHODOLOGY.md §12.5 (seeds 42 and 7; checksums in manifest; deliberate coastal and heat-belt clusters).
- BYOD templates (loans, policies, aggregated, DPD history) + data_dictionary.md in public/data/templates/.
- manifest.json with sources, URLs, download dates, package versions, script commit.
```

### P1.7 Data contract tests
```
Task: ROADMAP 1.12.
Add data contract tests (TESTING.md §6) in Vitest that validate every file in public/data/ against the Zod schemas, and pytest checks in pipeline/ for the generators' determinism. Run both and report.
```

### P1.X Shortcut if data work blocks you
```
Task: Create a MOCK hazard file so engine and UI work can continue.
Generate public/data/hazard_scores.mock.json with the exact schema of DATA.md §3.1 and plausible patterns: high cyclone on the east coast (Odisha, Andhra, Tamil Nadu), high heat in the north-central plains (UP, Rajasthan, MP, Vidarbha), high extreme rain in the Western Ghats, northeast and coastal Karnataka/Kerala. Mark it "mock" in manifest.json and show a MOCK DATA banner in the app until real data replaces it.
```

---

## 4. Phase 2: Engine

### P2.1 Schemas and hazard
```
Task: ROADMAP 2.1–2.2.
Implement src/data/schemas.ts (Zod, from DATA.md §3) and src/engine/hazard.ts (composite score, RAG, event-mode hazard) per METHODOLOGY.md §3.4 and §6.1 event rules. Pure functions only. Unit + property tests (bounds, monotonicity).
```

### P2.2 Credit and insurance
```
Task: ROADMAP 2.3–2.4 plus 3.4b engine part.
Implement src/engine/credit.ts (§6.1–6.3) and src/engine/insurance.ts (§6.4, §6.6 climate-shifted exposure, illustrative flag).
Tests: golden G-01 to G-10 and I-01 to I-04 (TESTING.md §2) to 6 decimal places; property tests P-01 to P-08.
Show me the golden test output table when done.
```

### P2.3 Aggregation, explain, runner, worker
```
Task: ROADMAP 2.5–2.9.
Implement aggregate.ts (EWCRS, CI10, hotspots, group event loss), explain.ts (top drivers), index.ts (runEngine contract in ARCHITECTURE.md §4), and the Web Worker wrapper with Comlink.
Tests: P-04, P-05, P-09; benchmark 100k rows < 3 s and report the timing.
```

---

## 5. Phase 3: Core UI

### P3.1 Stores and Hazard Map
```
Task: ROADMAP 3.1–3.2.
Zustand stores (mode, scenario, horizon, assumptions, results) and M1 Hazard Map per PRD.md M1 acceptance criteria: choropleth, peril toggle, tooltip with raw units and confidence, click → side panel, exposure bubbles, table alternative, attribution. Responds to scenario/horizon.
Add component tests and one Playwright test (E-02).
```

### P3.2 Group Overview and scorecards
```
Task: ROADMAP 3.3–3.4b.
M4 Group Overview (landing), M3 Lending scorecards, M3b Insurance exposure layer per PRD acceptance criteria. Every number has an info icon linking to its METHODOLOGY section. Insurance claims/AAL carry the "Illustrative, not a catastrophe model" label.
```

### P3.3 Assumptions and Data page
```
Task: ROADMAP 3.5–3.7.
M8 Assumptions Panel (edit, reset, highlight, badge, ±50% sensitivity) and M2 Data page (demo, templates, upload CSV/XLSX, column mapping, validation report, forbidden-column block, clear data).
Add V-01 to V-09 tests, especially V-09 (zero network requests carrying portfolio data) with Playwright request interception.
```

---

## 6. Phase 4: Simulator, scenarios, exports

### P4.1 Event Simulator
```
Task: ROADMAP 4.1–4.4.
M5 per PRD: peril + intensity (IMD category labels), footprint via map / state / presets ("Odisha coast cyclone", "Chennai urban flood", "North India heatwave"), group loss waterfall, entity/segment/district split, suggested actions (METHODOLOGY §8), compare up to 3 events. The "Odisha coast cyclone" preset must reproduce the golden example when used on the golden fixture.
```

### P4.2 Exports and README
```
Task: ROADMAP 4.5–4.8.
M11 board summary PDF (print route) and Excel export; footers with version, mode, disclaimer. E2E E-01 to E-05, E-08; Lighthouse ≥ 80 performance, ≥ 90 accessibility. Update README with screenshots and the 6-step demo script from BRIEF.md §9. Tag v0.1.0.
```

### P4.3 Backtest Lab and Business Case
```
Task: ROADMAP Phase 4.5.
Implement src/engine/backtest.ts (METHODOLOGY §12: point-in-time loader, chronic/acute flags, stress, metrics, headline) with golden B-01 to B-06 and leakage tests L-01 to L-03; then src/engine/business-case.ts (§13) with R-01 to R-06.
Build M12 and M13 UIs per PRD, including the method-demo banner, one-slide PDF export and Excel export with LIVE formulas. E2E E-11 to E-13. Tag v0.1.5.
```

### P4.4 Scenarios and regulatory mapping
```
Task: ROADMAP Phase 5.
M6 Scenario Explorer (matrix, map compare, biggest movers, caveats incl. NGFS↔SSP mapping (A-09), rain proxy (A-18) and p10–p90 range) and M9 Regulatory mapping with separate RBI and IRDAI views. Wording: "supports" / "mapped to", never "compliant".
```

---

## 7. Phase 6: AI analyst and polish

### P6.1 LLM adapter
```
Task: ROADMAP 6.1–6.2b.
Implement src/lib/llm/ per ARCHITECTURE.md §9 (providers: groq, openrouter, gemini, ollama, selfhosted; fallback; guard; tools over aggregates only). /api/ask route. Unit tests with mocked providers (429 → next provider; enterprise flag → refuses external providers). Create the 20-question evaluation set and a script to run it against configured providers; write results to docs/research/llm-eval.md. Do not call real providers until I've added keys to .env.local.
```

### P6.2 Ask Sanket UI and release
```
Task: ROADMAP 6.3–6.6.
M10 UI per PRD: answers cite numbers with links, show provider/model and the exact payload sent; opt-in in YOUR DATA mode. E2E E-09, E-10, E-14, E-15. Then help me write a 2-minute demo script and a portfolio case study (problem, users, decisions, trade-offs, results, what's next). Tag v0.2.0.
```

---

## 8. Utility prompts (use any time)

**Code review**
```
Review the last {n} commits against CLAUDE.md, docs/RULES.md and docs/METHODOLOGY.md. List issues by severity (must-fix, should-fix, nit) with file:line and a suggested fix. Check especially: hard-coded coefficients, engine purity, privacy (any network call with portfolio data), missing tests, wrong units.
```

**Test gap check**
```
Run coverage. List engine functions or branches without tests, and any formula in METHODOLOGY.md without a matching test. Add the missing tests.
```

**Docs ↔ code sync**
```
Compare docs/METHODOLOGY.md and src/config/ + src/engine/. List every mismatch (value, formula, threshold, name). Don't fix anything yet; propose which side should change.
```

**Bug fix**
```
Bug: {what I did} → {what happened} → {what I expected}. Reproduce it with a failing test first, find the root cause, fix it, and show the test passing. Don't change unrelated code.
```

**Security and privacy check (SECURITY.md)**
```
Run docs/SECURITY.md §1 against this branch (or §2 if I say "release"). For each item report pass / fail / not applicable with evidence (command output, file:line). Fix failures in a separate commit and re-run.
```

**Privacy audit**
```
Audit the app for any path where uploaded portfolio data could leave the browser (fetch, XHR, analytics, LLM route, error logs, localStorage). Report findings and add a Playwright test for each path you close.
```

**Performance pass**
```
Profile first load and scoring with the demo portfolio and a 100k-row upload. Report bundle sizes per route and the slowest operations. Propose the top 3 fixes before changing anything.
```

**Accessibility pass**
```
Run axe and keyboard-only navigation on every page. Fix issues; ensure every chart and the map has a table alternative and RAG never relies on colour alone.
```

**Refresh climate data**
```
Re-run the pipeline end to end using cached downloads where possible. Bump data version, regenerate QA report, show me differences from the previous version, and update manifest.json.
```

**Interview synthesis**
```
Read docs/research/interviews.md. Summarise: pain signals by team, what the existing NatCat/CAT process covers, data availability, sponsor candidates, and whether the MVP gate in RELEASE-PLAN.md §3.7 is met. Recommend changes to scope or positioning.
```

---

## 9. Stop conditions (Claude Code must stop and ask)

- A download needs a login, a paid tier, or more than ~5 GB of disk
- An API returns rate-limit errors twice in a row
- A data source's licence or boundary depiction is unclear
- A test would need to be weakened or deleted to pass
- A formula, threshold or coefficient in METHODOLOGY.md looks wrong
- A feature falls outside the current release in RELEASE-PLAN.md
- Any real institution name, logo or customer data appears

---

## 10. Prompting tips

- **Be specific about "done":** reference the PRD acceptance criteria or the test IDs.
- **Small steps beat big prompts.** One ROADMAP task (or two closely related ones) per session.
- **Ask for evidence, not reassurance:** "show me the test output", "show me the QA map".
- **Correct with the docs:** "This contradicts METHODOLOGY.md §6.2; follow the doc."
- **When stuck after two attempts:** ask Claude Code to explain the problem and list three different approaches before trying again.
- **Update the docs when you change your mind**, then ask Claude Code to sync the code. The docs are the contract.

---

## 11. Session start and end (handover prompts)

**Session start (any tool)**
```
Session start. Run `git status` and `git pull`. Read docs/PROGRESS.md (current state + latest entry), then the ROADMAP task named there.
Tell me in 5 lines: where we stopped, what's next, any open questions, which branch you'll use, and whether CI on main is green.
Don't change anything until I confirm.
```

**Session end (any tool)**
```
Session end. Before I switch tools:
1. Run lint, typecheck and tests; report results.
2. Commit all work with conventional messages (no secrets, no raw data).
3. Update docs/PROGRESS.md: current-state table and a new session entry (did, tests, stopped at, next, open questions, notes for the next tool).
4. Tick finished tasks in docs/ROADMAP.md.
5. Push the branch and, if the task is complete, open a PR with a summary and the SECURITY.md §1 checklist.
Show me the PR link or the pushed branch name.
```

**Hand over a half-finished task**
```
I need to stop mid-task. Commit the work in progress on this branch with a "wip:" commit (tests may fail; say which). In docs/PROGRESS.md, write exactly where you stopped, what remains, and any trap the next agent should avoid. Push the branch.
```
