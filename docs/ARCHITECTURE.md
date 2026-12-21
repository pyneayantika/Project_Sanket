# Sanket: Architecture

---

## 1. Principles

1. **Heavy work offline, light work in the browser.** Climate processing runs once in local Python scripts (Colab only for heavy V1 jobs); the app ships small precomputed JSON.
2. **The engine is pure.** `src/engine/` contains pure TypeScript functions with no UI, network or storage dependencies. Same inputs → same outputs.
3. **Portfolio data never leaves the browser** in the public deployment.
4. **Configuration, not constants.** Every coefficient lives in `src/config/coefficients.ts` and can be overridden at runtime by the Assumptions Panel.
5. **Free by default, enterprise-ready by design.** The same code runs on Vercel Hobby or inside an organisation's cloud.

---

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router, latest stable) + TypeScript (strict) | One repo for UI + small API routes; Vercel-native |
| Styling / UI | Tailwind CSS + shadcn/ui | Fast, accessible components |
| Map | Leaflet (own React wrapper, no react-leaflet), TopoJSON → GeoJSON with topojson-client; no basemap tiles (ADR-047) | Simple choropleths, free; official boundary depiction (RULES §9); no third-party requests |
| Charts | Plain SVG for now; Recharts to be decided when a screen needs it (ADR-049) | Simple, React-friendly; no chart library on the landing page |
| State | Zustand | Light global store (mode, scenario, assumptions, results) |
| Validation | Zod | Schemas shared by upload validation and engine inputs |
| Parsing | PapaParse (CSV), read-excel-file (XLSX, ADR-054) | In-browser parsing, in a Web Worker |
| Compute | Web Worker (via Comlink) | Keeps UI responsive for large uploads |
| Exports | Print-optimised route `/export/board` → browser "Save as PDF"; write-excel-file (XLSX, formula cells for 4.5.8; ADR-060) | No server rendering cost; files made in the browser |
| AI (optional) | **Pluggable LLM adapter** (OpenAI-compatible API) via a Next.js route handler; providers: Groq (default), OpenRouter, Gemini, Ollama (local), self-hosted (enterprise). See §9 | No vendor lock-in; keys stay server-side |
| Tests | Vitest, Testing Library, Playwright, fast-check (property tests) | See TESTING.md |
| Quality | ESLint, Prettier, TypeScript `--noEmit`, Husky + lint-staged | Consistency |
| CI | GitHub Actions | Free for public repos |
| Hosting | Vercel Hobby (non-commercial personal use) | Free |
| Data pipeline | Python 3.11 scripts run locally (Colab for heavy V1 jobs): pandas, xarray, geopandas, rioxarray, imdlib, requests-cache | Free |

---

## 3. Folder structure

```
sanket/
├── CLAUDE.md
├── README.md
├── docs/                      # BRIEF, PRD, METHODOLOGY, DATA, ARCHITECTURE, RULES, TESTING, ROADMAP, DECISIONS, GLOSSARY
├── pipeline/                  # Python fetch + processing scripts, synthetic generators (DATA.md §2)
├── public/data/               # Precomputed hazard JSON, boundaries, synthetic CSVs, templates, manifest
├── src/
│   ├── app/                   # Next.js routes (overview, map, entities, simulator, scenarios, alerts, data, assumptions, regulatory, ask, export)
│   │   └── api/
│   │       ├── forecast/route.ts   # Open-Meteo proxy + 6 h cache
│   │       └── ask/route.ts        # LLM proxy (aggregates only) → src/lib/llm/
│   ├── lib/llm/               # adapter.ts, providers.ts, fallback.ts, tools.ts, guard.ts
│   ├── engine/                # PURE: hazard.ts, credit.ts, insurance.ts, aggregate.ts, event.ts, alerts.ts, explain.ts, backtest.ts, index.ts
│   │   └── __tests__/         # unit, golden, property tests
│   ├── config/                # coefficients.ts, thresholds.ts, segments.ts, version.ts, regulatory-map.ts
│   ├── data/                  # loaders, Zod schemas, column mapper, validators
│   ├── workers/               # engine.worker.ts
│   ├── store/                 # Zustand stores
│   ├── components/            # ui/, map/, charts/, kpi/, tables/, layout/
│   └── lib/                   # formatting (₹ crore), utils
├── e2e/                       # Playwright specs
├── .github/workflows/ci.yml
└── .env.example               # see §9.4
```

