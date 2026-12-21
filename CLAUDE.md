# CLAUDE.md: Sanket

> Context for Claude Code and Cursor (both read this file automatically).
> Keep this file short. Detail lives in `docs/`.

## What we are building

**Sanket: climate risk signals for Indian finance.** A district-level climate risk engine for retail-heavy financial groups. It scores Indian districts for heat, extreme rain and cyclone hazard, runs a multi-entity portfolio (NBFC lending, housing finance, general insurance) through it, and shows climate-adjusted PD, LGD, ECL overlay, expected claims and **group-level correlated loss**, plus an event simulator, 7-day early warning, a **Backtest Lab** (point-in-time proof on past events) and a **Business Case** (ROI, payback, Excel with live formulas). MVP scope: full lending engine + insurance **exposure layer** (no catastrophe model; claims illustrative) + group view; early warning is V1. Focus market: Indian financial groups and the NBFC sector; public build uses generic labels (NBFC, HFC, GI).

This is an **MVP prototype on synthetic data**, with a Bring-Your-Own-Data mode that processes uploads **in the browser only**.

## Read before working

| If the task touches… | Read |
|---|---|
| Anything | `docs/RULES.md` (non-negotiable) |
| Task prompts and working protocol | `PROMPT.md` |
| Whether something is in scope now | `docs/RELEASE-PLAN.md` (MVP vs V1 vs V2) |
| A feature / screen | `docs/PRD.md` (module + acceptance criteria) |
| Any number, formula, threshold | `docs/METHODOLOGY.md` (source of truth) |
| Data files, schemas, upload | `docs/DATA.md` |
| Structure, stack, APIs | `docs/ARCHITECTURE.md` |
| Tests | `docs/TESTING.md` |
| Security / privacy checks | `docs/SECURITY.md` |
| Where we stopped last time | `docs/PROGRESS.md` |
| What to do next | `docs/ROADMAP.md` |
| Why something is the way it is | `docs/DECISIONS.md`, `docs/BRIEF.md` |
| Unknown term | `docs/GLOSSARY.md` |

## Stack

Next.js (App Router) · TypeScript strict · Tailwind + shadcn/ui · Leaflet (react-leaflet) · Recharts · Zustand · Zod · PapaParse + read-excel-file + write-excel-file · Web Worker (Comlink) · Vitest + fast-check + Testing Library + Playwright + axe · pnpm · GitHub Actions · Vercel Hobby. Data pipeline: Python scripts in `pipeline/` run locally (Colab only for heavy V1 jobs); climate data from IMD (`imdlib`, baseline), World Bank CCKP (CMIP6 future + ERA5 cross-check), IBTrACS. See docs/DATA.md §1–2.

## Commands

```bash
pnpm install
pnpm dev              # local dev
pnpm lint             # ESLint
pnpm typecheck        # tsc --noEmit
pnpm test             # Vitest (unit, golden, property, data contract)
pnpm test:coverage    # engine ≥ 95%
pnpm test:perf        # V-08 timing budgets (100k rows < 3 s), no coverage
pnpm test:e2e         # Playwright
pnpm bench            # engine timings (10k / 70k / 100k rows)
pnpm build            # production build
```

## Key paths

- `src/engine/`: **pure** scoring functions (no React, DOM, fetch, Date.now, randomness)
- `src/config/`: all coefficients, thresholds, segments, versions (never hard-code these elsewhere)
- `src/data/`: Zod schemas, loaders, column mapper, validators
- `src/workers/engine.worker.ts`: runs the engine off the main thread
- `public/data/`: precomputed hazard JSON, boundaries, synthetic CSVs, templates, `manifest.json`
- `src/app/api/forecast` (Open-Meteo proxy, 6 h cache) · `src/app/api/ask` (LLM, aggregates only)
- `src/lib/llm/`: pluggable LLM adapter (OpenAI-compatible) with fallback: Groq → OpenRouter (DeepSeek V3) → Gemini; Ollama locally; self-hosted open weights in enterprise. See ARCHITECTURE.md §9

## Golden rules (short version of RULES.md)

1. Synthetic data only in repo and public deployment. No personal-data fields anywhere.
2. Portfolio data **never** goes over the network in public mode.
3. METHODOLOGY.md is the source of truth; no hard-coded coefficients.
4. Units: rupees as numbers, rates as decimals [0, 1]; format with `formatCrore()` at display.
5. Never say "compliant" or "validated"; say "mapped to" / "supports". Disclaimer on every export.
6. Every engine function has tests; golden tests (TESTING.md §2) must always pass and never be skipped.
7. Data mode and custom-assumptions state visible on every page and export. Methodology version on every export, never on screen (ADR-084).

## How to work

0. Start: `git pull`, read `docs/PROGRESS.md`. End: update it, commit, push (see PROMPT.md §11). GitHub is the handover between Cursor and Claude Code.
1. Pick the next unticked task in `docs/ROADMAP.md`.
2. For multi-file work, **plan first**: list files to change and tests to add, then implement.
3. Tests with the code, not after.
4. Run `pnpm lint && pnpm typecheck && pnpm test` before saying done.
5. Tick the task; add an ADR in `docs/DECISIONS.md` for any non-trivial choice or new dependency.
6. Commit with conventional messages (`feat:`, `fix:`, `test:`, `docs:`, `data:`, `refactor:`, `chore:`).
7. If something is ambiguous, pick the simplest option consistent with the docs and state the assumption.

## Domain cheat-sheet

```
h_p          = H_p / 100                                  (H = hazard score 0–100)
PD_climate   = min(0.99, PD_base × min(3.0, 1 + Σ β_p,seg × h_p))
LGD_climate  = min(1, LGD_base + Σ_{rain,cyclone} γ_p,seg × h_p × (0.5 if insured else 1))   [secured only]
ΔECL         = PD_climate × LGD_climate × EAD − PD_base × LGD_base × EAD
Claims_event = SI × DR(segment, peril, band)              (band: Amber 40–70, Red > 70)
Group loss   = Σ ΔECL + Σ Claims_event
RAG          = Green < 40 · Amber 40–70 · Red > 70
```

Segments: `NBFC_MSME`, `NBFC_2W`, `NBFC_CONSUMER`, `HFC_HOME`, `GI_MOTOR`, `GI_PROPERTY`.
Perils: `heat`, `rain`, `cyclone`. Horizons: `baseline`, `2030`, `2050`. Scenarios: `orderly`, `delayed`, `hothouse`.

Backtest: flags use only data dated ≤ `as_of` (no look-ahead, ever). Stress = DPD30+ rise vs same month last year ≥ 1.5 pp within 1–3 months. Metrics: recall, precision, lift, median lead time (weeks).
Business case: Σ levers × case multiplier (0.5 / 1.0 / 1.5) − run cost; payback and 3-year ROI per METHODOLOGY.md §13.

## Don't

- Don't build features outside the current release in `docs/RELEASE-PLAN.md`; note them as ideas instead.
- Don't build PML, EP curves, reinsurance layers or a stochastic catastrophe model.

- Don't present demo backtest results as evidence; always show the method-demo banner.

- Don't add real institution names, logos or data.
- Don't send row-level data to `/api/ask` or anywhere else.
- Don't call any LLM provider SDK directly or hard-code a model ID; use `src/lib/llm/adapter.ts` and env vars.
- Don't use DeepSeek's own hosted API; DeepSeek open weights only via approved hosts.
- Don't weaken or delete a failing test to pass CI.
- Don't add a dependency without an ADR.
- Don't commit raw NetCDF / large climate files.