---

## 4. Data flow

```
          OFFLINE (pipeline/)                            ONLINE (Vercel)
IMD / Open-Meteo / IBTrACS ──► pipeline ──► public/data/*.json ──► static assets (CDN)
                                                                        │
Browser ────────────────────────────────────────────────────────────────┤
  1. Load hazard_scores + boundaries + demo portfolio (or user upload)   │
  2. Validate (Zod) → map columns → normalise units                     │
  3. Web Worker: engine.run(portfolio, hazard, assumptions, mode)       │
  4. Results → Zustand store → map / charts / tables / exports          │
                                                                        │
  Early Warning ──► /api/forecast ──► Open-Meteo (cached 6 h) ──────────┘
  Ask Sanket    ──► /api/ask (aggregates only) ──► LLM
```

### Engine contract

```ts
interface EngineInput {
  hazard: DistrictHazard[];
  loans: Loan[];
  policies: Policy[];
  assumptions?: EngineAssumptions;   // { credit: β, γ, caps; insurance: damage ratios, frequencies }; omitted = defaults
  context: { mode: "chronic" | "event"; horizon: Horizon; scenario: Scenario; event?: EventSpec }; // event required in event mode
  meta: { dataVersion: string; computedAt: string };   // supplied by the caller: the engine stays pure
}
interface EngineOutput {
  byDistrict: DistrictResult[];
  bySegment: SegmentResult[];
  byEntity: EntityResult[];
  group: GroupResult;                // GroupEventLoss, EWCRS, CI10, hotspots
  explain: Record<string, Driver[]>; // district → contributions to the climate risk score (A-25), never rupees
  excluded: { rows: number; exposure: number; districts: string[] };  // district not in the hazard file
  meta: { methodologyVersion: string; dataVersion: string; customAssumptions: boolean; computedAt: string;
          mode; horizon; scenario; illustrativeClaims: true };
}
// Event mode: losses from the footprint; scores, EWCRS, CI10, hotspots and drivers stay chronic (A-26).
// Aggregated uploads are turned into Loan / Policy rows by the data layer (3.1 / 3.6) before the engine.
```

**Data and state (3.1, ADR-046).** `src/data/loaders.ts` loads `manifest.json`, `hazard_scores` and the demo CSVs (Zod and methodology-version checks; `DataLoadError` on failure). `src/store/app-store.ts` (Zustand, one store per `AppStoreProvider`) holds the data, the demo or uploaded portfolio, horizon, scenario, chronic or event mode, assumptions and results; components read slices with `useAppStore(selector)`. `EngineHost` loads the data once and re-runs the worker on every input change. Since 4.6 (ADR-073), the start-up files and the Backtest Lab files are fetched, parsed and validated inside a short-lived engine worker (`loadStartupDataInWorker`, `loadBacktestFilesInWorker`); errors come back as the same `DataLoadError`; `DataStatus` shows the blocking banner. Nothing is written to browser storage.

**Hazard map (3.2, ADR-047, ADR-048).** `src/lib/hazard-map.ts` (pure: view scores, colours, tooltip, exposure by district) feeds `src/components/map/` (`LeafletMap`, our own Leaflet wrapper loaded with `next/dynamic`, plus toggle, legend, side panel and table). Boundaries load on demand through `loadBoundaries` in the store.

**Group Overview (3.3, ADR-049).** `src/lib/overview.ts` (pure: KPIs, entity × RAG bars, hotspot rows, mini-map fill) feeds `src/components/overview/` (page and lazy `HotspotMiniMap`), `components/kpi`, `components/charts/entity-band-chart.tsx` (SVG) and `components/tables/hotspot-table.tsx`. Engine roll-ups carry `exposureByBand`, banded by each row's own CRS (§6.6).

**Entity scorecards (3.4, ADR-051).** `src/lib/scorecard.ts` (pure: lending KPIs, segment rows and sorting, top districts by ΔECL) feeds `src/components/scorecard/` (tabs, `LendingScorecard`, `SegmentTable`, `TopDistrictsTable`) and `components/kpi/info-ref.tsx` (METHODOLOGY section and formula from `src/config/methodology-refs.ts`). The engine output adds `byEntityDistrict` and `explainByEntity`; `Totals` adds EAD-weighted average PD and LGD (A-27).

**Insurance exposure layer (3.4b, ADR-052).** Off-baseline rows carry `crsBaseline`; `Totals` adds `exposureByBandBaseline`; segment and entity roll-ups carry CI10. `climateShiftedExposure` (`src/engine/insurance.ts`) gives SI in Red baseline vs scenario. `src/lib/insurance-scorecard.ts` (pure: KPIs, lines, top districts by AAL, SI bubbles) feeds `components/scorecard/insurance-scorecard.tsx`; `LeafletMap` takes optional `bubbles` (circle markers over the fills).

**Assumptions Panel (3.5, ADR-053).** `src/lib/assumptions.ts` (pure: editable cells, read and write without mutation, input checks, changed cells, β scaling, sensitivity rows) feeds `src/components/assumptions/` (`AssumptionsPanel`, `AssumptionInput`, `SensitivityPanel`). Edits go to the store with `setAssumptions`, so `EngineHost` re-runs the worker; the sensitivity uses its own short-lived worker. Limits in `src/config/assumptions-panel.ts`; the register in `src/config/assumptions-register.ts` mirrors METHODOLOGY §9.

**Upload (3.6, ADR-054).** `src/data/upload/` is pure and DOM-free: `read.ts` (CSV via PapaParse, XLSX first sheet via read-excel-file), `columns.ts` (template columns, synonyms, auto-mapping, kind detection, column check incl. personal-data block), `district-match.ts` (LGD code or name + state, fuzzy suggestions), `validate.ts` (report, held rows, aggregated rows → one loan or policy each), `session.ts` (state between steps). `src/workers/upload-api.ts` wraps a session; `upload.worker.ts` exposes it over Comlink; `upload-client.ts` transfers the file's bytes (zero copy). Rows come back to the page only on `finish`; the page keeps them in the store (memory only) via `setUpload`. UI: `src/components/data/` (`DataView`, `UploadWizard`, `MappingStep`, `ReportStep`).

**Event Simulator (4.1, ADR-056).** `src/config/events.ts` (presets, A-28 label bands, slider range) and `src/lib/event.ts` (pure: labels, preset footprints, states, footprint editing, exposure inside the footprint) feed `src/components/simulator/` (`EventSimulator`, `FootprintMap`). The page keeps a draft event; "Run event" calls `setEvent({ peril, intensity, footprint, name })`, which switches the store to event mode so `EngineHost` re-runs and every page shows the event's losses; the header chip shows the event and goes back to chronic. `name` is display only.

**Event results (4.2, ADR-057).** `src/lib/event-results.ts` (pure) turns an event-mode `EngineOutput` and the footprint into the waterfall (base ECL of the footprint districts → + ΔECL → + claims → total) and loss rows by entity (with exposure in the footprint from `byEntityDistrict`), segment and district (footprint districts with exposure, largest loss first). `EventResultsPanel` (`src/components/simulator/`) shows KPIs, the plain-SVG `EventWaterfall` (`src/components/charts/`, values repeated in a table) and the three tables.

**Suggested actions (4.3, ADR-058).** `src/engine/alerts.ts` (pure) evaluates the METHODOLOGY §8 rules in `src/config/actions.ts` on an event run: peril rules use the event intensity band in the footprint and the `bySegmentDistrict` roll-up; the hotspot rule uses `group.hotspots` inside the footprint. `SuggestedActions` renders them in the event results panel.

**Event comparison (4.4, ADR-059).** The store keeps `savedEvents` (settings only, memory only, at most 3). `EventComparison` builds one event-mode input per saved event with `eventInput` and runs them in its own short-lived worker, so the page's results stay as they are; `src/lib/event-compare.ts` turns each output into a column.

**Exports (4.5, ADR-060).** `src/lib/export/workbook.ts` (pure) builds the Metadata, Districts, Segments, Entities and Assumptions sheets from the engine output (aggregates only; rupees in crore; each sheet ends with `DISCLAIMER` and the version · data mode · assumptions · date stamp); `xlsx.ts` writes them with write-excel-file (single-thread build) and `ExportView` saves the Blob through a local object URL. `src/lib/export/board.ts` assembles the board summary; `BoardSummary` runs chronic and event results through `useSideRuns` (`src/store/use-side-runs.ts`, shared with the event comparison) and prints two A4 pages (`@page` in `globals.css`; app chrome is `print:hidden`).

**Backtest engine (4.5.3, ADR-063).** `src/engine/backtest.ts` is pure. `acuteFlags` decides each date from `pointInTime(days, date)` only. `chronicFlags` reads baseline climatology only. `runBacktest` adds stress, the confusion matrix, metrics, a per-segment breakdown, the cut-off and the headline. Inputs come from `loadHazardDailyEvents` (dated windows), `loadDemoDpd` / `dpdFromCsv`, or an uploaded DPD history, and the hazard scores. Presets and wording are in `src/config/backtest.ts`. A demo-data test checks the result against `pipeline/backtest_demo.py`.

**Backtest Lab (4.5.5, ADR-066).** `/backtest` → `BacktestLab` (`src/components/backtest/`). The store's `loadBacktestData` loads the dated event windows and demo DPD on demand, and `backtestSettings` holds the preset and stress settings. `useBacktest` (`src/store/use-backtest.ts`) runs both methods through `engineApi.backtest` in a short-lived worker. `src/lib/backtest-lab.ts` (pure) builds the inputs and the rows, texts and map categories. `OutcomeMap` reuses `LeafletMap` with outcome colours. `/backtest/slide` → `BacktestSlide`: one A4 landscape print page (`@page slide`). **DPD upload (4.5.5b, ADR-067).** `DpdUpload` on the Lab uses the upload worker (`load(…, "dpd_history")` → `validateDpd` → `finishDpd`; checks in `src/data/upload/validate-dpd.ts`). Rows go to the store's `backtestUpload` (memory only). `selectBacktestDataMode` drives `BacktestDataNotice` and the slide stamp; the header keeps the portfolio's `selectDataMode`.

**Business-case engine (4.5.6, ADR-068).** `src/engine/business-case.ts` (pure, rupees): `businessCase` gives the five levers after the case multiplier, annual benefit and run cost, one-time cost, net annual, payback, 3-year ROI and the cumulative series. `linkPreventableShare` applies the Backtest Lab recall only for early-warning recall in YOUR DATA mode (A-30). The page (4.5.7) calls it directly; it is cheap and needs no worker. **Business Case page (4.5.7, ADR-069).** `/business-case` → `BusinessCaseView` (`src/components/business-case/`: `FieldInput` with source tags, `BenefitChart`, `CumulativeChart`). `src/lib/business-case-view.ts` (pure) builds the engine input and texts. Inputs live in the store's `businessCase`; the Lab writes `labRecall` when a run finishes. Chronic ΔECL comes from the page results, or from a side run in event mode. **Business Case Excel (4.5.8, ADR-070).** `src/lib/export/business-case-workbook.ts` (pure) builds Summary / Inputs / Calculations; Calculations and Summary hold live Excel formulas pointing at Inputs. `xlsx.ts` writes typed formula cells; the file is saved in the browser.

**Scenario Explorer (5.1, ADR-075).** `/scenarios` → `ScenarioExplorer` (`src/components/scenarios/`). `matrixInputs` (`src/lib/scenario-explorer.ts`, pure) builds 7 chronic inputs from `engineInput`; `useSideRuns` runs them in a short-lived worker; `summariseAll` keeps group totals and the group district score per district. `scenarioMatrix`, `districtChanges`, `biggestMovers` and `heatInversion` feed the matrix, `ChangeMap` (Leaflet, bins in `src/config/scenario-explorer.ts`) and the movers table. The comparison point is page state, not store state.

**Regulatory mapping (5.2, ADR-076).** `/regulatory` → `RegulatoryMapping` (`src/components/regulatory/`). Data is static config: `src/config/regulatory-map.ts` (sources, outputs, mappings, not-covered list) mirrors METHODOLOGY §15. `src/lib/regulatory.ts` (pure) builds the matrix (`regulatoryMatrix`) and each regulator's view (`regulatoryView`). No store, worker or network use; source links open the issuers' sites in a new tab.

**Worker (2.9, ADR-044).** `src/workers/engine-api.ts` is the object exposed over Comlink (`run(input) → runEngine(input)`); `engine.worker.ts` exposes it; `engine-client.ts` gives the UI `createEngineWorker()` → `{ engine, terminate }`, where `await engine.run(input)` scores off the main thread. Input and output are plain data, copied by structured clone; nothing leaves the browser. Budget: 100k rows score in < 3 s directly and through the round trip (`engine.perf.test.ts`, CI); measured ≈ 0.3 s and ≈ 0.45 s. `pnpm bench` prints timings at 10k, 70k and 100k rows.

---

## 5. Reliability

| Failure | Behaviour |
|---|---|
| Open-Meteo down / rate-limited | Serve last cached snapshot with timestamp + warning; retry with backoff |
| LLM rate-limited (429) / provider down | Adapter tries the next provider in `LLM_FALLBACK_ORDER`; if all fail, show "AI assistant busy, try again shortly" |
| No LLM configured | Hide Ask Sanket entry point; show "AI assistant unavailable" if opened |
| Malformed upload | Validation report; nothing scored until user confirms |
| Engine error | Error boundary per page; error logged to console with input summary (no row data) |
| Missing district in upload | Row excluded with reason; totals show "excluded exposure" |
| Data file version mismatch | Startup check against `manifest.json`; blocking banner |

Determinism: seeded synthetic data, pure engine, versioned data and methodology stamped on every output.

---

## 6. Security and privacy

- No authentication in public MVP; no server-side storage
- Content Security Policy with `connect-src 'self'` only (`src/config/security-headers.ts`, wired in `next.config.ts`; ADR-072). Open-Meteo and the LLM providers are reached server-side through `/api/forecast` and `/api/ask`, which are same-origin, so the page itself never talks to another host. Also nosniff, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and a Permissions-Policy. Zod runs jitless, so no `eval` is needed
- API keys only in Vercel environment variables, never `NEXT_PUBLIC_*`
- `/api/ask` validates payload size and rejects anything resembling row-level data
- Dependency audit (`pnpm audit --audit-level=high`) at every release check (SECURITY.md §2); not yet a CI step

---

## 7. Scalability path

| Stage | Change |
|---|---|
| v0.1 MVP | Static data, browser compute, district level, Vercel Hobby |
| v0.2 | Pincode level for one pilot state (vector tiles instead of GeoJSON); flood hazard layer; drought |
| v0.3 | Backtesting module; calibrated β from historical data (private environment) |
| v1 Enterprise | Deployed in organisation cloud; Postgres + PostGIS; SSO; role-based access; audit log of runs and assumption changes; scheduled forecast jobs; API for loan origination systems |
| v2 Product | Multi-tenant SaaS; pincode climate score API; transition risk (PCAF financed emissions); life / health module; model risk management documentation pack |

Performance levers: Web Worker now (scoring, and parsing the start-up files since 4.6); `<main>` at least one screen tall, so results do not shift the footer; pre-aggregation by district × segment; vector tiles; server-side compute (Python / DuckDB) for millions of rows in enterprise.

---

## 8. Environments (see also §9 for LLM per environment)

| Env | Where | Data |
|---|---|---|
| Local | `pnpm dev` | Synthetic |
| Preview | Vercel preview per PR | Synthetic |
| Production (public) | Vercel Hobby | Synthetic + BYOD in browser |
| Enterprise (future) | Organisation cloud | Internal |

---

## 9. LLM layer (pluggable, open-model friendly)

### 9.1 Principle

The model is a swappable component. The LLM only **explains and navigates** engine results through tool calls; it never calculates risk numbers. A mid-size open model is enough.

Data privacy depends on **where the model runs**, not which model it is. Open weights (DeepSeek, Qwen, Llama, gpt-oss) can run inside an organisation's own cloud so that no data leaves it.

### 9.2 Providers

| Provider id | Endpoint style | Typical model | Use |
|---|---|---|---|
| `groq` | OpenAI-compatible | Open model, e.g. `openai/gpt-oss-120b` or a Llama / Qwen model | **Default** for public demo (free tier, fast) |
| `openrouter` | OpenAI-compatible | `deepseek/deepseek-chat:free` (DeepSeek V3) or another `:free` model | Fallback 1 (free tier, low daily cap) |
| `gemini` | OpenAI-compatible endpoint or native SDK | Gemini Flash | Fallback 2 |
| `ollama` | OpenAI-compatible (`http://localhost:11434/v1`) | Small Qwen / Llama / distilled DeepSeek | Local development, offline |
| `selfhosted` | OpenAI-compatible (vLLM / TGI / Ollama server) | DeepSeek, Qwen, Llama or gpt-oss open weights | **Enterprise** deployment inside the organisation |

Not used: DeepSeek's own hosted API / app (data leaves to an external jurisdiction; unsuitable for BFSI), Grok (current models are paid API only; released open weights are very large and not tuned for this use).

Model IDs and free-tier limits change often: read them from env vars, never hard-code; check each provider's console before a demo.

### 9.3 Adapter design (`src/lib/llm/`)

| File | Responsibility |
|---|---|
| `providers.ts` | Provider registry: base URL, auth header, model id from env |
| `adapter.ts` | Single `chat({ messages, tools })` function using the OpenAI-compatible chat-completions format; normalises responses and tool calls |
| `fallback.ts` | Tries providers in `LLM_FALLBACK_ORDER`; on 429 / 5xx / timeout (default 20 s) moves to the next; records which provider answered |
| `tools.ts` | Tool definitions over **aggregated** engine output only: `getGroupSummary`, `getEntitySummary`, `getTopDistricts`, `getDistrictDetail`, `getEventResult`, `getBacktestSummary`, `getBusinessCase` |
| `guard.ts` | Zod schema on request body; size limits on the wire and after unzipping a gzip body (ADR-081); rejects row-level fields (`loan_id`, `policy_id`, any forbidden column); refusal rules (no compliance verdicts, no individual credit decisions, no investment advice) |

Response shown in UI includes: answer, numbers cited with links to screens, provider + model used, and the exact aggregate payload sent ("data sent" disclosure).

Tool-calling fallback: if a model does not support tool calls reliably, the adapter switches to "context mode" (pre-fetched aggregate summary in the prompt, JSON answer format) for that provider.

### 9.4 Configuration (`.env.example`)

```bash
NEXT_PUBLIC_DEPLOYMENT=public          # public | enterprise

# LLM
LLM_ENABLED=true
LLM_FALLBACK_ORDER=groq,openrouter,gemini   # enterprise: selfhosted
LLM_TIMEOUT_MS=20000

GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b

OPENROUTER_API_KEY=
OPENROUTER_MODEL=deepseek/deepseek-chat:free

GEMINI_API_KEY=
GEMINI_MODEL=gemini-flash-latest

OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=qwen2.5:7b

SELFHOSTED_BASE_URL=
SELFHOSTED_API_KEY=
SELFHOSTED_MODEL=
```

### 9.5 Per environment

| Env | LLM_FALLBACK_ORDER |
|---|---|
| Local | `ollama,groq` |
| Preview / public | `groq,openrouter,gemini` |
| Enterprise | `selfhosted` only (no external providers) |

### 9.6 Model evaluation

A small fixed question set (`src/lib/llm/__tests__/eval-questions.json`, ~20 questions with expected numbers from the demo portfolio) is run against each configured provider before a release: accuracy of cited numbers, refusal behaviour, latency. Results recorded in `docs/research/llm-eval.md`. Pick the default model on these results, not on reputation.
