# Sanket: Decision Log (ADR-lite)

> One entry per significant decision. Newest at the bottom.
> Format: ID · Date · Decision · Why · Alternatives considered · Consequences

---

### ADR-001 · Dec 2026 · Product name "Sanket"
- **Decision:** Name the product Sanket ("signal / early indication"); tagline "Climate risk signals for Indian finance".
- **Why:** Captures the early-warning value; Indian, short, memorable.
- **Alternatives:** Ritu ("season"), Kshetra ("region / field").
- **Consequences:** Run a trademark / domain check before any external or commercial use.

### ADR-002 · Dec 2026 · District level for MVP, pincode later
- **Why:** Open climate data resolution (0.25°–1°) and boundary availability make districts reliable; pincode adds false precision at MVP stage.
- **Consequences:** Some intra-district variation lost (e.g., coastal vs inland parts of one district).

### ADR-003 · Dec 2026 · Precompute hazard offline; ship static JSON
- **Why:** CMIP6 / IMD processing is heavy; free hosting cannot run it; static files are fast and cheap.
- **Alternatives:** Server-side processing (cost); live data APIs (limits, latency).
- **Consequences:** Data refresh = re-run Colab pipeline and commit new versioned files.

### ADR-004 · Dec 2026 · Scoring engine runs in the browser
- **Why:** ₹0 compute; strongest privacy story (portfolio never leaves the machine); simple deployment.
- **Consequences:** Large enterprise books (millions of rows) will need server-side compute in v1.

### ADR-005 · Dec 2026 · Next.js + Vercel Hobby + Open-Meteo + free-tier LLM (superseded for the LLM part by ADR-012)
- **Why:** Free, fast to build with Claude Code, adequate for a personal non-commercial prototype.
- **Consequences:** Non-commercial terms apply; enterprise use requires a different hosting and data licence setup. Free-tier LLM and Vercel Hobby content may be used by providers, hence synthetic / aggregated data only.

### ADR-006 · Dec 2026 · NGFS scenarios proxied by CMIP6 SSPs
- **Mapping:** Net Zero 2050 → SSP1-2.6; Delayed Transition → SSP2-4.5; Current Policies → SSP3-7.0.
- **Why:** NEX-GDDP provides downscaled SSP data; NGFS physical-risk outputs are not district-level for India.
- **Consequences:** Approximation, flagged in UI (assumption A-09).

### ADR-007 · Dec 2026 · Synthetic data only on public deployment; BYOD in browser
- **Why:** Privacy, IP and provider terms.
- **Consequences:** Real-data demos happen only via local upload or a private enterprise deployment.

### ADR-008 · Dec 2026 · Multiplicative PD uplift with cap
- **Decision:** `PD_climate = PD_base × min(3.0, 1 + Σ β·h)`.
- **Why:** Simple, explainable, monotonic; cap prevents unrealistic compounding across perils.
- **Alternatives:** Logit shift (more realistic at high PD, harder to explain); per-peril max.
- **Consequences:** Revisit when calibrating on real data (v0.3).

### ADR-009 · Dec 2026 · Backtest Lab with real hazard timing and synthetic DPD
- **Decision:** Demo backtests use real IMD hazard data for 2024 heat and Dec 2023 floods, with a synthetic DPD panel containing a planted effect; real DPD only via BYOD or private deployment.
- **Why:** Shows the method credibly without real customer data; makes the "ask" for anonymised DPD concrete.
- **Consequences:** Demo results must be labelled as a method demo, never as evidence. Point-in-time leakage tests are mandatory.

### ADR-010 · Dec 2026 · Business case built in-app, exported to Excel with live formulas
- **Decision:** ROI calculator is a module fed by engine outputs; Excel export carries formulas.
- **Why:** One source of truth; finance can audit and edit in their own tool.
- **Alternatives:** Standalone spreadsheet (drifts from engine numbers).

### ADR-011 · Dec 2026 · India NBFC-sector focus; generic public build
- **Decision:** Design for Indian financial groups and the NBFC sector first; public build uses generic entity labels (NBFC, HFC, GI).
- **Why:** Clear wedge market; avoids using any real institution's name, data or branding publicly.

### ADR-012 · Dec 2026 · Pluggable LLM layer, open models first
- **Decision:** All LLM calls go through an OpenAI-compatible adapter with provider fallback. Defaults: Groq free tier (open model) → OpenRouter free (DeepSeek V3) → Gemini free; Ollama for local; self-hosted open weights (DeepSeek / Qwen / Llama / gpt-oss) for enterprise.
- **Why:** ₹0 for the demo; no vendor lock-in; free-tier limits change often so fallback is essential; the enterprise privacy story is strongest when an open-weight model runs inside the organisation's own cloud.
- **Not chosen:** DeepSeek's own hosted API (data leaves to an external jurisdiction; Indian government guidance has flagged confidentiality risks with such AI apps); Grok (current models paid-only; released open weights are very large, under restrictive or dated terms, and impractical to self-host for free).
- **Consequences:** Must maintain an evaluation question set; tool-calling quality varies by model, so the adapter supports a context-mode fallback.

### ADR-013 · Dec 2026 · MVP scope: lending in depth, insurance as exposure layer, group view
- **Decision:** MVP builds the full lending engine; insurance shows exposure and climate-shifted exposure (SI in Red today vs 2030 / 2050) with illustrative claims only; the group view combines both.
- **Why:** Insurance already runs NatCat / CAT models and has an IRDAI mandate; rebuilding catastrophe modelling would duplicate existing work and look weaker. Lending has no existing tool. The cross-entity view is the unique value.
- **Alternatives:** Lending only (loses the insurance mandate pull); insurance only (competes with NatCat, high complexity).
- **Consequences:** V1 must import NatCat outputs; claims figures in MVP are always labelled illustrative.

### ADR-014 · Dec 2026 · Release path MVP → V1 → V2 → V3 with decision gates
- **Decision:** Releases defined in RELEASE-PLAN.md; early warning moves from MVP to V1; crop (PMFBY) exposure map in V1, crop module in V2; health in V2; life in V3.
- **Why:** Keep the MVP buildable part-time in 6–8 weeks; tie later scope to real data, a sponsor and interview evidence.

### ADR-015 · Dec 2026 · MVP climate data: IMD baseline + Open-Meteo CMIP6 future; scripts the agent can run
- **Decision:** Baseline from IMD gridded data (via `imdlib` / `imddata`), ERA5 via Open-Meteo as cross-check; future from Open-Meteo Climate API (CMIP6 HighResMIP, to 2050); cyclone from IBTrACS. All fetched by pipeline scripts Claude Code can run locally, cached and throttled.
- **Why:** No logins, small downloads, fast to automate; IMD is the official Indian source.
- **Trade-off:** Open-Meteo climate models give one high-emissions pathway ending 2050, so delayed / orderly scenarios are scaled (A-17) and the 2050 window is 2041–2050. NEX-GDDP-CMIP6 SSPs replace this in V1.

### ADR-016 · Dec 2026 · Two-tool workflow: Cursor locally, Claude Code in the cloud; GitHub as handover
- **Decision:** Build with Cursor at home and Claude Code cloud sessions elsewhere. Both read CLAUDE.md. Work is handed over only through pushed branches, PRs and `docs/PROGRESS.md`. Phase 1 data downloads run locally only.
- **Why:** Flexibility without losing context; cloud sessions have limited network access by default; PRs + CI keep `main` always deployable.
- **Consequences:** One branch per task; never the same branch in both tools at once; secrets only in tool / Vercel settings.

### ADR-017 · Dec 2026 · District boundaries: LGD-coded current polygons; LGD list as master
- **Decision:** Use the LGD-coded district polygons (LGD / Bharatmaps source, CC0 community release) as primary; Survey of India OVSF/1M/7 as official cross-check; DataMeet (Census 2011) only as fallback. The LGD district list is the master; districts without a polygon inherit their parent district's polygon and scores with `confidence = "low"`.
- **Why:** DataMeet reflects Census 2011 (~640 districts, Ladakh inside J&K), while the methodology and BYOD templates use current LGD districts (~780). LGD-coded polygons join directly to templates and to real institution data.
- **Consequences:** Boundary vintage recorded in manifest; QA report lists inherited and unmatched districts; re-check when LGD changes.

### ADR-018 · Dec 2026 · Future climate from World Bank CCKP precomputed indicators (supersedes the Open-Meteo part of ADR-015)
- **Decision:** Use CCKP CMIP6 0.25° downscaled, bias-corrected climatologies (`hd40`, `r50mm`, `rx1day`; SSP1-2.6 / 2-4.5 / 3-7.0; 2020–39, 2040–59; median with p10–p90) for future change, and CCKP ERA5 `hd40` as the baseline cross-check. IMD stays the baseline.
- **Why:** The Open-Meteo free tier counts long daily series as many calls; a full India run would take months. CCKP gives the needed indicators directly as a few small files, with real SSP scenarios (no scaling, A-17 retired), 2050 centred on 2040–2059, and an uncertainty range.
- **Trade-off:** No 115.6 mm index, so future rain uses the relative change in days > 50 mm (A-18). Open-Meteo is kept only for the V1 7-day forecast.

> ADR-019 to ADR-021 were ADR-018 to ADR-020 in commit `596af2d`. The doc-pack copy in `de4c835` dropped them and reused 018 for CCKP; they are restored here unchanged apart from the number.

### ADR-019 · Dec 2026 · App scaffold on Next.js 16 and shadcn base-nova
- **Decision:** The app root is this repository. Task 0.1 uses Next.js 16.5 (App Router, `src/`, TypeScript strict, Tailwind 4) and `shadcn init -d` (preset `base-nova`, Base UI). Root layout props are typed as `{ children: ReactNode }` so `tsc --noEmit` does not depend on generated `.next` route types.
- **Why:** ARCHITECTURE.md specifies the current stable Next.js and shadcn/ui. The shadcn CLI default in Dec 2026 is base-nova. CI runs typecheck before a production build, so layout props cannot rely on files Next generates into `.next/`.
- **Alternatives:** Radix preset; keep the template's `LayoutProps` and generate types before typecheck.
- **Consequences:** UI primitives come from `@base-ui/react`.

### ADR-020 · Dec 2026 · Config units and CI gates for the scaffold
- **Decision:** Coefficients live in `src/config/`. Rates from the methodology are stored as decimals. Business-case money is stored in rupees. Insurance segments have no β. Regulatory clause rows stay empty until the methodology lists them. CI runs the TESTING.md §8 steps. The 95% engine and 70% overall coverage gates, and Lighthouse score thresholds, are not failing checks yet. Lighthouse runs via `npx lighthouse@12` on pushes to `main`. Playwright with axe runs on pull requests.
- **Why:** RULES.md requires decimal rates and rupee amounts inside the engine, while METHODOLOGY.md prints some of those same inputs as percents, percentage points, and crore.
- **Consequences:** The doc pack now includes assumption A-17. The scaffold still stops at A-16, and `methodology-values.test.ts` rejects A-17, until a later code change.

### ADR-021 · Dec 2026 · Pipeline toolchain on Python 3.11 with imdlib
- **Decision:** The offline pipeline uses a Python 3.11 virtualenv and `imdlib` 0.4. `imddata` is not installed because it requires Python ≥ 3.12. District simplification is planned with `npx mapshaper`.
- **Why:** ARCHITECTURE.md requires Python 3.11. `imdlib` downloaded the 1991–2024 rain and Tmax archives.
- **Consequences:** IMD access goes through `imdlib`'s public yearly files.

### ADR-022 · Dec 2026 · Cyclone index from IBTrACS: IMD wind, whole km/h, densified tracks, published centroids
- **Decision:** `pipeline/04_fetch_ibtracs.py` computes METHODOLOGY §3.1 with: wind = IBTrACS `NEWDELHI_WIND` (RSMC New Delhi / IMD, 3-min, knots); main tracks only (spurs dropped); missing IMD wind between two reports interpolated in time, never extrapolated; tracks with no IMD wind at any fix left out and counted in the QA report; tracks densified to 5 km steps so a pass between 3-hourly fixes is caught; wind converted to km/h and rounded to whole km/h before banding; distance by haversine from the `centroid` already published in `hazard_scores.v0.1.json` (a representative point inside the polygon). Radius, years and weights are parsed from `src/config/thresholds.ts` by `pipeline/ts_config.py`, not copied into Python.
- **Why:** The methodology names IMD categories, and IMD's own wind is the matching source. The km/h table (62–88, 89–117, ≥ 118) is IMD's knot table (34–47, 48–63, ≥ 64) rounded; without rounding, 48 kt (88.9 km/h) would drop a band. One centroid per district keeps the index and the app consistent. Reading the TS config keeps one source for coefficients (RULES §2.2).
- **Alternatives:** Fill storms with no IMD wind from the US (JTWC) 1-min wind × 0.889 (median IMD/US ratio in the file). The QA report shows this changes 55 districts, mostly up to +0.13 in Odisha and West Bengal; the 1999 super cyclone and Fani are already included either way. Left for the product owner.
- **Consequences:** 63 of 453 main tracks in 1980–2024 carry no IMD wind and score 0. Cyclone scores (§3.2) are merged into `hazard_scores` in task 1.6. Pipeline venv must be Python 3.11 (`test_python_311`).

### ADR-023 · Dec 2026 · Island rain excluded and reported; missing peril never counts as 0
- **Decision:** Rain is excluded for Lakshadweep (553), South Andamans (602), Nicobars (603) and North and Middle Andaman (632). Approved exclusions live in `pipeline/reference/excluded_perils.csv` with a reason; the build stops on any null not on that list. Excluded scores are null with `partial_hazard = true`, confidence `low`, and the reason in `excluded_perils`. The engine (Phase 2) computes composite scores over the perils with data, renormalising the β weights, and the PD-uplift sum over those perils only, with the `partial_hazard` flag carried to every output. The map shows the peril grey with "No reliable rain data". Other districts with no IMD cell inside the polygon are filled from the nearest IMD cell within one grid step (Tmax 111 km, rain 28 km), else CCKP ERA5 `hd40` for heat, with confidence `medium`: Anjaw heat (IMD cell 82 km) and the three Andaman and Nicobar districts' heat (ERA5).
- **Why:** The nearest IMD rain cell is 194 km from Lakshadweep and 909–1,373 km from the Andaman and Nicobar districts, and CCKP ERA5 has no count of days ≥ 115.6 mm. Any number would be invented. RULES §2.6: exclude and report.
- **Alternatives:** ERA5 days > 50 mm as a proxy (a methodology change); a fixed score such as the national median. Both rejected by the product owner.
- **Consequences:** For PD uplift the excluded peril simply has no term, which gives the same number as h = 0; the difference is that the output is flagged and never displays the peril as 0. Methodology stays v0.1: no existing formula, threshold or coefficient changed; this defines how missing input is handled. The contract test allows nulls only for these four districts.

### ADR-024 · Dec 2026 · Replace the "hothouse ≥ orderly in ≥ 90% of districts" check (A-20)
- **Decision:** Accept for the MVP that CCKP scenario medians use different model sets (assumption A-20). Replace the TESTING.md §6 check with (i) the all-India unweighted mean of 2050 hothouse heat ≥ 2050 orderly heat and (ii) 2050 hothouse heat ≥ 2030 hothouse heat in ≥ 90% of districts, both on raw median hot days. The hothouse − orderly distribution stays in the QA report as information.
- **Why:** The former check failed at 82.1% (82.2% after the null fill). Of 771 districts, 148 reverse on raw hot days: 45 within 1 day, 33 within 0.5 day, 75 by more than 2 days, minimum −5.82 days; percentiles p5 −3.99, p50 +0.18, p95 +2.94. Reversals: Uttar Pradesh 60, Bihar 38, West Bengal 18, Jharkhand 13, others ≤ 3. The difference equals CCKP SSP3-7.0 minus SSP1-2.6 `hd40` 2040–2059 medians, which are taken over 24 vs 28 models (SSP1-2.6 adds HadGEM3-GC31-LL, HadGEM3-GC31-MM, KIOST-ESM, NESM3; the 1995–2014 reference has 29). Part of the gap is model composition, not forcing, so a per-district ordering test is not a valid check of the pipeline.
- **Results of the new checks (2026-12-16 build):** (i) pass, 26.81 vs 26.44 hot days/yr over 771 districts; (ii) pass, 100.0% (0 below, 194 equal).
- **Alternatives:** Recompute now on the 24 models common to all scenarios and the reference (per-model CCKP files); moved to V1 (RELEASE-PLAN §4.3).
- **Consequences:** PRD M6 shows the A-20 caveat. V1 recomputation retires A-20 and can restore a per-district ordering check.

### ADR-025 · Dec 2026 · District crosswalk applied: dissolve, inherit, flag, outline only
- **Decision:** `pipeline/crosswalk.py` reconciles the 2026-12-16 LGD master (790) with the 2023-12-11 polygons using `pipeline/reference/district_crosswalk.csv` (29 rows, product-owner reviewed). (1) The 10 abolished districts that still have polygons (9 Rajasthan, Shahdara) are dissolved into their primary parent, and the parent's values are recomputed on the dissolved shape; the secondary parent is not used for a dissolve. (2) The 19 master districts with no polygon inherit their parent's values, or the mean of two parents (Bichom, Central North), with confidence `low`, `inherited_from` = list of parent LGD codes, and no centroid of their own; the cyclone index follows the same rule. (3) Mahe (599) and Yanam (601) are not on the master under any spelling or code; they are valued from their own polygons, flagged `on_lgd_master = false`, kept on the map, left out of the 790 count and out of the score distribution (they are scored against the master districts' baseline). They are not merged into Puducherry district. (4) Muzaffarabad and Mirpur (polygon code 0) stay in `districts.topo.json` as outline features (`in_analysis = false`) and are not analysed. Two parent names are aliases confirmed by the product owner: Sri Ganganagar = Ganganagar (100), Leh = Leh Ladakh (9). Sankoo's parent (Kargil) is from geography, not a notification.
- **Why:** The ±2% district-count check failed at 771 of 790, and DATA.md §1.2 already requires parent inheritance. Keeping Mahe and Yanam out of the reference distribution means no other district's score depends on two polygons that the master does not list. The build stops on any crosswalk name that does not resolve, any master district with neither a polygon nor a row, and any new district that already has a polygon, so nothing is guessed silently.
- **Alternatives:** The official LGD "Download Only Modifications" report; it could not be fetched from the cloud session and the product-owner's machine. The crosswalk is recorded in `manifest.json` as provisional, to be replaced by that report before any pilot. Area-weighted splits of the parent polygon for new districts: no source polygons, so not done.
- **Consequences:** 790 of 790 master districts valued (771 own polygon, 9 of them dissolved; 19 inherited), plus Mahe and Yanam flagged; 792 records. Dissolving moves the 9 parents' values (largest: Sawai Madhopur rain scores, about −13 points once Gangapurcity is added) and shifts other districts' percentile scores by at most 0.26 points (mean 0.02). Cyclone index unchanged for every own-centroid district. `make_valid` line slivers are dropped (`polygonal`), and mapshaper imports with `snap` (0 unrepaired intersections, against 1 before). TopoJSON 1.53 MB from mapshaper, 2.88 MB after the commit hook's Prettier formatting (budget < 3 MB).

### ADR-026 · Dec 2026 · Cyclone merged into hazard_scores (task 1.6)
- **Decision:** `hazard_build.py` computes the cyclone index itself at each own-polygon district's published centroid, with the same `ibtracs.py` code and IBTrACS file as `04_fetch_ibtracs.py`; a contract test checks that `raw.cyclone.baseline` equals `cyclone_index.v0.1.json` for all 792 records. Score per METHODOLOGY §3.2: percentile rank over the LGD master districts with their own polygon (zero → 0); Mahe and Yanam are scored against that distribution; inherited districts take the mean of their parents' scores and index (as for heat and rain). Future raw = baseline × `HAZARD.cycloneFutureMultiplier` (1.0, A-08), read from `src/config/thresholds.ts`, so every horizon and scenario equals the baseline score. Confidence is still set by the heat and rain grid cells: the cyclone index is defined at the centroid, so it is not a "centroid fallback" under §3.5.
- **Why:** Computing in the build removes the order dependency (04 reads centroids from `hazard_scores`, the build needs cyclone values), and the agreement test stops the two files drifting.
- **Alternatives:** Have the build read `cyclone_index.v0.1.json`; rejected because a boundary change would leave it stale until 04 re-ran.
- **Consequences:** `perils_omitted` is now empty. As specified, all 237 exposed own-polygon districts score > 70 (Red): 536 of 773 are 0, so the lowest non-zero score is 76.9 (one cyclonic storm in 45 years, for example Birbhum, Lohardaga). Raised with the product owner as a methodology question; resolved by ADR-027 (v0.2).

### ADR-027 · Dec 2026 · Methodology v0.2: cyclone ranks among exposed districts only
- **Decision:** Product owner, 2026-12-16. METHODOLOGY §3.2 for `cyclone`: zero index → 0; otherwise percentile rank (and future ECDF) among districts with `cyclone_index > 0`. Heat and rain unchanged (rank over all districts). Methodology version bumped to **v0.2** (`src/config/version.ts`, METHODOLOGY.md, `methodology_version` in every data file and `manifest.json`); the pipeline now reads the version and the RAG bounds from `src/config/` instead of hard-coding them. Data file names keep `.v0.1.json`: the file schema did not change, and renaming would touch every consumer for no content change.
- **Why:** Under v0.1, 536 of 773 own-polygon districts are 0, so every exposed district scored ≥ 76.9 (Red), including 58 with one cyclonic storm in 45 years; Puri and Birbhum read the same in RAG terms.
- **Alternatives:** Keep v0.1 and explain it in the UI; scale by the index (index / max × 100). Rejected by the product owner.
- **Consequences:** Exposed districts now score 24.6–100: Green 58, Amber 106, Red 73 (of 237 incl. Mahe, Yanam). Spot-check: Puri 89.4, Ganjam 92.4, Chennai 94.9, Nellore 82.6, Jaipur 0, Bhopal 0. Cyclone index values unchanged. Golden tests G-01–G-10 take H as input and are unaffected. Heat shows a milder version (208 zero districts; lowest non-zero heat score 27.0, Green); left as is.

### ADR-028 · Dec 2026 · Event windows: daily district series, one record per day
- **Decision:** `pipeline/13_event_windows.py` writes `public/data/hazard_daily_events.v0.1.json` from IMD gridded daily data: Tmax 1 Mar – 31 Jul 2024 (`heat_2024`) and rainfall 1 Nov – 31 Dec 2023 (`chennai_floods_2023`), area-weighted district means over the crosswalk polygons (same method as the baseline), nearest cell within one grid step where no cell is inside, inherited districts = parent mean, islands null. One variable per window (the peril the acute rule uses). Each day is a record `{date, values[]}` with values in `district_codes` order, so the backtest loader filters by `as_of` on dates. Monthly hot days 2023–2024 and the 1991–2020 mean per calendar month are in the same file for the DPD generator. Thresholds (hot day, §7 Amber/Red, acute n-days and window) are read from `src/config/thresholds.ts`. The file is written one day per line and listed in `.prettierignore`, because Prettier puts each number on its own line (3.5 MB instead of 1.15 MB).
- **Why:** A per-district-per-day record would repeat 170k keys; per-day records keep the date on every record (DATA.md §3.6, METHODOLOGY §12.1) at a third of the size. 2023–2024 IMD files were re-downloaded into this container (task 1.2 scope, same source).
- **Alternatives:** Both variables in both windows (doubles the size; no use for rain in the heat window or Tmax in the flood window); a state-only Chennai window (the preset may extend to Andhra Pradesh).
- **Consequences:** Pre-specified checks pass (Chennai 180.8 mm on 3–5 Dec 2023; Tirunelveli 394.9 mm on 17–18 Dec; Tmax ≥ 45 °C in Rajasthan, Uttar Pradesh and Delhi in May–June 2024; Wayanad never ≥ 42 °C), and the monthly 1991–2020 hot days sum to the published annual baseline exactly. With the default acute rule (≥ 3 days ≥ Amber in 14 days), 376 districts flag in the heat window but **0** in the flood window (Chennai has 1 day ≥ 115.6 mm; 27 districts have ≥ 1 day, 2 have ≥ 2). Raised with the product owner; resolved by ADR-029 (v0.3).

### ADR-029 · Dec 2026 · Methodology v0.3: acute flag needs 1 day for rain, 3 for heat
- **Decision:** Product owner, 2026-12-16. METHODOLOGY §12.2 acute rule: `n_days` per peril, heat 3, rain 1, in the same rolling 14-day window. `BACKTEST.acuteMinDays` becomes `{ heat: 3, rain: 1 }` in `src/config/thresholds.ts`; the pipeline reads it (`ts_config.event_thresholds`). Methodology version **v0.3**; every data file and the manifest are re-stamped (content otherwise unchanged).
- **Why:** Floods arrive in one or two extreme days. With 3 days, the Dec 2023 flood window flagged no district, Chennai included (1 day ≥ 115.6 mm). Heat waves last days, so 3 days still filters single hot days.
- **Alternatives:** A rolling rain total (needs a new threshold); keep 3 days and explain it in the Backtest Lab. Rejected by the product owner.
- **Consequences:** Flood window: 27 districts flag (Andhra Pradesh 12, Tamil Nadu 10, Telangana 2, Puducherry 2, Kerala 1); Chennai, Kancheepuram and Thiruvallur on 4 Dec 2023, Nagapattinam and Karaikal on 14 Nov. Heat window unchanged (376). New pre-specified check: Chennai flags by 4 Dec 2023 (pass). Golden tests G-01–G-10 are unaffected (no backtest golden yet).

### ADR-030 · Dec 2026 · Manifest: outputs with checksums, toolchain, one IMD entry
- **Decision:** `pipeline/90_manifest.py` runs last and completes `public/data/manifest.json`. It keeps the source entries the fetch scripts write, replaces `imd-event-windows` with one `imd-gridded` entry (URLs, 1991–2020 baseline and 2023–2024 event years, resolution, citations), and adds: `outputs` (every `public/data/` file with size and SHA-256, record counts, methodology version, producing step, last commit of its scripts, source ids), `toolchain` (Python and installed package versions checked against `requirements.txt`; Node, pnpm, Prettier, mapshaper), `build` (HEAD commit and whether `pipeline/` and `src/config/` were clean), `lgd_master_as_of` and `boundary_depiction` (RULES §9). Every source carries a licence or a licence status; where the licence is not stated by the publisher (IMD) the entry says so instead of guessing. Checksums are over LF-normalised bytes; the script first runs the repository's Prettier on the `*.json` files the commit hook formats, so the hash matches what is committed. An unregistered file in `public/data/` stops the script. `src/data/manifest.contract.test.ts` checks all of this in CI.
- **Why:** DATA.md §1.1 (URL, date, package version, script commit), SECURITY checklist (every source, URL, date, licence, attribution), ARCHITECTURE §11 (startup check against the manifest), TESTING (district count ±2% of the manifest). Hashing after Prettier and normalising CRLF avoid false mismatches from the commit hook and from Windows checkouts (no `.gitattributes`).
- **Alternatives:** Add `.gitattributes` with `-text` for `public/data/` (changes line-ending behaviour for the Cursor machine; not needed with normalised hashes); a script commit per output from inside each script (each would need to know its own commit before it is made).
- **Consequences:** Any change to a data file without re-running `90_manifest.py` fails CI (checksum test). `build.pipeline_and_config_clean` is false when the manifest is generated from uncommitted pipeline changes, as now (the script itself is new); the per-output `script_commit` is the authoritative link. IMD terms of use are an open item before any pilot.

### ADR-031 · Dec 2026 · Synthetic portfolio and DPD generator
- **Decision:** Product owner, 2026-12-16: place the synthetic portfolio by **WorldPop 2020** (1 km, UN-adjusted, CC BY 4.0) summed over our current district polygons (`05_fetch_population.py`; per-district table committed under `pipeline/reference/`), with density for the urban/rural tilts; accept the §12.5 demo values (base DPD, season, shock 1.5–3.0 pp) without a version change. Engineering choices: generator settings in `src/config/synthetic.ts`, read by the pipeline through `ts_config.ts_object`; log-normal tickets with the DATA.md ranges as 5th–95th percentiles; coastal clusters as explicit district lists (the v0.2 cyclone score is above 70 for 16 districts in each of Odisha and Tamil Nadu, including inland ones such as Dhenkanal and Namakkal); districts without a polygon share the parent's population equally; scripts numbered 20/21 as in DATA.md §2 (§4 said 05).
- **Why:** DATA.md §4 asks for population weighting and the repo had none. A gridded source sums cleanly over the 2026 boundaries; Census 2011 would leave 152 post-2011 districts to split by hand.
- **Alternatives:** Census 2011 totals; no population (equal weights). Rejected by the product owner.
- **Consequences:** One more source in the manifest (`worldpop-2020`). With the §12.5 κ values and the real 2024 hot days (largest monthly excess ≈ 10 days, 90th percentile ≈ 4.7 days), the planted effect is at most ≈ 1.2 pp for MSME, below the 1.5 pp stress threshold, so the demo backtest separates hot districts only weakly. Resolved by ADR-032 (κ calibrated, v0.4). Population source changed to GHSL by ADR-032.

### ADR-032 · Dec 2026 · Methodology v0.4: demo κ calibrated to backtest targets; GHSL population
- **Decision:** Product owner, 2026-12-16. (1) Raise the demo DPD κ (A-16, METHODOLOGY §12.5), calibrated to targets for the 2024 heatwave demo backtest: recall 65–80%, precision 50–70%, median lead time of a few weeks, keeping ε and the non-climate shocks. `pipeline/22_calibrate_kappa.py` scales the v0.3 κ by one level factor λ (grid 1.0–8.0, step 0.25) and picks λ nearest the middle of both bands on seed 7: **λ = 3.5 → κ MSME 0.42, 2W 0.35, consumer 0.14, home 0.035** pp per excess hot day. Methodology **v0.4**; every data file and the manifest re-stamped (content otherwise unchanged). §12.3 now states the observation window for a district that is never flagged (months 1–3 after the season start, 1 April for heat), which the calibration needed and the engine will use. The PRD M12 method-demo banner is unchanged. (2) WorldPop's server returned empty replies on every attempt; population comes from **GHSL GHS-POP R2023A, epoch 2020, 1 km** (European Commission JRC, CC BY 4.0), the 14 Mollweide tiles covering India (47 MB, host `jeodpp.jrc.ec.europa.eu`), summed per district after reprojecting the polygons.
- **Why:** With the v0.3 κ and the real 2024 hot days (largest monthly excess ≈ 10 days), the planted effect stayed below τ = 1.5 pp: the demo backtest gave recall 51%, precision 16%, lift 1.1, so it could not show the method working. One level factor keeps the segments' documented relative sensitivity (MSME > 2W > consumer > home) and avoids fitting four numbers to one noisy draw.
- **Alternatives:** A flat 2.5× (not tied to targets); per-segment fits (overfit to seed 7, and would make home loans as heat-sensitive as MSME); lowering τ (changes the stress definition users edit); removing shocks (no realistic misses or false alarms).
- **Consequences:** Seed 7: recall 72.8%, precision 60.1%, lift 2.8, median lead 2.3 weeks, exposure-weighted recall 78.6% (TP 227, FP 151, FN 85, TN 314 of 777 lending districts). On DPD seeds 101–120 the same κ stays in target 20 of 20 (recall 69–77%, precision 57–64%). Lead time is short by construction: most flags fall in May and the 1-month lag puts the stress in June. Per segment, consumer and home loans show weak separation (precision 18% and 12%), as their κ is small. GHSL total for the 792 records: 1,397.4 million (2020); no district without population. Golden tests G-01–G-10 and the B-series fixtures do not use κ; the config test (`methodology-values.test.ts`) and the version tests now expect v0.4.

### ADR-033 · Dec 2026 · BYOD templates generated from one column spec
- **Decision:** The template columns (type, required, allowed values, range, rule) live in `src/data/templates.ts` as a data-only literal. `pipeline/25_templates.py` reads it (via `ts_config.ts_object`, now safe for colons and commas inside strings) and writes the four CSV templates, `district_codes.csv` and a generated `data_dictionary.md`; the upload schemas (2.1) and screen (3.6) will use the same literal. Templates carry a few example rows (IDs `EXAMPLE-…`, values from the synthetic book, Chennai) with an instruction to delete them. `secured` defaults per segment are now explicit (`securedByDefault`: home and two-wheeler true, MSME and consumer false), equal to the segments with γ in §6.2, and a test keeps the two in step. Blocked column names are a word list (`FORBIDDEN_COLUMN_TERMS`) matched word by word (`isForbiddenColumn`), so `customer_name` and `PAN` block while `district_name` and `company_segment` pass; `pincode` is not blocked (a location, used in V2). Behaviour for cases the docs left open was proposed here and revised by the product owner (below).
- **Why:** PRD M2 asks for downloadable templates and a data dictionary that match what the upload accepts; one spec avoids the template, dictionary and parser drifting apart. Example rows show units (whole rupees, decimals) better than prose.
- **Alternatives:** Hand-written CSVs and dictionary (drift); header-only templates (units unclear); an XLSX workbook (binary file and SheetJS/openpyxl output to maintain; upload of XLSX is still supported per M2).
- **Consequences:** Contract tests check headers against the spec, example rows against their own rules, the district list against `hazard_scores`, and the dictionary against every column and blocked word. The upload screen should warn when IDs start with `EXAMPLE-` (note for 3.6).
- **Revision (product owner, 2026-12-16):** Secured defaults, `pincode` not blocked, CSV-only templates and the `EXAMPLE-` warning approved as proposed. Three changes: (1) `secured = true` in a segment without γ (e.g. `NBFC_MSME`) applies no LGD haircut and warns "no collateral haircut defined for this segment" (`collateralHaircut`, V-15). (2) The row-level PD rule is replaced by column-level detection for `pd_base`, `lgd_base` and `dpd30_rate`: if every value is in [0, 100] and at least one is above 1, the column is percentages, divided by 100, with a warning; otherwise values outside [0, 1] are rejected (`readRateColumn`, V-02, V-10, V-11). A mixed column (0.45 and 65) is therefore read entirely as percentages. (3) DPD history: fewer than 13 months, or no month with a same-month-last-year value, is rejected; 13–23 months runs with a warning; only months with a same-month-last-year value are evaluated and their count reported (`dpdCoverage`, V-12 to V-14). Rules in `src/data/upload-rules.ts`, thresholds in `UPLOAD_RULES` (`src/config/thresholds.ts`); template rules and `data_dictionary.md` updated to match.

---

### ADR-034 · 2026-12-16 · One QA run over committed files (ROADMAP 1.12)
- **Decision:** `pipeline/30_qa.py` runs 17 blocking checks (`qa_checks.py`, IDs H-01–H-08, M-01–M-03, E-01, S-01–S-04, X-01) on the committed files only (public/data, pipeline/reference, src/config), draws six review plots into `pipeline/qa/review/` and writes `pipeline/qa/qa_summary.md` with a review checklist for the product owner. It exits non-zero on any failure. The same rules are TS contract tests in `src/data/*.contract.test.ts`, which CI runs; the map layer, raw metrics and sample points got their own contract test (`map-layer.contract.test.ts`). The scenario checks use own-polygon districts only (773), as the hazard build does; inherited districts repeat their parent.
- **Why:** QA was spread over the build scripts, several of which need the IMD, CCKP or GHSL caches. A run over committed files works on any clone, gives one place to look before merging new data, and gives the plots TESTING.md §6 asks to be reviewed.
- **Alternatives:** Run the Python QA in CI (needs geopandas, matplotlib and the population table in CI; heavier, and duplicates the TS contract tests); keep checks only inside build scripts (needs caches, no single report).
- **Consequences:** Run order ends `… → 90_manifest.py → 30_qa.py`. CI does not run Python; the TS contract tests are the CI gate and `30_qa.py` is the pre-merge gate for data changes. ROADMAP 1.12 is ticked once the product owner accepts the six plots.

---

### ADR-035 · 2026-12-16 · Zod 4.6.7 for data schemas (ROADMAP 2.1)
- **Decision:** Product owner, 2026-12-16: add `zod` 4.6.7 (MIT, no dependencies) as a runtime dependency, pinned exactly. `src/data/schemas.ts` holds one schema per upload row (loans, policies, aggregated, DPD history) and per static file in `public/data/` (hazard scores, raw metrics, cyclone index, daily events, boundaries, sample points, manifest), and exports the inferred types (`Loan`, `Policy`, `DistrictHazard`, …). Peril, horizon, scenario and confidence lists move to `src/config/dimensions.ts`. Upload cells arrive as text: blanks are missing (never 0 or false), numbers are parsed strictly ("12,00,000" is an error), `true`/`false` in any case, district codes digits only. Row rules: amounts ≥ 0, rates in [0, 1] (after the column-level percent rule, ADR-033), the entity must hold the segment, a district code or both district and state names, lending aggregated rows need PD and LGD while insurance rows must leave them blank, `secured` blank → segment default, `collateral_insured` blank → false. File-level rules (percent columns, DPD length, blocked columns, unique ids, known district codes) stay in `upload-rules.ts` and `privacy.ts` and run before the row schemas in the upload step (3.6).
- **Why:** ARCHITECTURE §2 names Zod for validation shared by upload and engine inputs; one schema gives the parser, the error messages and the TypeScript types. Zod 4 is current, has no dependencies and supports the exact records and pipes the files need.
- **Alternatives:** Hand-written validators (types and checks drift); Valibot (smaller, but not the documented stack); Zod 3 (older API, larger).
- **Consequences:** A test keeps every row schema's columns and allowed values equal to `TEMPLATES`. `schemas.contract.test.ts` parses every JSON file in `public/data/`, every synthetic CSV row and every template example row, and fails if a new data file has no schema. Insurance rows in an aggregated upload with a PD or LGD value are rejected (the template says leave blank) rather than silently ignored. Zod quirk recorded in the code: `.optional()` checks for undefined before an inner preprocess, so optional cells convert blanks first. Engine output types come with the engine (2.5–2.7).

---

### ADR-036 · 2026-12-17 · Hazard layer; insurance composite weights from damage ratios, methodology v0.5 (ROADMAP 2.2)
- **Decision:** `src/engine/hazard.ts` implements METHODOLOGY §3.4 and the event-mode hazard of §6.1: `districtPerilScores` (horizon × scenario, baseline ignores the scenario, excluded perils absent, never 0), `compositeScore` (weights renormalised over the perils with data, result flagged `partial` with the missing perils), `allPerilsScore` (max), `ragBand` (Green < 40, Amber 40–70, Red > 70), `eventPerilScores` (footprint districts get the event intensity for the event peril, everything else 0; the intensity applies even where the chronic data excludes that peril), `hazardFactors` (h = H / 100) and `indexHazard`. Weights are passed in, so edited assumptions (M8) flow through. Product owner, 2026-12-17: insurance lines have no β, so their composite weights are the Red damage ratios of §6.4 (motor rain 1/3, cyclone 2/3; property rain 3/11, cyclone 8/11; heat 0), assumption A-21, **methodology v0.5**. Data files, dictionary and manifest re-stamped v0.5; values unchanged.
- **Why:** The insurance EWCRS, "SI in Red districts" (§6.6) and CI10 need a composite score per line, and §3.4 defined one for lending only. Damage-ratio weights match how claims are computed and keep heat (damage ratio 0) from making inland districts Red for insurance.
- **Alternatives:** Max of perils (heat would dominate insurance scores although heat claims are 0); equal rain and cyclone weights (ignores that cyclone damage ratios are 2–2.7× higher); a separate editable weight table (one more assumption to keep consistent with the damage ratios).
- **Consequences:** A weighted mean is clamped to the range of the scores it averages, which removes float drift at band edges (all perils at 40 gave 39.999…, Green, for 2W). An insurance district whose only data is heat scores 0, flagged partial. Hotspot CRS (§6.5) is left to 2.5. Tests: `src/engine/__tests__/hazard.test.ts` (unit, P-01 and P-02 properties), `hazard.data.test.ts` (all 792 districts scored for every segment, horizon and scenario; only the 4 approved exclusions partial).

---

### ADR-037 · 2026-12-17 · Credit layer; climate PD floored at the base PD, methodology v0.6 (ROADMAP 2.3)
- **Decision:** `src/engine/credit.ts` implements METHODOLOGY §6.1–6.3: `pdUplift` (U = min(3, 1 + Σ β h) over the perils with data), `climatePd`, `climateLgd` (secured loans in a segment with γ; rain and cyclone only; insured collateral halves the haircut; capped at 1) and `creditLoss` (ECL base, ECL climate, ΔECL, cap flags, `partial` with the missing perils that have a positive β, or γ for secured loans). Hazard comes in as 0–100 scores, so chronic and event mode use the same function (event mode passes `eventPerilScores`). β, γ and the caps are passed in (`DEFAULT_CREDIT_INPUTS` from `src/config`), so edited assumptions (M8) flow through. Product owner, 2026-12-17: `PD_climate = max(PD_base, min(0.99, PD_base × U))`, assumption A-22, **methodology v0.6**. Data files, dictionary and manifest re-stamped v0.6; values unchanged.
- **Why:** Uploads accept any base PD in [0, 1] (DATA §3.2). With the cap as written, a base PD above 0.99 gave a climate PD below the base PD and a negative ΔECL, against §6.3 ("always ≥ 0") and P-03. The floor changes nothing for base PDs ≤ 0.99 (all synthetic data: 0.5–6%).
- **Alternatives:** Reject base PDs above 0.99 at upload as effectively defaulted (Stage 3, outside the 12-month model); keep the formula and let ΔECL go negative (rewrite §6.3 and P-03).
- **Consequences:** P-02 now reads PD_climate ≤ max(0.99, PD_base). Inputs outside their ranges (PD or LGD outside [0, 1], negative or non-finite EAD, β or γ, scores outside 0–100, U < 1) throw `RangeError`; the upload layer already rejects such rows. Tests: `credit.golden.test.ts` (G-01, G-02, G-05 to G-08 to 6 decimal places in ₹ crore), `credit.test.ts` (unit, P-01, P-02, P-03, P-05, P-06, P-07, P-08). P-04 and P-09 (sums) come with `aggregate.ts` (2.5).

---

### ADR-038 · 2026-12-17 · Insurance layer: event claims and chronic AAL (ROADMAP 2.4)
- **Decision:** `src/engine/insurance.ts` implements METHODOLOGY §6.4 with no formula change: `damageRatio` (band from the RAG thresholds, so intensity 40 and 70 are Amber, below 40 is 0, heat 0), `eventClaims` (SI × DR inside the footprint, 0 outside; returns the damage ratio used) and `annualExpectedLoss` (Σ over rain and cyclone of SI × DR_red × f × h). A missing rain or cyclone score has no term and flags the result `partial`; a missing heat score is not flagged, because heat is not in the AAL. Every output carries `illustrative: true` (§6.6, TESTING I-04). Damage ratios and frequencies are passed in (`DEFAULT_INSURANCE_INPUTS` from `src/config`), so edited assumptions flow through. Methodology stays v0.6.
- **Why:** One damage-ratio lookup for both event claims and the composite weights (A-21) keeps the bands identical across the app. Taking `EventSpec` directly mirrors the §6.4 formula.
- **Alternatives:** Pass event mode as per-peril scores, as the credit layer does (equivalent result, less readable for a single-peril formula); treat any missing peril, heat included, as partial (would flag inland districts for a peril that cannot change the AAL).
- **Consequences:** Out-of-range inputs (negative or non-finite SI, damage ratio outside [0, 1], negative frequency, score or intensity outside 0–100) throw `RangeError`. Tests: `insurance.golden.test.ts` (G-03, G-09, G-10, I-04), `insurance.test.ts` (unit; bounds, monotonicity, P-05, SI scaling, P-08). Climate-shifted exposure (SI in Red, I-01 to I-03) comes with 3.4b; group event loss G-04 with `aggregate.ts` (2.5).

---

### ADR-039 · 2026-12-17 · Group aggregation; group district score and top decile, methodology v0.7 (ROADMAP 2.5)
- **Decision:** `src/engine/aggregate.ts` implements METHODOLOGY §6.5 over scored rows (one per loan, policy or aggregated row): `totals` (exposure, ECL base and climate, ΔECL, insurance loss, loss = ΔECL + insurance loss, EWCRS and its band, unscored exposure, partial rows), `aggregate` (by district, segment, entity and group, ordered by key), `districtScores`, `concentrationIndex` (CI10), `topDecileDistricts` and `groupHotspots`. Insurance loss is event claims in event mode and AAL in chronic mode; the caller (`runEngine`, 2.7) fills the right one. Product owner, 2026-12-17: the group district score is the exposure-weighted CRS of the segments in the district (A-23), used for CI10 and the hotspot Red test; an entity's top decile is the top ⌈10%⌉ of the districts where it has exposure, ties at the cut-off included (A-24). **Methodology v0.7.** Data files, dictionary and manifest re-stamped v0.7; values unchanged.
- **Why:** §6.5 says "its CRS is Red" and "highest composite hazard score", but each segment has its own CRS (§3.4, A-21). Weighting by exposure judges a district by what the group holds there and is the EWCRS formula already in §6.5. Ranking among exposed districts keeps the decile meaningful for books spread over few districts.
- **Alternatives:** All-perils max (matches the map but lets heat make insurance-only districts Red); Red for any segment (most conservative, flags the most districts); top decile of all 792 districts (almost every district qualifies for a small book).
- **Consequences:** EWCRS is clamped to the range of the scores it averages (as in 2.2), so band edges hold. Rows without a score (no peril with data) count in exposure but not in EWCRS and are reported as `unscoredExposure`. CI10 ties break by district code; hotspots sort by exposure. P-09 holds when the loans in an aggregated row share LGD and collateral flags and no cap binds: an aggregated row carries one EAD-weighted PD and LGD, and ECL is not linear in their product otherwise; the test states this. Tests: `aggregate.test.ts` (G-04, unit, P-04, P-05, P-09, bounds). CI10 by line and SI in Red (I-01 to I-03) use these functions in 3.4b.

---

### ADR-040 · 2026-12-17 · "Why this score": peril contribution to the climate risk score, methodology v0.8 (ROADMAP 2.6)
- **Decision:** `src/engine/explain.ts`: `perilContributions(scores, weights)` gives each peril's points `c_p = w_p × H_p` (weights renormalised over the perils with data, as in `compositeScore`) and share of the segment's composite score, largest first, ties in peril order; missing perils are absent and flagged `partial`. `combineDrivers` weights rows' points by exposure so a district's contributions add up to the group district score (A-23); `explainByDistrict` returns `Record<district_code, Driver[]>` for the engine output (ARCHITECTURE §4). Product owner, 2026-12-17: option A, score contributions (A-25); the UI labels them "Contribution to climate risk score" in points and %, never rupees (`EXPLAIN` in `src/config/explain.ts`, PRD M3); rupee attribution of ΔECL / claims by peril (option C, pro-rata with a rule for when the PD cap or LGD limit binds) is a V1 backlog item (RELEASE-PLAN §4.3). **Methodology v0.8**; data files, dictionary and manifest re-stamped, values unchanged.
- **Why:** contributions to the score add up exactly and need no new assumption. Because lending weights are β, the shares equal each peril's share of the PD uplift Σ β × h, so they also say which peril drives the credit overlay. A rupee split is not additive when the PD cap (A-03), the floor (A-22) or the LGD limit binds and needs its own rule.
- **Alternatives:** Share of the loss (option B: rupees, needs an apportionment rule); both (option C: more to define, test and explain now).
- **Consequences:** Found and fixed while testing: `totals()` (2.5) computed scored exposure as exposure − unscored, which lost a small scored row next to a large unscored one; it now sums scored exposure directly (regression test). The district property (P-10) uses exposures of 0 or ≥ ₹0.01: at subnormal exposures (≈ 5e-324) exposure × points underflows to 0. Tests: `explain.test.ts` (worked example, missing perils, zero weights, ties, P-10, lending shares = PD-uplift shares, determinism).

---

### ADR-041 · 2026-12-17 · runEngine; scores stay chronic in event mode, methodology v0.9 (ROADMAP 2.7)
- **Decision:** `src/engine/index.ts`: `runEngine(input): output` per ARCHITECTURE §4. `scoreExposures` turns loans and policies into scored rows: chronic mode uses the chronic hazard for the horizon and scenario (ΔECL, AAL); event mode uses the footprint (ΔECL with event `h_p`, event claims). Then `aggregate` (§6.5), `explainByDistrict` (A-25) and meta. Product owner, 2026-12-17: in event mode the scores, EWCRS, CI10, hotspots and drivers stay chronic; only losses use the event (A-26) → **methodology v0.9**; data files, dictionary and manifest re-stamped, values unchanged. Assumptions are one `EngineAssumptions` object (credit β, γ, caps; insurance damage ratios, frequencies); composite weights derive from it (`hazardWeightInputs`), so an edited β or damage ratio moves both the losses and the score. `isCustomAssumptions` compares deeply with the defaults. `computedAt` and `dataVersion` come from the caller, so the engine stays pure.
- **Why:** event-only scores would be 0 outside the footprint, making EWCRS and hotspots meaningless and different between modes. One assumptions object avoids two copies of β and damage ratios drifting apart. ARCHITECTURE §5 asks for unknown-district rows to be excluded with the exposure shown.
- **Alternatives:** Event scores (only footprint districts can score or be hotspots); passing a clock into the engine (breaks purity, RULES); dropping unknown-district rows silently (hides exposure).
- **Consequences:** Output adds `excluded` (rows, exposure, sorted district codes; no row IDs) and echoes mode, horizon, scenario and `illustrativeClaims: true` in meta. Per-district-and-segment scores and drivers are cached, so the demo portfolio (70k rows) scores in well under a second (formal benchmark in 2.9). Not in the output yet: average PD base vs climate and SI in Red (PRD M3 / M3b KPIs), added with 3.4 / 3.4b. Aggregated uploads become Loan / Policy rows in the data layer (3.1, 3.6). Tests: `index.test.ts` (assumptions, chronic and event scoring, exclusions, partial flags, G-04 end to end, meta) and `engine.integration.test.ts` (committed hazard file and synthetic portfolio: P-04, P-05, P-08, A-25, A-26).

---

### ADR-042 · 2026-12-17 · Test sweep: coverage gate, engine-level properties, integrity guard (ROADMAP 2.8)
- **Decision:** Audit of TESTING.md §2–3: every golden test G-01 to G-10 asserts each expected value to 6 dp (G-04 also end to end through `runEngine`; G-08 for every lending segment), and every property P-01 to P-10 has a function-level test. Gaps closed: (1) the coverage target was not enforced; `vitest.config.mts` now measures every file in `src/` and fails below engine 95% lines and branches or 70% overall (current: engine 100% / 99.5%, overall 95% / 98%). (2) P-02, P-03, P-04, P-05, P-06 and P-08 now also run on random hazard files, portfolios and contexts through `runEngine` (`engine.property.test.ts`), plus exclusions; P-06 covers SI as well as EAD. (3) `test-integrity.test.ts` fails when a G-xx or P-xx ID in TESTING.md is not named by an engine test, or when any test is skipped, focused or parked (`skip`, `only`, `todo`, `skipIf`, `runIf`, `fails`, `xit`, `fit`). Explain properties tagged P-10.
- **Why:** RULES: golden tests always pass and are never skipped; TESTING §1 sets numeric coverage gates that CI said would start once the engine had scoring code. Engine-level properties catch wiring errors that function-level tests cannot (wrong scores passed, rows dropped, totals mis-summed).
- **Alternatives:** Coverage over imported files only (the default; hides untested modules); thresholds per file (too strict for stubs such as `event.ts`); relying on review to catch skipped tests.
- **Consequences:** `pnpm test:coverage` (CI) fails on a coverage drop or a skipped test. Both gates were checked to fail: a forced 100% engine branch threshold and a temporarily skipped G-03. I-01 to I-03 (3.4b), B, R and L tests (backtest, business case) are not in the guard yet; add their prefixes when those modules land.

---

### ADR-043 · 2026-12-17 · Dependency: comlink 4.4.2 for the engine worker (ROADMAP 2.9)
- **Decision:** Add `comlink` 4.4.2, pinned exactly. Product owner approved 2026-12-17. It wraps the engine Web Worker so the main thread calls `api.run(input)` as an async function (ARCHITECTURE §2 already names it).
- **Why:** Scoring 100k rows must not block the UI (TESTING V-08). Comlink turns `postMessage` into typed promise calls in about 1 kB gzipped. Facts checked on npm: Apache-2.0, published by Google Chrome Labs, no dependencies, about 250 kB unpacked (mostly source maps and the UMD build).
- **Alternatives:** Hand-written `postMessage` protocol with request IDs (more code to test and keep typed); running the engine on the main thread (freezes the page on large uploads).
- **Consequences:** One runtime dependency with no transitive ones; pnpm's supply-chain policy passed. The pnpm peer-dependency warning seen on install (`@types/node`, `eslint` plugins) was there before and is unrelated.

---

### ADR-044 · 2026-12-17 · Engine Web Worker and the 100k-row budget (ROADMAP 2.9)
- **Decision:** The engine runs in a module Web Worker through Comlink (ADR-043). `engine-api.ts` holds the exposed object, `engine.worker.ts` only calls `expose`, `engine-client.ts` offers `wrapEngine(endpoint)` and `createEngineWorker()` (`new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" })`, the form Next.js bundles). The 100k-row budget is a normal test in CI (`engine.perf.test.ts`): the demo portfolio repeated to 100,000 rows (loan / policy mix kept, IDs suffixed `~k`) must score in < 3 s with `runEngine` and through a Comlink round trip over a `MessageChannel`, best of three runs after a warm-up. `pnpm bench` (`vitest bench`) prints timings at 10k, 70k and 100k rows, chronic and event, and is not a gate. Demo-portfolio loading moved to `src/engine/__tests__/demo-data.ts`, shared with the integration test.
- **Why:** A test fails the build when scoring slows down; a benchmark only reports. The `MessageChannel` round trip uses the same structured clone as a browser Worker, so it proves the input and output survive the copy and measures its cost, without a browser. Keeping the API object apart from the worker file lets it be tested without a Worker.
- **Alternatives:** Benchmark only (no gate); Playwright test in a real browser (runs only on PRs, slower; kept for the V-08 end-to-end check with uploads in 3.6); transferring `ArrayBuffer`s instead of cloning (needs a columnar format; not needed at these timings).
- **Consequences:** Measured here: 100k rows ≈ 0.27 s direct, ≈ 0.44 s with the round trip (≈ 0.39 s and 0.47 s under coverage), so about 6× headroom on a CI runner. Vitest 5 moved `bench` into the test context (`test(..., ({ bench }) => bench.compare(...))`) and warns that its module runner adds overhead, so bench numbers are an upper bound. `__bench__` folders are left out of coverage. Parsing (TESTING V-08) and the UI staying responsive are checked with the data layer and upload flow (3.6). Tests: `engine-worker.test.ts` (round trip equals `runEngine`, event mode, input untouched, errors become rejections, concurrent calls, worker file exposes the API, client with a stubbed `Worker`), `engine.perf.test.ts`.

---

### ADR-045 · 2026-12-17 · Dependencies: zustand 5.1.0 and papaparse 5.7.2 (ROADMAP 3.1)
- **Decision:** Add `zustand` 5.1.0 and `papaparse` 5.7.2 (with `@types/papaparse` 5.5.3 as a dev dependency), pinned exactly. Product owner approved 2026-12-17. Zustand holds the app state (data mode, horizon, scenario, assumptions, portfolio, results); PapaParse parses the demo CSVs now and uploads in 3.6.
- **Why:** Both are named in ARCHITECTURE §2. Zustand lets each component subscribe to the slice it reads, so changing the scenario does not re-render every page, and it replaces the hand-written context behind the header (one source of truth). Using PapaParse for the demo files means the demo goes through the same parser as uploads. Facts checked on npm: zustand MIT, no dependencies (React is a peer), about 110 kB unpacked; papaparse MIT, no dependencies, about 560 kB unpacked (mostly the unminified build and docs); @types/papaparse MIT, types only.
- **Alternatives:** React context only (more code, wider re-renders); a split-on-comma parser for our own demo files, PapaParse later (two parsing paths for a while).
- **Consequences:** Three packages, no transitive runtime dependencies; pnpm's supply-chain policy passed. The pnpm peer warning (`@types/node`, `eslint` plugins) predates this task. SheetJS (XLSX uploads) is still to come with 3.6 and needs its own ADR.

---

### ADR-046 · 2026-12-17 · Data loaders and the app store (ROADMAP 3.1)
- **Decision:** `src/data/loaders.ts` fetches the same-origin static files (paths and data version in `src/config/data-files.ts`): `loadManifest`, `loadHazardScores`, `loadDemoPortfolio`, `loadStartupData`. Each file is checked with its Zod schema; the manifest and hazard file must carry this build's methodology version. CSVs are parsed with PapaParse (`parseCsv`, `loansFromCsv`, `policiesFromCsv`): every demo row must be valid and have an LGD code, or the load fails naming the row. Failures are `DataLoadError` with a kind (`network`, `invalid`, `version`). `src/store/app-store.ts` is a vanilla Zustand store made per provider (`createAppStore`), holding: load state, manifest, hazard, demo and uploaded portfolio, horizon, scenario, chronic or event mode with its event, assumptions and results. Data mode and custom assumptions are derived (`selectDataMode`, `selectCustomAssumptions`), never stored separately. `runEngine(engine)` builds the input from the state and keeps only the latest of overlapping runs; while running, and after an error, the last good output stays available. `EngineHost` (in the app shell) loads the data once, starts the worker and re-runs on any input change; `DataStatus` shows a blocking banner for load and version errors (ARCHITECTURE §5). The header's `useShell` is now a facade over the store.
- **Why:** One store means the header badge, the pages and the exports all read the same data mode, assumptions and results. A store per provider keeps tests and server renders from sharing state. Deriving data mode and the custom-assumptions badge from the data makes it impossible for the badge to disagree with what was scored. Dropping late results matters when someone moves the scenario quickly, or clears an upload while it is being scored. The test helper for the engine now reads CSVs through the same loaders, so the demo is parsed one way everywhere.
- **Alternatives:** A module-level store (shared between tests and renders); storing data mode and the badge as flags (can drift); checking each file's SHA-256 against the manifest in the browser (≈ 10 MB to hash on every load for little gain; the version check catches a stale deployment); running the engine on the main thread until 3.6 (the worker is ready).
- **Consequences:** Portfolio data stays in memory only (a test watches `Storage.setItem`); Clear my data drops the upload and its results and returns to the demo. In a production build checked in Chromium, the page fetches only the four `/data/` files, starts the worker, and logs no errors. The event spec is set by the simulator (4.1); uploads by the data page (3.6). Commit `452ea4b` on its own does not typecheck (the app shell still imported the old provider); `a78a17b` fixes it. Tests: `loaders.test.ts` (11), `app-store.test.ts` (15), `engine-host.test.tsx` (7).

---

### ADR-047 · 2026-12-17 · Map stack: Leaflet without react-leaflet, topojson-client, no basemap (ROADMAP 3.2)
- **Decision:** Product owner, 2026-12-17: (1) add `leaflet` 1.9.4 (BSD-2-Clause) with `@types/leaflet` 1.9.23, and drive it from our own small React component instead of `react-leaflet`; (2) add `topojson-client` 3.1.0 (ISC) with `@types/topojson-client` 3.1.5 to turn `districts.topo.json` into GeoJSON in the browser; (3) no basemap tiles: districts are drawn on a plain background. All pinned exactly. ARCHITECTURE §2 updated.
- **Why:** `react-leaflet` 5.0.0 is under the Hippocratic-2.1 licence, which adds ethical-use conditions and is not a standard open-source licence; a client's legal review could query it, and our wrapper is about 100 lines. TopoJSON keeps the boundary file under its 3 MB budget (GeoJSON would be several MB). OSM / CARTO tiles draw India's international borders their own way; RULES §9 requires the official depiction, which our LGD / Bharatmaps outline follows (ADR-025). No tiles also means the map page calls no third-party host.
- **Alternatives:** `react-leaflet` (less code, non-standard licence); GeoJSON from the pipeline (larger file); CARTO light tiles (familiar background, border depiction and third-party requests).
- **Consequences:** Four packages. `topojson-client` brings `commander` 2 (used only by its command-line tool, not shipped to the browser). Leaflet's CSS is imported by the map component. No place names or roads under the districts: district and state names appear in the tooltip, side panel and table. pnpm's supply-chain policy passed; the peer warning (`@types/node`, `eslint` plugins) predates this task.

---

### ADR-048 · 2026-12-17 · Hazard map behaviour (ROADMAP 3.2)
- **Decision:** `/map` (PRD M1). Scores come straight from `hazard_scores` for the header's horizon and scenario (baseline reads observed climatology); "All perils" is the maximum over perils with data (`allPerilsScore`, §3.4). Fill = RAG band colour (Okabe–Ito, as in `globals.css`; colours in `src/config/map.ts`); grey `#bdbdbd` where the view's score is missing, labelled "No reliable {peril} data" in tooltip, table and legend; pale grey for outline-only shapes (ADR-025). The legend lists a grey item only when some district is grey in the current view: in "All perils" a district with rain excluded still takes the max of heat and cyclone and its tooltip and table say rain is missing. Tooltip (HTML-escaped): district, state, each peril's score with its baseline raw metric and unit, confidence, parent district for inherited records. Click (map or table) opens a side panel: peril scores, confidence, the engine's group district score (A-23) when results exist, group exposure (EAD + SI) by entity and the top 3 segments. The 19 districts without their own polygon are in the table only, and the map footer says so. Table alternative: all 792 districts, searchable, highest score first. Boundaries load on the map page only (≈ 2.9 MB) into the store; if they fail, the table still works. Map footer carries source attribution.
- **Why:** Banded colours make the legend and the RAG rules (Green < 40, Amber 40–70, Red > 70) read the same everywhere. Showing grey only where a district really is grey keeps the legend honest. Exposure by district is a plain sum of the portfolio, so it needs no engine change.
- **Alternatives:** A continuous 0–100 colour ramp (harder to read against RAG thresholds); always listing excluded perils in the legend (misleading in "All perils"); drawing the 19 inherited districts on their parent's polygon (double-counts the shape).
- **Consequences:** Exposure bubbles (optional in PRD M1) are not built; noted for later. `/map` loads ≈ 100 KB of JavaScript gzipped (budget 250 KB) and draws 775 shapes in ≈ 1.5–2 s in headless Chromium; it requests only `/data/` files. The app footer's attribution line still names Copernicus, NASA NEX-GDDP and NGFS, which the current data does not use; to correct with the README task (4.7). Tests: `hazard-map.test.ts`, `map-components.test.tsx`, `leaflet-map.test.tsx` (real Leaflet in jsdom), store `loadBoundaries`, loader boundaries.

---

### ADR-049 · 2026-12-17 · Group Overview: SVG chart, lazy mini-map, exposure by band (ROADMAP 3.3)
- **Decision:** `/` is the M4 Group Overview. Product owner, 2026-12-17: (1) the entity × RAG chart is plain SVG with no chart library; Recharts is decided when a screen needs it (waterfall 4.2 or the business case); (2) the hotspot mini-map loads Leaflet and the boundary file lazily, below the KPIs. Engine: every roll-up (`Totals`) now carries `exposureByBand` (green / amber / red). Each row is banded by its own segment CRS, the rule §6.6 uses for SI in Red; unscored rows stay in `unscoredExposure`. KPIs: group exposure (EAD + SI, split lending / insurance), group EWCRS with its band name, CI10, and ΔECL + AAL (ΔECL + event claims in event mode) with the illustrative label. Group hotspots (§6.5) list every entity's exposure with a tick for the entities whose top decile holds the district; selecting a row or a red district outlines it in both. "Board summary" links to the Export page until the PDF arrives with 4.5. New: `ENTITY_LABELS` (generic names), `ILLUSTRATIVE_CLAIMS_LABEL`, `formatPercent`, `selectOutput`; `LeafletMap` takes an optional fill, tooltip, height and label.
- **Why:** A stacked bar is a few rectangles; Recharts would add about 100 KB gzipped to the landing page for one chart. Lazy loading keeps the figures first on screen, and the boundary file is then cached for `/map`. Banding by the row's own CRS keeps a Red segment Red when it shares a district with Green ones, and gives 3.4b SI in Red per line from the same field.
- **Alternatives:** Recharts now; loading the map on a button click (lighter, but hidden by default); banding by the entity's district score (A-23 over the entity's rows), which blends segments; a disabled Board summary button (worse for keyboard and screen-reader users).
- **Consequences:** No new dependency. Adding a field to `Totals` changes no existing figure; property test: bands plus unscored exposure add up to exposure at every level. Demo at baseline: 16 group hotspots (Chennai, Kolkata, Odisha and Tamil Nadu coast districts); EWCRS 39.6, CI10 7.6%, ΔECL + AAL ₹46.82 cr. `/` loads about 64 KB of JavaScript gzipped including the lazy map, and only `/data/` files. Tests: `aggregate.test.ts` (bands), `overview.test.ts`, `group-overview.test.tsx`, `hotspot-mini-map.test.tsx`, `leaflet-map.test.tsx` (custom props), `format.test.ts`.

---

### ADR-050 · 2026-12-17 · Methodology v0.10: EAD-weighted average PD and LGD (A-27) (ROADMAP 3.4)
- **Decision:** Product owner, 2026-12-17: the "average PD base vs climate" in PRD M3 is EAD-weighted, `PD̄ = Σ EAD × PD / Σ EAD`, and is recorded as methodology v0.10 (§6.3, A-27), with the same rule for LGD. Undefined (—) when EAD is 0. Change control §14 followed: METHODOLOGY.md, `METHODOLOGY_VERSION`, data files, data dictionary and manifest re-stamped v0.10 (values unchanged; `25_templates.py` and `90_manifest.py` re-run), version tests updated.
- **Why:** Same rule as aggregated uploads (DATA §3.4), so the average of an uploaded aggregate equals the average of the same loans uploaded one by one. EAD-weighting makes the average describe where the money is, which is what ECL depends on. A version bump keeps every displayed number traceable to a dated definition, as done for v0.7–v0.9.
- **Alternatives:** A simple mean over loans (small loans weigh as much as large ones; disagrees with aggregated uploads); a reporting note in §6.3 without a version bump (adds a formula outside change control).
- **Consequences:** No score, PD, LGD or ECL value changes. The averages describe the book; ECL is still computed loan by loan, so PD̄ × LGD̄ × EAD is not ΣECL in general (said in §6.3). A-27 is display-only and not editable in the Assumptions Panel, like A-23 to A-26.

---

### ADR-051 · 2026-12-17 · Lending scorecards on the Entities page (ROADMAP 3.4)
- **Decision:** `/entities` has one tab per entity (NBFC lending, Housing finance, General insurance; arrow keys move between tabs). Product owner, 2026-12-17: NBFC and HFC get the lending scorecard now; the GI tab says its scorecard comes with 3.4b. Info icons show the METHODOLOGY section and formula in a popover (a `<details>` element) and link to that section of METHODOLOGY.md on GitHub (`METHODOLOGY_REFS`, a test checks each heading exists). Scorecard: total EAD and loan count, EWCRS with band name, ECL base and climate, ΔECL in ₹ and % of EAD, average PD and LGD base → climate (A-27); a partial-hazard note with the loan count. Segment table: every lending segment of the entity (zeros where it has no loans), sortable by any column (`aria-sort`), ΔECL descending first, missing values last. Top 10 districts by ΔECL: ΔECL and % of EAD, EAD, PD base → climate, the entity's score in the district with band, and "Why this score" as each peril's points and % of the score (A-25), never rupees; a district with a missing peril is flagged and names it. Engine: lending rows carry `credit` (PD and LGD, base and climate); `Totals` adds `lendingExposure` and the four averages; the output adds `byEntityDistrict` and `explainByEntity` (drivers over each entity's own rows). District scores are shown to one decimal everywhere, so 69.8 no longer reads "70 · Amber".
- **Why:** Tabs keep one entity's scorecard on screen at a time, matching "one scorecard per entity". The entity's own drivers matter: in the same district, home loans (β heat 0.1) and MSME loans (β heat 0.8) are driven by different perils. A `<details>` popover works by keyboard without script; the link gives the full method text (the repository is public).
- **Alternatives:** Group-level drivers for each district (wrong for an entity view); computing district results per entity in the UI (rows are not in the output); a `/methodology` page in the app (needs a Markdown renderer dependency).
- **Consequences:** Demo at baseline: NBFC EAD ₹1,565.95 cr, ΔECL ₹34.27 cr (2.19% of EAD), PD 3.90% → 7.44%; HFC EAD ₹2,587.89 cr, ΔECL ₹3.99 cr (0.15%), LGD 22.47% → 27.77%. `/entities` loads about 55 KB of JavaScript gzipped and only `/data/` files. The GitHub link follows `main`, so it can be ahead of an older deployment; the popover's section number and formula come from the build. Tests: `aggregate.test.ts` (averages, roll-up, two properties), `index.test.ts`, `methodology-refs.test.ts`, `scorecard.test.ts`, `scorecard.test.tsx`.

---

### ADR-052 · 2026-12-17 · Insurance exposure layer and GI scorecard (ROADMAP 3.4b)
- **Decision:** Engine: when the horizon is not baseline, each scored row also carries `crsBaseline` (same segment weights, baseline scores, same scenario field), cached per district and segment; `Totals` adds `exposureByBandBaseline`, and segment and entity roll-ups carry their own CI10 (`concentration`). `climateShiftedExposure(totals)` in `src/engine/insurance.ts` gives SI in Red at baseline and for the selected horizon, the change ΔSI_Red and ΔSI_Red_pct = ΔSI_Red / Σ SI (METHODOLOGY §6.6). Golden I-01 to I-04 fix these values on a four-district fixture, and the test-integrity check now covers the "I" prefix. UI: the GI tab on `/entities` shows total SI, EWCRS, SI in Red baseline → horizon and scenario with the change in ₹ and % of SI, AAL or event claims always labelled illustrative with "No PML, EP curves or reinsurance figures", a lines table (motor, property) with SI in Red both ways and CI10, and the top 10 districts by AAL with the contributions to the climate risk score and partial-hazard flags. At baseline it shows one figure and asks for 2030 or 2050. Product owner, 2026-12-17: on `/map`, an off-by-default "Show GI sum insured" box draws a circle at each district centre, area proportional to GI SI (radius = 18 px × √(SI / max SI)), over the hazard colours; the table gets a GI sum insured column. Both are hidden when the portfolio has no GI policies.
- **Why:** M3b's message is how much insured value moves into Red as the climate shifts. A baseline score is needed for the "before" side, and computing it in the engine keeps it pure and tested. Circles keep the hazard colours readable, and area (not radius) proportional to SI avoids overstating large books. Off by default keeps the hazard map uncluttered; the table column is the accessible alternative.
- **Alternatives:** A second engine run at baseline in the UI (doubles the work and needs a second worker call); colouring districts by SI (hides the hazard); a separate GI map (two maps to keep in step).
- **Consequences:** No change to scores, PD, LGD, ECL or claims. Demo, 2050 delayed: SI in Red ₹631.40 cr → ₹665.85 cr, +₹34.45 cr (+1.1% of SI). 733 districts have GI SI and a centroid, so up to 733 circles when the box is ticked; only `/data/` requests. Tests: `insurance.golden.test.ts`, `insurance.test.ts`, `aggregate.test.ts`, `index.test.ts`, `insurance-scorecard.test.ts`, `insurance-scorecard.test.tsx`, `leaflet-map.test.tsx`, `map-components.test.tsx`.

---

### ADR-053 · 2026-12-17 · Assumptions Panel (ROADMAP 3.5)
- **Decision:** `/assumptions` edits β (A-01), γ (A-02), U_MAX (A-03), k_ins (A-10), damage ratios (A-04, typed in percent as in §6.4; rain and cyclone, since heat damage is 0 by method) and the frequency scalars (A-05). A value is checked on Enter or when focus leaves; a valid one goes to the store and the engine re-runs; an invalid one shows why and is not applied; Escape restores. Input ranges live in `src/config/assumptions-panel.ts` (β 0–5, γ 0–1, U_MAX 1–10, k_ins 0–1, damage ratio 0–100%, frequency 0–1; Amber ≤ Red). Changed cells are outlined and show the default; "Reset to defaults" restores METHODOLOGY.md; the header badge already reads "Custom assumptions" while any value differs. Product owner, 2026-12-17: thresholds are shown read-only (RAG bands; hot day 40 °C, very heavy rain 115.6 mm, cyclone multiplier 1.0) with the reason, and the sensitivity scales the β in use now. "Run ±50% on all β" runs the engine three times (β × 0.5, × 1, × 1.5, all else as now) for the header's horizon, scenario and mode, in its own short-lived worker, and shows ΔECL for the group and each lending entity; a run older than the inputs is marked out of date. The register table mirrors METHODOLOGY §9 (`src/config/assumptions-register.ts`; a test compares them cell by cell). Edits stay in memory for the tab and are lost on reload.
- **Why:** Hazard thresholds are applied in the Python pipeline, so the browser cannot change them; RAG cut-offs drive every colour, badge, SI in Red, hotspot and damage-ratio band, so they change through a methodology version. A separate worker keeps the page's results as they are while the sensitivity runs. Measuring against the β in use keeps the range consistent with the rest of the page.
- **Alternatives:** Editable RAG bands (engine input; touches most screens); sensitivity on the defaults only (disagrees with the page after an edit); sensitivity in the page's own worker (would replace or race the main results); storing edits in `localStorage` (not needed for the MVP and kept out to match the no-storage rule for the app state).
- **Consequences:** No formula or default changes, so no methodology version bump. Demo, baseline: group ΔECL ₹19.88 cr (β × 0.5) / ₹38.26 cr (current) / ₹54.82 cr (β × 1.5); NBFC ₹17.20 / ₹34.27 / ₹49.51 cr; HFC ₹2.68 / ₹3.99 / ₹5.31 cr; the three runs take about 2 s. The custom-assumptions mark on exports comes with the export tasks (4.x). Tests: `assumptions.test.ts` (cells, checks, a property over every cell, sensitivity ordering), `assumptions-register.test.ts`, `assumptions-panel.test.tsx`, `e2e/assumptions.spec.ts` (E-04).

---

### ADR-054 · 2026-12-17 · Data page and upload; read-excel-file for XLSX (ROADMAP 3.6)
- **Decision:** `/data` shows the data in use (DEMO with the synthetic label, or YOUR DATA with file names, counts and "Clear my data"), links every template (aggregated first as the preferred form, loans, policies, district codes, data dictionary; the DPD history template is marked for the Backtest Lab and not accepted here), and the upload. Product owner, 2026-12-17: XLSX is read with **read-excel-file 9.3.29** (`universal-single-thread` build, first sheet only, no network calls); a column the user leaves unmapped **blocks** the upload until it is mapped or deleted from the file. Flow: choose a file → read in a Web Worker (bytes transferred, not copied) → auto-map headers (template names and synonyms); a file whose headers already match the template goes straight to the report, otherwise the mapping screen opens → the report (rows, accepted, held for a district check, rejected with reasons, first 200 shown; warnings) → confirm or drop each fuzzy district name → add to my data; more files can be added (e.g. loans + policies), then "Use my data" combines them and switches the app to YOUR DATA. Rules: personal-data headers block (`isForbiddenColumn`); `district_code` or `district_name` + `state_name`; exact names match only inside an exactly matched state; suggestions need name similarity ≥ 0.6 and fuzzy state ≥ 0.8 (`UPLOAD_RULES.districtMatch`); PD/LGD in percent are rejected (template rule); duplicate IDs rejected; an aggregated row becomes one loan or one policy (`AGG-entity-segment-code`, EAD = exposure, segment's default security). Rows return to the page only at the end; the store holds them in memory; nothing is sent or stored.
- **Why:** SheetJS from npm (0.18.5) has open advisories and the fixed builds are published only on cdn.sheetjs.com, which this environment's network does not allow and which bypasses the registry's supply-chain checks. read-excel-file is MIT, read-only, small and on npm. Blocking unmapped columns keeps unknown data (possibly personal) out of the app. Holding fuzzy names for confirmation avoids silently scoring a loan in the wrong district (Aurangabad, Maharashtra vs Bihar).
- **Alternatives:** SheetJS 0.18.5 from npm (advisories); SheetJS from its CDN (blocked; outside the registry); ExcelJS (much larger, Node-oriented); CSV only (PRD M2 asks for XLSX); dropping unmapped columns silently; auto-accepting the best fuzzy match.
- **Consequences:** New dependency read-excel-file (+ fflate, saxen, unzipper-esm, worker-f). Only `.xlsx` is accepted; `.xls` users are told to save as `.xlsx` or CSV. The Excel export (Business Case) still needs a writer; that choice comes with the export task and its own ADR. Uploading the synthetic loans and policies files reproduces the demo exactly (group exposure ₹7,318.51 cr, EWCRS 39.6, CI10 7.6%, climate loss ₹46.82 cr). 48k loan rows read and checked in about 0.8 s in the browser; 100k in about 0.7 s in the Node perf test (budget 3 s). Tests: `upload.test.ts` (36), `upload.perf.test.ts`, `upload-worker.test.ts`, `data-view.test.tsx` (7), `e2e/data-upload.spec.ts` (E-05 with the V-09 request check). ROADMAP 3.7 widens V-09 to every page and to browser storage.

---

### ADR-055 · 2026-12-18 · Network-leak test (V-09) and privacy-surface guard (ROADMAP 3.7)
- **Decision:** Two layers. (1) `e2e/network-leak.spec.ts`: upload the three templates with every ID replaced by `LEAKCHECK-…` and every amount by `9876543`, use them, visit every item in `NAV_ITEMS` in-app (so the data stays in memory), switch to 2050 / hothouse and re-run Overview, Entities, Map and the ±50% sensitivity. Every request seen by the browser context (page and workers) must be same-origin, GET or HEAD, without a body, and free of markers in URL and headers; no websocket frame or console message may carry a marker; localStorage and sessionStorage free of markers; no IndexedDB database, no Cache Storage entry; cookies free of markers; after a reload the app is back on DEMO. A second test plants a fetch, a beacon, a console line, a localStorage item and an IndexedDB database and expects each to be caught, so the check cannot pass by seeing nothing. (2) `src/security/privacy-surface.test.ts` (Vitest, every push): lists every use of `fetch`, XHR, beacons, websockets, EventSource, web storage, IndexedDB, Cache Storage, cookies, service workers and zustand `persist` in browser code under `src/`; only reviewed uses pass (today one: the reference-file loader); `DATA_FILES` must all be under `/data/`; no analytics or error-reporting package in `package.json`.
- **Why:** Request interception proves the behaviour of today's pages; the static guard catches a new send or store path the day it is written, also in pages the e2e run does not drive. Markers in both IDs and amounts detect a leak of raw rows and of values derived one-to-one from them.
- **Alternatives:** Checking only for `/api/` calls (misses beacons, third-party hosts and storage); a Content-Security-Policy `connect-src 'self'` header (worth adding at deployment, 0.8, but it would not catch same-origin leaks); lint rules (`no-restricted-globals`) instead of the test (lint is easy to disable per line; the test keeps the reasons in one list).
- **Consequences:** CI runs the guard on every push; Playwright (V-09) runs on pull requests only, as for the other e2e specs. Server code (`src/app/api/`, `src/lib/llm/`) is outside the guard; its own rules (aggregates only to `/api/ask`) come with the Ask feature. Passing on the dev server and on the production build. While writing it, one run showed Leaflet's `_leaflet_pos` error on leaving a map page; it could not be reproduced (warm and cold server, several speeds), and the map's initial fit is now not animated, which removes the zoom animation that this error usually comes from.

---

### ADR-056 · 2026-12-18 · Event Simulator: footprint selection, presets, intensity labels; methodology v0.11 (ROADMAP 4.1)
- **Decision:** Product owner, 2026-12-18. `/simulator` defines an event: peril (radio), intensity (0–100 slider) and a footprint built from a preset, a whole state, single districts (keyboard pickers) or clicks on the map (click toggles a district). Footprint size and the loans, EAD, policies and sum insured inside update live; **"Run event"** applies it (`setEvent`, event mode on every page) and a header chip "Event: name · n districts · Back to chronic" shows it while it is on. A run is named after its preset when it matches one exactly, otherwise "Custom <peril> event, intensity <n>". The intensity is shown with its band and an IMD-style category per peril (**A-28, METHODOLOGY §6.4, v0.11**; labels only, the bands are the loss bands). Presets (`src/config/events.ts`): Odisha coast cyclone, the 7 coastal districts of the synthetic cluster, cyclone 85 (the worked-example intensity); Chennai urban flood, Chennai, Thiruvallur, Kancheepuram, Chengalpattu, rain 80; North India heatwave, districts of Uttar Pradesh, Rajasthan, Haryana, Delhi and Punjab with baseline heat > 70 (105 districts), heat 80. Change control §14 followed for v0.11: METHODOLOGY.md, `METHODOLOGY_VERSION`, data files, data dictionary and manifest re-stamped (values unchanged), register row A-28.
- **Why:** A Run button keeps the other pages stable while the user edits and makes "the event in use" explicit (header chip, RULES golden rule 7 in spirit). IMD words help pick a plausible intensity without pretending the score is a wind speed or rainfall amount. Presets reuse districts already in the config, and the heatwave preset is a data rule rather than a hand list, so it follows the hazard file.
- **Alternatives:** Live re-run on every change (≈ 0.9 s per run on the demo; other pages would change while editing); band labels only (PRD asks for IMD categories); a wider Tamil Nadu flood preset (all 8 coastal districts; PO kept the four Dec 2023 districts); presets as hand-picked district lists for the heatwave (would drift from the data).
- **Consequences:** Demo results (baseline): Odisha coast cyclone ₹6.98 cr (ΔECL ₹0.90 cr + illustrative claims ₹6.08 cr); North India heatwave ₹5.77 cr (ΔECL only; heat damage ratio 0 by method); a run ≈ 0.9 s. G-11: the Odisha preset reproduces the worked example (₹4.865844 cr). Accessibility: the map container is now a labelled region (axe `nested-interactive` on every map page) and the two `aside` landmarks are named. Results in detail (waterfall, splits) are 4.2; saving and comparing events 4.4. Tests: `src/lib/event.test.ts` (23), `event-simulator.test.tsx` (7).

---

### ADR-057 · 2026-12-18 · Event results: footprint waterfall in plain SVG, splits by entity, segment and district (ROADMAP 4.2)
- **Decision:** Product owner, 2026-12-18: the PRD M5 waterfall "base → ΔECL lending → claims → group" starts from the **base ECL of the loans in the footprint** (Σ PD_base × LGD_base × EAD over footprint districts), then + ΔECL lending, + illustrative claims, ending at the expected loss in the footprint with the event; the group event loss (§6.5) is the two middle steps. Drawn in **plain SVG** (no chart library; ADR-047 left this open), short labels under the bars, values on the bars and repeated in a table. The panel shows KPIs (group event loss, ΔECL, illustrative claims with its label, exposure in the footprint), then loss by entity (with EAD + SI inside the footprint), by segment and by district (footprint districts with exposure, largest loss first, top 10 then "Show all"; districts without group exposure are counted). Shares are of the group event loss; "—" when it is 0.
- **Why:** The footprint base shows what the event adds on top of the provisions already held for those borrowers, with bars of comparable size; a whole-book base (several hundred crore) would flatten the event bars. Four bars do not justify ~100 KB of Recharts; the Overview chart is plain SVG too.
- **Alternatives:** Whole-book base ECL; no base bar (drops the PRD's "base"); Recharts.
- **Consequences:** No engine change: outside the footprint the event hazard is 0, so group ΔECL and claims equal the footprint sums (property-tested). Segments carry no footprint exposure (the engine has no segment × district roll-up); shown as "—" and not needed for the loss split. Demo, baseline: Odisha coast cyclone base ₹1.20 cr + ΔECL ₹0.90 cr + claims ₹6.08 cr = ₹8.18 cr (event loss ₹6.98 cr; GI 87%); Chennai urban flood ₹1.14 + 0.53 + 6.24 = ₹7.91 cr; North India heatwave ₹10.42 + 5.77 + 0 = ₹16.19 cr. Tests: `event-results.test.ts` (6, incl. a property), `event-results-panel.test.tsx` (5); axe clean on `/simulator` with results.

---

### ADR-058 · 2026-12-18 · Suggested actions: METHODOLOGY §8 rules on the event run (ROADMAP 4.3)
- **Decision:** The four §8 rules live in `src/config/actions.ts` (trigger, segments, action text in §8's words; `Claims_event` written as "illustrative event claims") and are evaluated by the pure `suggestedActions(output, event)` in `src/engine/alerts.ts`. In event mode the peril score that drives the losses is the event intensity inside the footprint and 0 elsewhere (§6.1), so "peril Red in a district" = the event's peril, intensity > 70 (the existing `RAG.redAbove`), district in the footprint; a peril rule also needs group exposure > 0 in one of its segments there (heat: `NBFC_MSME`, `NBFC_2W`; rain / cyclone: `HFC_HOME`; rain / cyclone: `GI_*`). The hotspot rule fires for each §6.5 group hotspot (chronic, A-26) inside the footprint, at any intensity. Each fired action lists its districts (largest exposure first, five named then "and n more"), the exposure of the matching segments, and for the insurance rule the initial event reserve basis = event claims of the matching policies. Shown in the event results panel under the KPIs, with "Rule-based suggestions from METHODOLOGY §8, not advice"; when nothing fires the panel says why. New engine roll-up `bySegmentDistrict` (segment × district totals, like `byEntityDistrict`).
- **Why:** Reading "Red" on the event's own peril score reuses the §3.4 cut-off and the hazard the losses already use, so no new threshold or methodology version is needed; the chronic CRS would fire heat actions during a cyclone. The segment × district roll-up is the smallest engine change that lets the MSME / two-wheeler rule be checked per district.
- **Alternatives:** Red on the chronic CRS of the district; all group hotspots regardless of footprint; actions computed in the UI from raw rows (would move scoring logic out of the engine).
- **Consequences:** No formula, threshold or coefficient changes; methodology stays v0.11. Interpretation recorded here; if the PO wants it in METHODOLOGY §8 that is a v0.12 note. Below Red (intensity ≤ 70) only the hotspot rule can fire. Demo, baseline: Odisha coast cyclone → home loans (7 districts, ₹72.98 cr), insurance (7 districts, ₹82.91 cr SI, reserve basis ₹6.08 cr), group hotspot (5 districts, ₹167.37 cr); Chennai urban flood → home loans (4, ₹207.34 cr), insurance (4, ₹212.32 cr, reserve ₹6.24 cr), hotspot (4, ₹449.20 cr); North India heatwave → collections (105 districts, ₹363.07 cr). Tests: `alerts.test.ts` (14, incl. a property and the Odisha preset on demo data), `aggregate.test.ts` (+1), `event-results-panel.test.tsx` (+3); axe clean on `/simulator` with actions.

---

### ADR-059 · 2026-12-18 · Saved events in memory; comparison re-runs each on the current settings (ROADMAP 4.4)
- **Decision:** Product owner, 2026-12-18: saved events are kept **in memory only** (store `savedEvents`; lost on reload, like uploads and assumption edits) and the comparison **re-runs each saved event on the current portfolio, horizon, scenario and assumptions**. "Save for comparison" (shown while an event runs) stores the event's settings only: name, peril, intensity, footprint codes; never results or rows. At most `EVENT_COMPARE.maxSaved` = 3 (PRD M5); the same event twice is refused. With two or more saved, `EventComparison` runs them one after the other in its own short-lived worker (as the ±50% sensitivity, ADR-053), re-running whenever data, horizon, scenario, assumptions or the saved list change; a stale or failed run is never shown as current. Table: peril and intensity (band), districts, exposure in the footprint, group event loss, ΔECL, illustrative claims, base ECL in the footprint, expected loss with the event, event loss per entity, number of suggested actions; largest value per row in bold (with screen-reader text). "Run" on a saved event makes it the active event and loads it into the form; "Remove" drops it. Pure summaries in `src/lib/event-compare.ts`, reusing `eventResults` (4.2) and `suggestedActions` (4.3).
- **Why:** Memory only keeps the no-storage rule (SECURITY §1) without an exception. Re-running keeps every column on the same data and assumptions, so the comparison cannot mix horizons or uploads; ~0.8 s per event on the demo.
- **Alternatives:** `sessionStorage` for the settings (survives reload; first use of browser storage); snapshot results at save time (instant, but columns could differ in data or assumptions).
- **Consequences:** No engine or methodology change. In event mode the losses do not depend on the horizon (A-26: the event intensity replaces the chronic hazard), so changing the horizon re-runs the comparison with the same losses. Demo, baseline: Odisha ₹6.98 cr, Chennai ₹6.77 cr, heatwave ₹5.77 cr group event loss (matching 4.2); three events compared in ≈ 2.4 s. Tests: store (3), `event-compare.test.ts` (5), `event-comparison.test.tsx` (7); axe clean; V-09 passes.

---

### ADR-060 · 2026-12-18 · Exports: board summary printed to PDF; Excel via write-excel-file (ROADMAP 4.5)
- **Decision:** Product owner, 2026-12-18: **write-excel-file** (pinned 4.1.17; MIT; same author as read-excel-file, ADR-054) writes the Excel workbook, and the 2-page board summary is a **print-ready page** (`/export/board`) saved through the browser's print dialog ("Save as PDF"); no PDF library. Workbook (`/export`, "Download Excel"): sheets Metadata (product, export and run times, methodology and data version, data mode, assumptions state, horizon and scenario, calculation mode and event, rows scored and excluded, units, claims label), Districts, Segments, Entities (with a Group row) and Assumptions (every editable value in use vs default with changed / default, then the §9 register); figures from the results on screen, rupees in crore with two decimals, rates as percentages; district, segment and entity totals only, never loan or policy rows. Board summary: page 1 the chronic headline for the header's horizon and scenario (six KPIs, by entity, top 10 group hotspots); page 2 the event running in the Event Simulator (definition with band and category, six KPIs, by entity, top 5 districts, suggested actions with the "not advice" note) or a note that none is running. Both pages are re-run in a short-lived worker (new shared hook `useSideRuns`, now also used by the 4.4 comparison), so page 1 stays chronic while an event runs. Every sheet and page ends with the disclaimer and "date · methodology version · data mode · assumptions state". The disclaimer is one constant, `DISCLAIMER`, in RULES §7 wording (the footer now uses it too; PRD M11's shorter "Not regulatory advice" is covered by it).
- **Why:** write-excel-file is small (≈ 2.3 MB unpacked vs ≈ 22 MB for ExcelJS), runs in the browser, and supports formula cells, which 4.5.8 (Business Case with live formulas) needs; one author for reading and writing. Printing keeps vector text and the app's own layout with no dependency, as ARCHITECTURE planned.
- **Alternatives:** ExcelJS; SheetJS (CDN blocked, npm build out of date); pdf-lib or jsPDF to make the .pdf directly (second dependency, layout drawn by hand).
- **Consequences:** New dependency write-excel-file 4.1.17 (deps: fflate; `archiver-node` 8.0.9, used only by its Node build). 4.1.18 (asked about) was first installed, but it and archiver-node 9.0.1 were published within pnpm's minimum release age, so pnpm added `minimumReleaseAgeExclude` entries and the lockfile failed the supply-chain check on a clean install; 4.1.17 (2026-12-14) passes without exceptions, and every test, the build and Playwright pass on it. Move to a newer version once it has aged. "Download PDF" takes one more click in the print dialog. Print CSS: `@page` A4 with 14 mm margins; header, sidebar, data banners and footer are hidden in print; only page 1 forces a page break (a break after page 2 had produced a blank third page). `new Date()` must not run during prerender: the board date is taken when the run finishes. Demo, baseline, Odisha running: PDF exactly 2 pages (page 1 ₹7,318.51 cr, EWCRS 39.6, CI10 7.6%, loss ₹46.82 cr; page 2 ₹6.98 cr event loss, three actions); workbook ≈ 115 KB, 784 district rows, GI event claims ₹6.08 cr. Tests: `workbook.test.ts` (11, incl. a write → read-back round trip), `board.test.ts` (4), `export.test.tsx` (7), store (+1), Playwright E-08; axe clean on `/export` and `/export/board`.

---

### ADR-061 · 2026-12-18 · 4.5.1 met by the 1.8 event-window file; verified and registered for the browser (ROADMAP 4.5.1)
- **Decision:** ROADMAP 4.5.1 (dated daily hazard for the 2024 heatwave and Dec 2023 Chennai floods, plus monthly excess hot days) was delivered early by 1.8 (ADR-028): `public/data/hazard_daily_events.v0.1.json` from `pipeline/13_event_windows.py`, with excess hot days = max(0, hot days − 1991–2020 monthly mean) computed from it by `pipeline/synthetic.py` (§12.5, tested). No new download: the IMD archive (rain and Tmax 1991–2024) is already cached. For 4.5.1 the script was re-run on the current pipeline and methodology version: output **byte-identical** (SHA-256 `97f849af…`, as in the manifest), all seven pre-specified checks pass (Chennai 180.8 mm on 3–5 Dec 2023 and acute flag on 4 Dec; Tirunelveli 394.9 mm / Thoothukkudi 298.3 mm on 17–18 Dec 2023; Sawai Madhopur 48.0 °C, Mathura 47.8 °C, South West Delhi 46.9 °C in 15 May – 20 Jun 2024; Wayanad control below Amber). The one gap closed: `DATA_FILES.hazardDailyEvents` so the Backtest Lab can load it (lazily, not at startup), with a test that every JSON / CSV in `DATA_FILES` is a manifest output.
- **Why:** Rebuilding or re-downloading identical data adds risk and no value; the excess hot days are a derived quantity the browser does not need (the backtest engine uses daily values for acute flags and baseline scores for chronic flags, §12.2), so they stay in the generator rather than in the file.
- **Alternatives:** Store excess hot days in the event file (duplicates a derived value and its rule); re-download IMD 2023–2024.
- **Consequences:** No data, methodology or schema change. 4.5.2 (synthetic DPD history, seed 7, and the DPD template) was likewise delivered by 1.10 (ADR-031, κ calibrated by ADR-032): to be verified the same way.

---

### ADR-062 · 2026-12-18 · 4.5.2 met by the 1.10 DPD generator; verified and registered for the browser (ROADMAP 4.5.2)
- **Decision:** ROADMAP 4.5.2 (synthetic DPD history, seed 7, real 2024 hazard timing, plus the DPD template) was delivered by 1.10 (ADR-031; κ calibrated in ADR-032, methodology v0.4; template from one column spec, ADR-033). Verified for 4.5.2 on the current code: `21_synthetic_dpd.py` and `25_templates.py` re-run to **byte-identical** outputs (67,800 rows: 777 districts × 4 lending segments × 24 months, Jan 2023 – Dec 2024; generator checks pass); `22_calibrate_kappa.py` reproduces the recorded demo backtest exactly (recall 72.8%, precision 60.1%, lift 2.82, median lead 2.29 weeks; config κ = calibrated κ; in target on 20 of 20 other seeds). Columns and rules match DATA.md §3.5; contract tests already check columns, month range, row count and rates. The one gap closed: `DATA_FILES.demoDpd` so the Backtest Lab can load it lazily (covered by the 4.5.1 manifest-output test).
- **Why:** Same as ADR-061: verifying reproducibility gives the assurance; regenerating changes nothing.
- **Alternatives:** Regenerate and recommit (no change); re-calibrate κ (no reason: targets still met).
- **Consequences:** No data, methodology or schema change. The DPD file stays synthetic with a planted climate effect: any backtest on it is a method demo, never evidence (PRD M12 banner, RULES). Next is 4.5.3, the backtest engine, which is new code.

---

### ADR-063 · 2026-12-18 · Backtest engine: point-in-time flags, stress, metrics, headline (ROADMAP 4.5.3)
- **Decision:** `src/engine/backtest.ts` (pure) implements METHODOLOGY §12 with no formula change. Pieces:
  - `pointInTime(records, as_of)` keeps records dated on or before `as_of`.
  - `acuteFlags`: each candidate date D is decided from `pointInTime(days, D)` only, over a 14-calendar-day window ending at D. Null values never count as hits.
  - `chronicFlags`: reads baseline (1991–2020) scores only, through `compositeScore`; the flag date is the season start.
  - Stress (§12.3), `backtestMetrics` (§12.4; leads floored at 0; lift `null` = "n/a") and `backtestHeadline` (wording in `src/config/backtest.ts`).
  - `runBacktest`: district result, a per-segment breakdown, and the cut-off the UI shows.
  - Presets (heat 2024, Chennai 2023) and their acute thresholds (the §7 Amber bands) are in `src/config/backtest.ts`. `loadHazardDailyEvents`, `loadDemoDpd` and `dpdFromCsv` are in `src/data/loaders.ts`.
- **Interpretations (no formula change; flagged to the PO):**
  1. A chronic flag is per district: flagged when the baseline composite of **any segment that counts towards stress** (≥ 5% of the district's exposure) is Amber or Red. This mirrors the §12.3 stress rule. In the per-segment breakdown, only that segment's composite is used.
  2. Exposure is each district-segment's **latest** month, not the file's last month. This is the same on the demo data and more robust for uploaded histories that end at different months.
  3. "ΔDPD ≥ τ" is compared with a 1e-9 pp tolerance, so an exact 1.5 pp rise (e.g. 0.025 − 0.010) counts. On the demo data this matches the pipeline.
  4. The result's `flags` hold evaluated districts only. A flagged district with no lending book is left out, as in the confusion matrix.
- **Why:** The pipeline's reference implementation (`pipeline/backtest_demo.py`, used to calibrate κ) gives an exact cross-check. A test runs the engine on the committed files and matches it on both presets:
  - heat 2024 acute: TP 227, FP 151, FN 85, TN 314; recall 72.8%, precision 60.1%, lift 2.82, lead 2.29 weeks; per-segment recall and precision as in `kappa_calibration.md`;
  - Chennai 2023 acute: TP 1, FP 25, FN 36, TN 715.
  Each run takes about 0.2 s on the full demo.
- **Alternatives:**
  - Chronic flag from the largest-exposure segment only: drops the stress rule's symmetry.
  - Flag from the event peril's score alone: §12.2 says composite.
  - Index-based rolling window, as in Python: the same for consecutive days, but wrong if a day is missing.
- **Consequences:**
  - The demo shows that the chronic method does not separate the 2024 heat stress (recall 40%, precision 42%, lift 0.94; acute: lift 2.8). The planted effect is excess heat above each district's own climatology, which a baseline score cannot see. The Lab (4.5.5) will show both methods side by side under the method-demo banner.
  - The golden tests B-01 to B-06 and leakage tests L-01 to L-03 are 4.5.4. The unit tests already cover the same fixture and rules.

---

### ADR-064 · 2026-12-18 · Backtest framing, metric definitions and recall link; methodology v0.12 (PO decision on the 4.5.3 finding)
- **Decision:** The PO accepted the 4.5.3 finding (demo heat 2024: chronic recall 40%, lift 0.94; acute recall 73%, lift 2.8) with these changes:
  1. **Framing.** Both methods stay in the Backtest Lab, side by side under the method-demo banner. The chronic method is never described as failed. The Lab says: "The chronic score shows where risk lives. It is not designed to catch short-term anomalies. Anomaly-based early warning shows when it bites." On demo data it adds: "Synthetic data. The DPD effect is planted from heat above each district's own normal, so this shows the two methods behave differently, not that either works on a real book." This is METHODOLOGY §12.6; the wording is in `BACKTEST_TEXT` (`methodRoles`, `syntheticNote`).
  2. **Metric definitions** in METHODOLOGY §12, version bumped to **v0.12**:
     - the flagging rule behind each method in full, with ADR-063 interpretation 1 now approved as A-29 (chronic: any segment with ≥ 5% of the district's exposure has a baseline composite ≥ 40);
     - which districts are counted;
     - what recall and precision count;
     - what lift is measured against: the stress rate of **unflagged districts in the same backtest**, not the national average or random selection;
     - the latest-month exposure and the inclusive "≥ τ" rule (ADR-063 interpretations 2 and 3).
     The PO chose to document the current rules rather than add an exposure-ranked (top-decile) rule. The Lab's definition texts are in `BACKTEST_TEXT.definitions`.
  3. **Business-case link (M13).** B1 stays `ClimateCreditCost` = the engine's chronic ΔECL × PreventableShare, never a recall. The recall adjustment to PreventableShare is available only for **early-warning (acute) recall on the user's own DPD history** (YOUR DATA); demo or chronic recall never applies (A-30, `BACKTEST_RECALL_LINK`, TESTING R-07). The PO picked this from the options after the original message was cut off.
- **Re-stamp:** `METHODOLOGY_VERSION` v0.12; the four JSON data files, the data dictionary and the manifest were re-stamped (only the version fields and hashes change); version-pinned tests were updated. No score, loss, threshold or coefficient changes; demo backtest results unchanged.
- **Why:** A low chronic recall on an event backtest is expected by design: chronic shows where, early warning shows when. Without stated definitions, a recall or lift figure can be misread, especially lift's baseline. Tying the business case to measured recall only on real data and the method built for timing stops a planted demo signal from inflating the ROI.
- **Alternatives:** Drop the chronic method from the Lab (loses the "where" story). Let demo recall adjust PreventableShare (the planted effect would drive the ROI). Add a top-decile rule (PO declined for now).
- **Consequences:** 4.5.5 (Lab UI) must show both methods, the roles, the synthetic line and the definitions (PRD M12 criteria added). 4.5.6 (business case) must enforce A-30 (R-07 added). A guard test (`src/config/backtest-text.test.ts`) keeps the config wording in line with METHODOLOGY.

---

### ADR-065 · 2026-12-18 · Backtest golden and leakage tests run through the real path, with planted look-ahead to prove the leakage tests bite (ROADMAP 4.5.4)
- **Decision:**
  - **B-01 to B-06** (`backtest.golden.test.ts`) use a 100-district DPD fixture: 24 months flat at 2%; a +2 pp rise in July 2024 for the 20 stressed districts; flag dates set as whole weeks before 1 July, so the 15 lead times are exact with a median of 4. The fixture runs through `evaluateBacktest`, the same path as the app.
  - B-04's "negative leads floored to 0" is checked on `backtestMetrics`. The window starts the month after the flag, so `evaluateBacktest` itself cannot produce a negative lead.
  - B-06 checks the full headline sentence.
  - **L-01 to L-03** (`backtest.leakage.test.ts`) are properties over random dates, random daily series (1–5 districts, 1–60 days, null gaps) and random acute rules:
    - L-01: `pointInTime` never returns a later record or drops an earlier one; and every acute flag is reproduced from only the records dated on or before it.
    - L-02: chronic flags are unchanged by any future-horizon scores, and in `runBacktest` by the dated series.
    - L-03: rewriting a flagged district's data after its flag date changes no flag; rewriting every district after a cut-off changes no flag dated on or before the cut-off and adds none.
  - The CI integrity check now requires every B and L ID in TESTING.md to be named by an engine test.
- **Why:** These tests carry the Backtest Lab's credibility claim ("no look-ahead, ever"). To show they would catch leakage, two look-ahead bugs were planted temporarily: acute flags reading 3 days ahead failed L-01 and L-03; chronic flags reading 2050 scores failed L-02. The engine was restored unchanged.
- **Alternatives:**
  - Golden tests on `backtestMetrics` alone: misses the stress rule and lead-time arithmetic.
  - Leakage by example only: misses edge cases such as missing days, window edges and null values.
- **Consequences:** No engine, methodology or data change. A future change to `backtest.ts` that adds look-ahead or reads future scores fails CI.

---

### ADR-066 · 2026-12-18 · Backtest Lab UI: both methods side by side, one map with a method switch, print-page slide; DPD upload split to 4.5.5b (ROADMAP 4.5.5)
- **Decision (PO):**
  - **Scope.** The DPD upload moves to a new ROADMAP item, 4.5.5b, before the 4.5.9 e2e tests (E-13 needs it). 4.5.5 builds the Lab on the demo DPD history.
  - **Map.** One map of hits, misses, false alarms and all-clears, with a Chronic | Early warning switch; the metrics stay side by side.
  - **Slide.** A print page, `/backtest/slide`: one A4 landscape page saved through the browser's print dialog, as the board summary does (ADR-060). No new dependency.
- **Design:**
  - `/backtest` (`BacktestLab`) runs both methods for the selected preset through a new worker method, `engineApi.backtest` (`runBacktest` over Comlink), via `useBacktest`. As with `useSideRuns`, a result is shown only while its inputs are current. Each run takes about 0.2 s per method.
  - The event windows and demo DPD (about 4 MB) load only when the Lab or slide opens: store `loadBacktestData`, `backtestData`, `backtestLoad`. The preset and stress settings live in the store (`backtestSettings`), so the slide reruns the same backtest.
  - The chronic flag uses the current assumptions' weights (β, damage ratios), consistent with the rest of the app.
  - `src/lib/backtest-lab.ts` (pure) builds the inputs and turns the results into:
    - rule and cut-off texts;
    - metric rows with the v0.12 definitions;
    - the confusion cells;
    - segment rows;
    - map categories.
  - Wording, limits (τ 0.5–5 pp; window start 1–3, end ≤ 6) and outcome colours are in `src/config/backtest.ts`.
  - The colours are colour-blind-safe (Okabe–Ito). The legend shows counts, and a table lists every flagged or stressed district, so the map is not the only way to read the result.
  - The method-demo banner and the synthetic-data line (§12.6) sit above the settings and on the slide.
  - The slide uses a named CSS page (`@page slide`, A4 landscape), so the board summary stays portrait. Its date comes from the run, which keeps the server render free of dates. It always says DEMO, because the DPD history is the demo one until 4.5.5b.
- **Why:**
  - Splitting keeps the Lab reviewable now. The upload needs its own validation rules (DATA §3.5, UPLOAD_RULES `dpdMinMonths` / `dpdFullMonths`).
  - One map halves the map rendering, and the switch keeps the comparison one click away.
  - The print page matches the existing export pattern.
- **Alternatives:** Lab and upload in one task; two maps side by side; a .pptx file (new library).
- **Consequences:**
  - The Lab shows demo results only, under the banner.
  - 4.5.5b adds the DPD upload and the YOUR DATA mode. With it, the business-case recall link becomes available (A-30).
  - E-11 (Lab e2e) is in 4.5.9.

---

### ADR-067 · 2026-12-18 · DPD history upload in the Backtest Lab, with the Lab's own data label (ROADMAP 4.5.5b)
- **Decision (PO):**
  - **Where.** The upload sits on the Backtest Lab page, not on the Data page.
  - **Label.** The Lab and its slide have their own data label. While the user's DPD history is held, a YOUR DATA notice replaces the method-demo banner and the slide stamp says YOUR DATA. The header keeps following the portfolio. When the portfolio is still the demo, the Lab adds one line saying the header label is for the portfolio. "Clear my data" on the Data page clears the DPD history as well.
- **Design:**
  - The portfolio upload's session and worker gained a template choice (`load(…, "dpd_history")`), `validateDpd` and `finishDpd`. File bytes are transferred to the worker; only headers, counts and messages come back until "Use this DPD history".
  - `validate-dpd.ts` (pure) applies the checks in DATA §3.5. A district code not in the climate data is left out with a warning, as for portfolio uploads.
  - The store holds `backtestUpload` in memory only. `selectBacktestDataMode` gives the Lab's label. `useBacktest` reruns when the upload changes, and `backtestInputs` takes the DPD rows.
  - `MappingStep` can now show a fixed template (no template choice). The rejected-rows table is shared.
- **Fix found on the way:** `readRateColumn` built its warning with `Math.max(...values)`. On a percent column of about 68,000 rows this overflowed the call stack, and the same applied to portfolio uploads with percent PDs above roughly 65,000 rows. It now uses a loop, with a regression test on 200,000 values.
- **Why:**
  - One page for the whole backtest.
  - A separate label avoids marking pages that still use the demo portfolio as YOUR DATA.
  - Reusing the upload worker keeps one privacy path: no network, no storage.
- **Alternatives:** upload on the Data page as a fourth file type; one app-wide label.
- **Consequences:**
  - The A-30 recall link (business case, 4.5.6) can check `selectBacktestDataMode === "your-data"` together with the early-warning method.
  - E-13 (upload, then YOUR DATA, then zero network requests) is added to the e2e suite in 4.5.9. The 4.5.5b production probe saw no requests after upload and empty browser storage.

---

### ADR-068 · 2026-12-18 · Business-case engine: one pure function, rupees, link reasons in config (ROADMAP 4.5.6)
- **Decision:** `src/engine/business-case.ts` holds `businessCase(input)` and `linkPreventableShare(share, link)`, which implement METHODOLOGY §13 as written. Inputs and outputs are in rupees; formatting to crore happens at display.
  - **Levers.** All five levers are always reported, with `enabled`; a lever that is off contributes 0.
  - **Case multiplier.** It scales each lever's value, which is the same as scaling the benefit inputs, since each lever is linear in one of them (R-02: 10.5 × 0.5 = 5.25). It never scales costs.
  - **B3.** It uses `max(0, CurrentBlanketBuffer − ΔECL)` with the same chronic ΔECL as B1. The §13.4 example's CapitalFreed of 30 crore is a blanket buffer of 50 crore (`BUSINESS_CASE_EXAMPLE.currentBlanketBufferInr`).
  - **Costs.** One-time = build + build team-months × loaded monthly cost. Annual run = cloud + LLM + data + ongoing team-months × loaded monthly cost.
  - **n/a values.** Payback is n/a (null) when NetAnnual ≤ 0. ROI is n/a when the 3-year cost is 0, rather than dividing by zero.
  - **Cumulative series.** `cumulativeInr` gives years 0 to 3 for the M13 chart.
  - **Recall link (A-30).** Off unless the switch is on. It applies only to early-warning recall in YOUR DATA mode (`BACKTEST_RECALL_LINK`), before the case multiplier. In every other case it is "unavailable", with a reason from `BUSINESS_CASE_LINK_TEXT`: no backtest, demo data, chronic method, or no recall. A recall outside [0, 1] is rejected.
  - **Bad inputs.** Negative or non-finite amounts, rates above 1 and unknown cases throw a `RangeError`.
- **Why:** The formulas are the source of truth, so the function mirrors them line by line. Rupees match every other engine function (RULES §4). Reasons in config let the UI show why the switch is off without wording in the engine.
- **Alternatives:** a crore-based engine (rejected: mixed units); reading recall straight from the store (rejected: the engine stays pure, and the UI passes `{recall, method, dataMode}`).
- **Consequences:** The 4.5.7 UI fills the inputs from engine outputs and defaults. The 4.5.8 Excel export must give the same numbers as live formulas; E-12 checks R-01 to R-03.

---

### ADR-069 · 2026-12-18 · Business Case page: worked-example inputs, the Lab's last hit rate, chronic ΔECL from a side run (ROADMAP 4.5.7)
- **Decision (PO):**
  - **Starting values.** Inputs that are not from the engine start on the METHODOLOGY §13.4 worked example: premium 500 crore, buffer 50, consultant 0.3, 50 team-days at 0.002, build 0.5, run 0.2. They are tagged "default assumption", and an edited field turns to "user input". Exposed premium is a user input, as METHODOLOGY §13.1 says: the data has no premium. The PRD M13 wording now says this.
  - **Hit rate.** The recall link uses the Backtest Lab's last run. When a Lab run finishes, its early-warning hit rate, event and data mode go to the store (`labRecall`, memory only). A change of DPD history, or "Clear my data", drops it.
- **Design:**
  - `/business-case` → `BusinessCaseView` (`src/components/business-case/`).
  - B1 and B3 use the chronic annual ΔECL for the selected horizon and scenario: the page's own results in chronic mode, or one short side run (`useSideRuns`, `chronicInput`) when the app is in event mode. Its source tag is "from engine".
  - `src/lib/business-case-view.ts` (pure) handles units (₹ crore, %, counts), parsing within limits, source tags, the engine input, lever rows, KPI texts and the switch state.
  - Field specs, labels, colours and wording are in `src/config/business-case.ts`. Settings live in the store (`businessCase`), so the 4.5.8 Excel export reads the same inputs.
  - The hit-rate switch is disabled and stays off, with the reason, unless an early-warning hit rate from your own DPD is held (A-30). When it is on, the page shows the adjusted share and its arithmetic.
  - Charts are plain SVG (ADR-049): annual benefit by lever, and the cumulative net position for years 0 to 3. Each has a table view and printed values; negatives read "−₹0.50 cr".
- **Why:**
  - The page opens on a complete, checkable case: the defaults with a ₹20 crore ΔECL reproduce R-01 exactly.
  - Reading the Lab's result avoids loading about 4 MB of backtest data on this page.
  - Using a side run only in event mode avoids a duplicate engine run.
- **Alternatives:** start the user inputs at zero; run the backtest on the page.
- **Consequences:**
  - The hit rate reflects the Lab's last settings. The note names the event and the data mode.
  - 4.5.8 builds the Excel export with live formulas from `businessCase` settings and the same ΔECL.

---

### ADR-070 · 2026-12-18 · Business Case Excel export: values on Inputs, live formulas on Calculations and Summary (ROADMAP 4.5.8)
- **Decision:** "Export Excel" on `/business-case` writes three sheets in the browser:
  - **Summary:** formulas that point at Calculations (case, ΔECL, B1 to B5, benefit, run cost, net, one-time cost, payback, ROI, cumulative net after 3 years).
  - **Inputs:** values only, each with its unit and source tag: the engine's chronic ΔECL, the 17 fields, the lever switches (1/0), the selected case and the three multipliers, and the backtest link (applied 1/0, measured hit rate, reference hit rate, cap).
  - **Calculations:** one formula per §13 step that points at Inputs: multiplier, preventable share used, capital freed, B1 to B5 (switch × multiplier × lever), benefit, run cost, one-time cost, net, payback `IF(net>0, …, "n/a")`, 3-year cost, ROI `IF(cost>0, …, "n/a")`, and cumulative years 0 to 3.
  - Every sheet carries the illustrative note, the data mode, the disclaimer and the export stamp. Rupees are shown in crore.
- **Design:**
  - Builder: `src/lib/export/business-case-workbook.ts` (pure).
  - `SheetValue` gains typed cells (`{number|formula, kind}`), so one column can mix units. `xlsx.ts` writes `type: "Formula"` cells without a leading "=".
  - New formats: `croreExact` (so 0.002 crore stays readable) and `decimal`.
  - The backtest link is written as applied (1) only when the page applied it. Otherwise the share is used unchanged.
- **Why:**
  - The live formulas let a reviewer audit and rework the case in Excel.
  - The tests evaluate the exact formula strings with a test-only evaluator (`src/lib/export/__tests__/formula-eval.ts`). They must give R-01 to R-03 and match `businessCase()` for 200 random inputs, including the link states and the n/a cases. A deliberate formula error fails the tests.
  - The probe used LibreOffice to recalculate the exported file. It reproduced R-01 to R-03 exactly and matched the page (₹17.94 cr, Optimistic, demo).
- **Alternatives:** values only, with no formulas; formulas with cached values (write-excel-file cannot write them, and a zip post-process would need a new dependency).
- **Consequences:**
  - Formula cells carry no cached value. Excel, LibreOffice and Google Sheets work them out on open, but a quick-look previewer may show them blank.
  - No new dependency.
  - The formulas restate the engine, so a change to §13 must change both. The property test catches any drift.

---

### ADR-071 · 2026-12-18 · E2E E-11 to E-13: engine-checked Lab, Excel read back with formulas, shared leak recorder (ROADMAP 4.5.9)
- **Decision:**
  - **E-11.** "Matches engine" is checked by running the backtest engine (`backtestInputs` + `runBacktest`) inside the Playwright test, on the same served files. The page's headlines and every metric cell must equal it.
  - **E-12.** The downloaded workbook is read back by a small reader in `e2e/xlsx-reader.ts`: the zip's central directory, `zlib.inflateRawSync` and the sheet XML. The test's own evaluator (`src/lib/export/__tests__/formula-eval.ts`) then runs the file's formulas. "Values match R-01 to R-03" is checked by setting the file's ΔECL input to the §13.4 ₹20 crore and evaluating.
  - **E-13.** The upload has the template's header with the demo DPD rows (enough months for a real run), and every exposure is set to a marker. The V-09 recorder moves to `e2e/leak-check.ts` and is shared.
- **Why:**
  - Readers such as read-excel-file return cached values only, and our formula cells have none (ADR-070). A full xlsx library would be a new dependency for a test.
  - The 3-row template alone covers one district, too thin for a backtest.
- **Alternatives:** LibreOffice in CI (heavy, not on the runner); compare the formula strings only (would not prove the values).
- **Consequences:**
  - No new dependency.
  - The reader covers only what write-excel-file writes (shared strings, numbers, `<f>`). The README gains the 2-minute demo script (BRIEF §9).

---

### ADR-072 · 2026-12-18 · Release check: CSP with connect-src 'self', Zod jitless, accurate attribution; v0.1.5 tag held (ROADMAP 4.5.10)
- **Decision (PO):**
  - Run SECURITY.md §2 now and fix what fails. Hold the `v0.1.5` tag until ROADMAP 4.6 to 4.8 and Phase 5 are done: v0.1.0 was never tagged, and its Scenarios (M6) and Regulatory (M9) pages are still placeholders.
  - Add a Content Security Policy now.
- **Design:**
  - `src/config/security-headers.ts` builds the headers; `next.config.ts` sends them on every route.
  - `connect-src 'self'` only. Open-Meteo (V1) and the LLM providers (v0.2) are called server-side by the same-origin `/api/forecast` and `/api/ask`, so the page never needs another host. That is stricter than the old checklist wording and gives a browser-level block on data leaving the page.
  - Scripts keep `'unsafe-inline'`, because Next.js inlines its bootstrap; nonces would need every page rendered dynamically. `'unsafe-eval'` is allowed only in development (React refresh).
  - Also nosniff, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and a Permissions-Policy.
  - `z.config({ jitless: true })` in `src/data/schemas.ts`. Zod 4 probes `Function("")` to decide whether to compile validators with `eval`; under the CSP that probe logged a violation on every page. Validation results are unchanged.
  - The footer credits come from `DATA_ATTRIBUTION`, matching `manifest.json`: World Bank CCKP, LGD / DataMeet and GHSL are added; NASA NEX-GDDP and Open-Meteo, which are not used, are removed. Open-Meteo returns with the V1 forecast.
  - `lucide-react` removed (never imported).
- **Tests:**
  - Unit tests for the headers and for jitless.
  - `e2e/security-headers.spec.ts`: headers on every page, no violation while the app runs (workers, blob download), and a self-check that an off-site POST is blocked.
  - Production probe: zero violations.
- **Alternatives:** nonce-based CSP via middleware (forces dynamic rendering); allow Open-Meteo in `connect-src` as the old checklist said (not needed, wider).
- **Consequences:**
  - A future client-side call to another host fails until the CSP and this ADR change; that is the intent.
  - `pnpm audit` is not in CI (ARCHITECTURE corrected).
  - Open for the PO: RULES §10's example list still names NASA NEX and Open-Meteo.

---

### ADR-073 · 2026-12-18 · E2E E-01 to E-03, axe on every page, start-up data in the worker, Lighthouse gate on desktop (ROADMAP 4.6)
- **Decision (PO):** download Lighthouse 12 with `npx` for this task; run Playwright and axe on pushes to main as well as on pull requests; make Lighthouse a failing check (Performance ≥ 80, Accessibility ≥ 90).
- **Found:**
  - Until now the "Playwright and axe" step ran only on pull requests, and no pull requests are opened, so no e2e test had ever run in CI. Earlier PROGRESS and SECURITY notes that said otherwise are corrected.
  - Axe on every page: two contrast failures. The sidebar "V1" badge on the highlighted item was 3.88:1. The Entities "Scoring the portfolio…" message was dimmed with the stale results, at 2.29:1.
  - Lighthouse (mobile profile, before this task): Performance 47 to 70 on the five main pages; Accessibility 100. The causes:
    - Start-up CSV parsing and Zod validation of the 70,000-row demo portfolio on the main thread, made slower by `jitless` (ADR-072).
    - A layout shift of 0.19 to 0.23 on desktop when results replace the loading message and push the footer down.
- **Design:**
  - `engineApi.loadStartup` and `engineApi.loadBacktest` fetch, parse and validate in a short-lived engine worker (`loadStartupDataInWorker`, `loadBacktestFilesInWorker`), so the main thread only receives the parsed data.
    - Errors cross the worker as plain data (`settle` / `unsettle`) and come back as the same `DataLoadError`, with the same kind, file and message.
    - Where there is no `Worker`, the same loader runs on the main thread.
    - The store's `loadData` and `loadBacktestData` take the loader as an optional argument; tests keep the main-thread loader.
  - `<main>` is at least one screen tall, so the footer starts below the fold.
  - The badge takes the link's colour; the loading message is never dimmed.
  - `scripts/lighthouse-gate.mjs` runs Lighthouse 12 on `/`, `/map`, `/simulator`, `/backtest` and `/business-case`. Each page gets 3 desktop runs; the gate fails if the median is below a threshold. One mobile run per page is printed for information only.
- **Why desktop:** the PRD's target is "Desktop-first (1280px+); usable on tablet; read-only summary on mobile". The median of 3 runs keeps the gate steady; single runs vary by up to ±7 points.
- **Results (production build, this machine):**
  - Desktop Performance 93 / 85 / 89 / 92 / 100; Accessibility 100 on every page.
  - Mobile, information only: 72 / 67 / 58 / 71 / 82.
- **Alternatives:**
  - Gate on mobile: four of five pages fail. What remains is Leaflet drawing about 780 districts and copying the 70,000 rows between threads. Fixing that means keeping the portfolio inside the worker, an architecture change.
  - Report-only Lighthouse (no gate).
  - Lazy-mount the Overview mini-map: it is partly above the fold, so this would not help.
- **Consequences:**
  - CI on main now runs about 17 e2e tests and 20 Lighthouse runs; the job timeout goes from 25 to 40 minutes.
  - Mobile performance is a known gap for the read-only summary; an idea for later, not 4.6.
  - Parsing in the worker gives up about 70 ms per structured-clone copy, against about 380 ms of parsing and validation removed from the main thread.

---

### ADR-074 · 2026-12-18 · README for the MVP: screenshots from a script, honest status table, contract test (ROADMAP 4.7)
- **Decision:**
  - The README opens with the exact RULES §7 disclaimer and an Overview screenshot.
  - A "What is built" table gives each module's status: built, ROADMAP 5.1/5.2, v0.2 or V1. Scenario Explorer, Regulatory mapping and Ask Sanket are listed as not built yet; the old feature list presented them as MVP features.
  - Six screenshots, one per step of the demo script, sit in `docs/screenshots/`. They are taken from a production build on the demo data by `scripts/readme-screenshots.mjs` (Playwright, already a dependency), at 1350 × 940.
  - New sections: quick start and commands, privacy and security (browser-only data, `connect-src 'self'`, blocked personal-data columns), and disclaimers (synthetic data, assumptions, illustrative claims, method-demo backtest, worked-example business case, "mapped to" for regulation).
  - `src/config/readme.contract.test.ts`: the README must carry `DISCLAIMER` word for word and every `DATA_ATTRIBUTION` source. Every linked image must exist, and "compliant", "compliance" and "validated" (except "not validated") must not appear.
- **Why:** a script keeps the screenshots reproducible when the UI changes. The contract test stops the README drifting from the app's own disclaimer and credits (it had already drifted once, ADR-072).
- **Alternatives:** hand-taken screenshots (not reproducible); an animated GIF (large, cannot be diffed); JPEG (smaller, blurs text).
- **Consequences:**
  - About 950 KB of PNGs in the repository. Retake them with the script after visible UI changes.
  - The status table must be updated as Phase 5 and v0.2 land.

---

### ADR-075 · 2026-12-19 · Scenario Explorer: 7 runs in a side worker, page-local comparison, group district score (ROADMAP 5.1)
- **Decision:**
  - `/scenarios` runs the engine 7 times in chronic mode: baseline once, then each of the 3 scenarios at 2030 and 2050, on today's book. The runs go through `useSideRuns` in a short-lived worker, so the page's main results stay as they are.
  - The matrix shows group loss (ΔECL + AAL) and the group's exposure-weighted score for each cell, with the change against baseline. Baseline is one cell: it uses observed climate, so it is the same for every scenario.
  - Clicking a future cell sets the comparison for this page only. It starts at 2050 · Hothouse, or at the header's choice when the header is on a future horizon. The header, which drives the other pages, does not change (PO choice).
  - The change map and the "biggest movers" table use the group district score (GDS, §6.5), in score points, baseline → selected (PO choice). The movers table shows the 10 biggest rises and the peril whose hazard score rises most there.
  - The A-20 note (hothouse heat below orderly in some districts) is computed from the hazard file, not typed in: 139 districts, up to 28.4 score points, mainly Uttar Pradesh, Bihar, West Bengal and Jharkhand. The caveats box covers A-09 (proxy mapping), A-08 (cyclone ×1.0) and "today's book".
  - Bins and colours are in `src/config/scenario-explorer.ts` (Okabe–Ito blue for "lower", grey for "little change", orange steps for rises). `src/lib/scenario-explorer.ts` is pure and has its own tests.
- **Why:** the comparison is a question you ask on this page, so moving the global header would surprise people on other pages. The group district score is a single figure per district, the same one the Hazard Map and Overview use, so the map and movers line up with the rest of the app.
- **Alternatives:** change the header from a cell (rejected: side effect on other pages); rank movers by ΔECL in rupees (favours the biggest books, not the climate change); hard-code the A-20 numbers (they would go stale when the hazard file changes).
- **Consequences:**
  - On the demo data, all 7 runs finish about 5 s after the page opens (70k rows each).
  - On the demo book, Hothouse does not have the highest loss: at 2030 it is the lowest of the three (₹50.43 cr against ₹51.20 cr for Orderly), and at 2050 it is below Orderly (₹53.30 cr against ₹53.73 cr). This fits A-20 (each scenario uses a different set of models; the heat inversion is in high-exposure states), and the note beside the matrix explains it. A common model set (V1) should remove it.

---

### ADR-076 · 2026-12-19 · Regulatory mapping from the issuers' own texts, in METHODOLOGY §15 (ROADMAP 5.2)
- **Decision:**
  - The output-to-requirement rows live in a new METHODOLOGY §15 (PO choice). `src/config/regulatory-map.ts` mirrors it, and `regulatory-map.test.ts` checks every source and row against the markdown, so the two cannot drift. This ends ADR-020's "rows stay empty until the methodology lists them"; the old empty-list check in `methodology-values.test.ts` moved to the new test.
  - The methodology version stays v0.12: §15 changes no formula, threshold or coefficient (§14).
  - Each reference was read in the issuer's own text on 2026-12-19 (PO approved network access to rbi.org.in, rbidocs.rbi.org.in, irdai.gov.in, sebi.gov.in and ifrs.org). Ind AS 109 para 5.5.17 could not be read from an allowed host, so it is tagged "To verify" on the page.
  - `/regulatory` has three tabs: an all-frameworks matrix (outputs × sources, PRD M9 criterion 1), "For lenders (RBI)" and "For insurers (IRDAI)" (criterion 2). Each source shows its reference, status, who it applies to and a link (criterion 4). The words are "supports" (a Sanket number is a direct input) and "mapped to" (relevant background) only (criterion 3). A "Not covered by Sanket" box lists the gaps.
- **Findings from the sources (for the PO):**
  - The RBI disclosure framework is still the Feb 2024 draft; no final version was found.
  - The RBI NBFC Directions of 28 Nov 2025 (RBI/DOR/2025-26/364) apply only to deposit-taking NBFCs and HFCs (para 3). Their operative paragraphs (6–19) cover green deposits only; the climate-risk assessment is in the Introduction's stated objective. Mapped accordingly ("mapped to"), with the green-deposit paragraphs listed as not covered.
  - The IRDAI CG Regulations 2024 have no "climate risk self-assessment". The requirement is Regulation 11(2): the Board establishes a Climate Risk Management framework. The 22 May 2024 Master Circular has no climate text. RELEASE-PLAN and PRD wording kept as is; flagged "To verify" on the page.
  - BRSR Core KPIs are about the entity's own operations, so no Sanket output maps to them; the full BRSR format's Section A Q26 (material risks with financial implications) does.
- **Why:** M9 needs links and the right paragraphs; quoting from memory risked wrong references in a page meant for disclosure leads.
- **Alternatives:** rows in config only (METHODOLOGY would stop being the single source); references from memory, all marked "To verify" (weaker; rejected by the PO).
- **Consequences:** when a regulator finalises or amends a text, update §15 and the config together (the test fails otherwise) and change the checked date. The `InfoRef` popover must not sit inside a `<p>` (it renders `<details>`); a component test now checks the nesting.

---

### ADR-077 · 2026-12-19 · v0.1.0 and v0.1.5 tagged together; gitleaks from source; audit in CI (ROADMAP 4.8, 4.5.10)
- **Decision (PO choices):**
  - Tag `v0.1.0` (demo-ready: M1–M6, M8, M9, M11) and `v0.1.5` (adds M12 Backtest Lab and M13 Business Case) on the same `main` commit, `a261c8b`, the last commit with a green CI run that includes e2e and Lighthouse. Both scopes were complete there; the later commits on the branch are docs and the CI step below.
  - The full-history secret scan uses gitleaks v8.30.1. Release binaries cannot be downloaded from this environment, so it was built from the tagged source with Go (modules checked against `go.sum`) in the scratch folder; it is not a project dependency.
  - CI runs `pnpm audit --audit-level=high` after Install, on every pull request and push to `main`. Moderate advisories do not fail the build; they are listed in the SECURITY.md §4 log.
  - RULES §10 lists the sources actually used, matching `DATA_ATTRIBUTION` and the manifest.
- **Why:** both release scopes were done, and tagging one commit twice keeps the release plan's numbering without inventing a scope split. The audit step catches a new high advisory between releases rather than at the next tag.
- **Alternatives:** tag only v0.1.0 (leaves a finished scope untagged); install gitleaks as a dev dependency (a new package for a release-time check); ask the PO to read GitHub's alerts page (could not be checked from here).
- **Consequences:** the tags could not be pushed from the cloud session (git tag push and the GitHub tag API were both refused; only the session branch is writable), so the PO creates them on GitHub at `a261c8b`. A high or critical advisory in any dependency now fails CI until it is fixed or documented. The audit needs the npm registry at CI time.

---

### ADR-078 · 2026-12-19 · V-08 timing tests run on their own, median of 3 (TESTING V-08)
- **Decision (PO choice):** the two 100k-row timing tests (`upload.perf.test.ts`, `engine.perf.test.ts`) leave `pnpm test` and `pnpm test:coverage` (`--exclude 'src/**/*.perf.test.ts'`) and run in `pnpm test:perf`: no coverage, one file at a time (`--no-file-parallelism`), console output kept. CI runs it as a "Performance budgets" step right after the unit tests. Each budget takes one warm-up, then the median of 3 timed runs (shared helper `src/setup/median-timing.ts`, with its own tests); the upload test builds a fresh session for every run. The budget stays 3 s.
- **Why:** V-08 failed 2 of the last 7 `main` merges (3.33 s and 3.41 s) with no code change; CI timings ranged 1.66–3.41 s over 13 runs. Locally the same upload took 0.67 s alone and 1.3–2.2 s inside the coverage suite, so the noise came from v8 coverage and the other test files running in parallel, not from the code. Alone and without coverage it now takes 0.6–0.8 s (engine 0.87–1.19 s, worker round trip 0.90–1.13 s).
- **Alternatives:** raise the budget (hides a real slowdown and moves away from the PRD's 3 s); retry the test on failure (a flaky gate); best-of-3 everywhere (the engine test used it; the median is slightly stricter, since two of three runs must be under budget).
- **Consequences:** `pnpm test` no longer checks the timings; run `pnpm test:perf` too (CLAUDE.md commands list). Coverage is unchanged (lines 96.1%, engine thresholds pass) because the timing tests exercised code that other tests already cover. A one-off slow run no longer fails CI; a slowdown on most runs still does (mutation check: a 500 ms budget fails at 895 ms).

---

### ADR-079 · 2026-12-21 · E2E: a second, keyed production server for E-14
- **Decision:** Playwright starts two servers. The dev server (port 3100) runs every spec except `ask.spec.ts`, with all LLM keys set to empty strings so E-09 always sees "no key" (an empty value already in the environment wins over `.env.local`). A production server (`next start`, port 3101) with a fake Groq key runs `ask.spec.ts` (E-14) in project `chromium-llm-key`; the test mocks `/api/ask` in the browser, so nothing reaches a provider. On CI it uses the build made in the step before; locally its command builds first (about a minute) so E-14 tests current code. Both runtime skips are removed.
- **Why:** E-14 returned early and passed whenever the server had no key, which is always the case on CI, so it checked nothing there; locally the opposite held for E-09. Two `next dev` servers cannot share one project folder (Next 16 locks `.next/dev`), and a second build folder would make Next rewrite `tsconfig.json`. A production server also covers the fault fixed in `ab71188` (key status frozen at build time).
- **Alternatives:** keep the skips (one of the two tests never runs anywhere); give the app a test-only switch for the key status (test code in production paths); a second dev server with its own `distDir` (rewrites `tsconfig.json` on each run).
- **Consequences:** `pnpm test:e2e` locally runs a production build first. E-09 and E-14 run everywhere. Mutation checks: removing the fake key, or deciding `/ask` at build time again, both fail E-14.

---

### ADR-080 · 2026-12-21 · Vercel: public production address, protected previews, Node 24 (ROADMAP 0.8)
- **Decision (PO choices):** Vercel project `sanket` (Hobby, team "pyneayantika's projects") linked to `pyneayantika/Project_Sanket`; production branch `main`, so every push to `main` deploys and other branches get preview deployments. Production address `https://sanket-ashen.vercel.app` is public; Vercel Authentication stays on for deployment-specific URLs and all previews (`prod_deployment_urls_and_all_previews`). Node pinned to 24.x on Vercel and in `package.json` `engines`, matching CI. Non-secret Ask Sanket settings are Vercel environment variables (`GROQ_MODEL`, `GEMINI_MODEL`, `LLM_FALLBACK_ORDER=groq,gemini`, `LLM_ENABLED`, `NEXT_PUBLIC_DEPLOYMENT=public`); the PO adds the provider keys (`GROQ_API_KEY`, `GEMINI_API_KEY`) in the Vercel dashboard, marked Sensitive. No `vercel.json`: framework and pnpm version are detected.
- **Why:** a portfolio and interview demo needs a link anyone can open; the public build holds synthetic data only and uploads never leave the browser (CSP `connect-src 'self'`, served headers checked on the live site). Previews of unmerged work stay private. Vercel defaulted to Node 26, which CI never tests.
- **Alternatives:** keep everything behind Vercel login until after the UI pass (no shareable link); protect only previews (`preview`), which would also make every production deployment URL public; leave Ask Sanket off on the public site (protects free-tier quota from strangers; the PO chose to turn it on).
- **Consequences:** anyone with the link can use Ask Sanket and so spend the Groq free-tier quota; the route has the guard's size and content limits but no per-visitor rate limit, so watch usage. Functions run in `iad1` (Vercel default). Vercel Hobby is for non-commercial use (BRIEF §10). Each push to `main` redeploys; CI and Vercel build separately, so a red CI does not stop a Vercel deploy.

---

### ADR-081 · 2026-12-21 · Ask Sanket: slim and gzip the aggregates context
- **Decision (PO choice):** the browser sends `/api/ask` a slimmed context, gzipped with the built-in Compression Streams API (no dependency), marked by header `X-Sanket-Encoding: gzip`. Slimming keeps every row the Ask tools read and drops what they never read: per-entity driver tables (`explainByEntity` sent as `{}`), map centroids and other hazard fields, and hazard scores for horizons and scenarios other than the run's (baseline is kept). Non-integer numbers keep 7 significant digits (`ASK_NUMBER_SIGNIFICANT_DIGITS`). The server takes at most 1.5 MB on the wire (`MAX_ASK_WIRE_BYTES`) and unzips with an 8 MB output cap (`MAX_ASK_BODY_BYTES`, replaces 512 KB), then runs the same row-identifier, schema and refusal checks. Plain JSON bodies are still accepted under the same limits. The page shows an error instead of hanging when a reply is not JSON.
- **Why:** on the live site no question could be answered. The demo context was 5.0 MB of JSON (district, entity-district and segment-district tables plus the full hazard file). Vercel refuses function bodies over 4.5 MB (413 `FUNCTION_PAYLOAD_TOO_LARGE`), and our own guard would have refused anything over 512 KB. Tests never caught it: E-14 mocks the reply and the route test used a two-district fixture. The size depends on districts × segments, not on portfolio rows: the demo is 3.7 MB slimmed and about 0.5 MB gzipped; the worst case (every segment in every one of 792 districts) is about 4.1 MB unzipped.
- **Alternatives:** run the tools in the browser and send only each tool result (smallest data footprint, but a round trip per tool call and a larger rewrite); send a fixed summary of the top districts (questions about other districts could not be answered); raise limits only (still over Vercel's cap).
- **Consequences:** what leaves the browser is unchanged in kind (aggregates only, never rows) and smaller. Tests: every Ask tool gives the same answer on the slim and full contexts at demo scale; demo scale fits both limits with headroom; oversize, zip-bomb and corrupt bodies are refused; row identifiers inside a gzip body are still refused; E-16 sends a real, unmocked request on the keyed server and must reach the provider step. Mutation: a server that ignores the gzip header fails four route tests.

---

### ADR-082 · 2026-12-21 · Ask Sanket answer quality: prompt, named rankings, name lookup, rendered answers
- **Decision:** (1) A new system prompt in `src/lib/llm/prompt.ts` replaces the four-line one in the adapter (still one system message). It holds a glossary of data terms (`ewcrs`, `delta_ecl`, …) and rules: rank with `getTopDistricts`, never from the hotspot list; name districts as "Name, State (code)"; give units and bands (thresholds from `RAG` in config); answer every part; state the view once; end with one link to an in-app screen (list built from `NAV_ITEMS`, without V1 pages and Ask itself), with a hint for which screen fits; keep the refusals and the RULES §5 wording. (2) The seed summary adds `top_districts_by_score` (5, with names and bands); hotspots get names and a `hotspot_definition` that says they are not a ranking. (3) `getDistrictDetail` accepts `district_name` (exact, case-insensitive match first, then partial); zero or several matches return candidates, never a guess. (4) Answers render a small Markdown subset (`src/lib/ask/markdown.ts`): paragraphs, bold, italics, inline code, lists, tables, and links only to allowed in-app screens; anything else stays text, and React escapes all of it. No new dependency. (5) Each failed provider attempt logs one line: provider, HTTP status, provider error code and the first 200 characters of its message; never the prompt, aggregates or a key. (6) Optional tool parameters also accept `null` in the schemas sent to providers, and a `null` argument means "not given". (7) On `tool_use_failed` the same provider is asked once more (`TOOL_USE_RETRIES`), then the next provider; other 400s stay final.
- **Why:** the first live answer ranked from the hotspot list (a §6.5 concentration flag sorted by exposure), so it left out the top district, gave bare codes, skipped the group score and showed a Markdown table as pipes. Questions by district name had no way to find a code. Provider failures were invisible: every error became a 503 "busy" with no log. Once logged, the live failures were groq `400 tool_use_failed`: the model sent `band: null`, which our schema did not allow, and a 400 was treated as final.
- **Alternatives:** a Markdown library such as `react-markdown` (new dependency and a wider surface than answers need); a name-to-code tool of its own (one more round trip); rely on the old prompt and tool descriptions only (that is what failed).
- **Consequences:** live check on the public site, 12 of 12 over two rounds (`docs/research/llm-eval.md` §5). The groq free tier limits tokens per minute; a burst of questions can still return "busy", and the log line now says which provider failed and why. A retry or rate-limit message is a possible follow-up.

---

### ADR-083 · 2026-12-22 · Dashboard look, tab by tab: Hazard Map first
- **Decision (PO request):** the analysis tabs move to a dark dashboard look, each with its own layout, one tab per branch. The shell adds the class `dash` on the routes in `DASH_THEMES` (`src/components/layout/nav.ts`); `.dash` in `globals.css` only redefines the existing colour tokens, for screen and not for print, so shared components follow. `--brand` and `--brand-foreground` become tokens so the accent can change per theme. First tab: `/map`. The time view, peril choice, legend and district search sit over the map; the group's books (score, exposure, RAG split per segment, all from the engine output) sit beside it, and choosing one draws its 40 largest districts as circles. `LeafletMap` gets `tone="dark"`; band colours are unchanged and the fill gets stronger with the score inside its band (`MAP.bandOpacity`).
- **Why:** the first build was plain; the PO wants a denser, map-first portal. Redefining tokens keeps one set of components and lets the remaining tabs move one at a time without breaking the others.
- **Alternatives:** the whole app dark at once (large change, hard to review); a dark mode switch (two looks to test for every page, not asked for); a smooth heat surface (scores are per district, so it would suggest detail the data does not have).
- **Consequences:** until the pass is finished, moving between tabs switches between light and dark. Exposure-weighted scores per peril, shown on the design study's book cards, are left out: METHODOLOGY defines no such figure (RULES §1.5). The table view, attributions, disclaimer and header states stay. E-06 expects the dark map's grey for the two outline-only areas. The README screenshot of the map shows the old look until the pass is done.

---

### ADR-084 · 2026-12-22 · Sanket design system is the UI source; "direction A" withdrawn
- **Decision (PO):** the Sanket design system made in Claude Design (tokens, voice, and the four dashboard layouts: HazardMapScreen, EventSimulatorScreen, LendingScreen, GroupOverviewScreen) is the reference for all UI work. A separate light "direction A" pass (ink sidebar, serif type, warm ground, grouped menu, segmented header, Ask box; pushed to `main` on 2026-12-21 as commits `9151d95` to `82efee1`) is reverted in full, and the dark Hazard Map (ADR-083, PR #1) is merged on top. Remaining tabs follow ADR-083: one tab per branch, in the design system's layout, ground and accent for that tab.
- **Why:** direction A was not what the PO expected and broke the design system's rules (Geist only, 1px borders and no shadows, flat module rail, dark dashboard tab by tab). Both changes touched the same files and both used ADR-083, so PR #1 could not merge.
- **Alternatives:** keep direction A for the light pages and the dark look on `/map` (two design languages at once); resolve conflict by conflict (keeps parts of a look the PO rejected).
- **Consequences:** `main` equals PR #1's tree. Features that came only with direction A are gone with it: the header Ask box, phone tab bar, Overview insight headline, Early Warning explainer page and tab icon. Any of them can come back inside the design system's layouts when that tab is done.

---

### ADR-085 · 2026-12-22 · Event Simulator in the EventSimulatorScreen layout
- **Decision (PO request):** `/simulator` moves to the dark dashboard look in the design system's EventSimulatorScreen layout. `DASH_THEMES` maps each dark route to its accent (`/map` → map teal, `/simulator` → event `#dd9bc4`); the shell adds `dash dash-<accent>`, and `.dash.dash-event` redefines `--brand` and `--ring` only. Layout: the map fills the stage and zooms to the footprint (0.6 s; a jump with reduced motion); the title and presets float top left, the waterfall bars bottom left, the key bottom right. Districts in the footprint take the accent, the rest are land (`#1f3d49`). Once the event has run, the ten largest district losses get circles sized by √loss, and arcs join the selected district to the others hit by the same event. A fixed side panel shows the event pill, the selected district (event loss, share of group loss), "Save for comparison" and "Back to chronic", then three views: Largest losses, Suggested actions and Event setup (peril, intensity, state and district pickers, footprint list, Run and Clear). It opens on the setup and switches to the losses when results arrive. The KPIs, waterfall table and entity, segment and district tables stay under the map as the table view, followed by the comparison. All display values are in `MAP.eventDark` and `EVENT_WATERFALL_DARK_TOTAL`; the circles and arcs come from `src/lib/event-stage.ts` (pure, tested). `LeafletMap` gains `opacityOf`, `focus`, `lines`, labelled circles and `zoomPosition`.
- **Why:** the PO's design system sets this layout for single events. The figures are the engine's own (`eventResults`, `suggestedActions`), so no formula changes.
- **Alternatives:** keep the setup form beside the map and the results below (the old page, not the design); run a preset on click (a preset would then skip the Run step, and E-03 and the unit tests would no longer cover it); draw the stage as a fixed SVG map, as the design study does (a second map engine next to Leaflet).
- **Consequences:** the arcs show only that districts share the event, never a flow of money or a causal path (said in the key and the map label). Suggested actions now show in the side panel, and their unit tests render that component. E-03 finds the waterfall bars on the page and the actions in the panel; its figures are unchanged. Early Warning is V1 and keeps its placeholder; it will use the same layout when it is built. On phones the stage, panel and tables stack.

---

### ADR-086 · 2026-12-22 · Entities in the LendingScreen layout
- **Decision (PO request):** `/entities` moves to the design system's LendingScreen layout: slate ground (`#1a313c`), panels on the dark ground and the lending accent (`#6fbdec`), set by `DASH_THEMES` (`/entities` → `lending`) and `.dash.dash-lending`. The entity switch (still ARIA tabs with arrow keys) sits beside the title as a segmented control. The six KPIs (EAD, EWCRS, average PD, average LGD, ECL, ΔECL) form one strip, with the climate value large and the base beneath. Three charts follow: exposure by risk band (donut, from `exposureByBand`), districts by average PD (base in grey, climate in the accent; 1 % bins, last bin open) and ΔECL by horizon. The ranked districts and the segments stay as tables under the charts. "ΔECL by horizon" comes from three chronic side runs (baseline, 2030, 2050 on the header's scenario) through `useSideRuns`, in a short-lived worker; the header's horizon takes the accent. Helpers are in `src/lib/lending-charts.ts`; settings in `LENDING_CHARTS`. General insurance keeps its scorecard on the new ground.
- **Why:** the PO's design system sets this layout for "how much" and "which" questions. All figures are the engine's own; no formula changes.
- **Alternatives:** a horizon switch on the page as in the design study (a second control for what the header already sets; the study's "2030 delayed / 2050 hothouse" mixes scenarios, so the chart uses one scenario for all three bars); drop the ECL card to fit five cells (it is a PRD M3 figure); a chart library (ADR-057 keeps plain SVG).
- **Consequences:** the page runs the engine three more times in the background when the book, assumptions or scenario change. In event mode the horizon chart stays chronic (said under its title) and the baseline bar is the one marked. Each chart has a table for screen readers. The design study's "relative size" bars in the district table are left out; the table keeps "why this score".

---

### ADR-087 · 2026-12-22 · Overview in the GroupOverviewScreen layout
- **Decision (PO request):** the Overview (`/`) moves to the design system's GroupOverviewScreen layout, titled "Group risk command view": dark ground, indigo tiles (`#1c2747`) and the overview accent (`#a9b6f7`), set by `DASH_THEMES` (`/` → `overview`) and `.dash.dash-overview`. Three columns:
  - **Left:** the four headline tiles (same labels and figures as before); Red, Amber and Green exposure tiles with the hotspot count; compact bands by entity; and "Climate loss by horizon".
  - **Middle:** India shaded by group exposure in the accent (opacity rises with √exposure; not hazard), with only group hotspots in Red. Hotspots are grouped by state; choosing a group, a pin or a register card zooms to numbered pins that match the register (0.6 s, or a jump with reduced motion), and "Show all India" zooms back out.
  - **Right:** the numbered hotspot register.
  The full "Exposure by entity and RAG band" chart and the hotspot table stay below as the readable alternative. "Climate loss by horizon" is ΔECL + AAL from three chronic side runs on the header's scenario. They start only once the page has its own figures, so the first paint is not slowed. Settings are in `MAP.overviewDark` and helpers in `src/lib/overview.ts`. Map circles with a number are keyboard-focusable markers.
- **Why:** the PO's design system sets this layout for the group status summary. All figures are the engine's own; no formula changes.
- **Alternatives:**
  - A horizon switch on the page, as in the design study: the header already sets it, as in ADR-086.
  - Dropping the full chart and table: rejected, because every map and chart keeps a table.
  - The design's SVG map: Leaflet is kept, for the same boundaries and tooltips as the other tabs.
- **Consequences:**
  - The h1 is now "Group risk command view" (smoke test updated).
  - Text on the Red tile is light, because dark text on `#d55e00` is under 4.5:1 at 12 px; Amber and Green keep dark text.
  - The AAL caveat moved from the loss tile to a line under the tiles.
  - Fixed along the way: hidden "how this is calculated" popovers and screen-reader-only chart tables no longer widen the page on phones (Entities overflowed by 29 px).
  - **Horizon runs wait:** on Overview and Entities they now start only once the page has its own figures, and `HORIZON_RUNS.deferMs` (1.5 s) later. A visit that moves on sooner starts none, so landing stays light. This came out of the first CI run, where E-01 took 3.3 s against its 3 s limit while other tests' Overview visits ran these runs at the same time.
  - E-01 now leaves its warm-up page before timing the fresh visit, so the two tabs don't compete for CPU. The 3 s limit is unchanged.

---

### ADR-088 · 2026-12-22 · Scenarios in the HazardMapScreen layout
- **Decision (PO request):** the Scenario Explorer moves to the design system's HazardMapScreen layout, whose notes name Hazard Map and Scenarios. It uses the map accent (`/scenarios` → `map` in `DASH_THEMES`).
  - **Left rail:** the title and the chosen comparison's group loss and score with their change from baseline, then the baseline line (the same for every scenario), then the scenario × year matrix as compact buttons.
  - **Map:** the change map fills the page height on the dark map. The comparison picker (year, scenario) floats top left and the change legend top right.
  - **Below:** the biggest movers and the caveats.
  - The picker and the matrix cells set the same comparison. The header still drives the other pages.
  - On the dark map, "little change" and "no exposure" take darker colours (`SCENARIO_EXPLORER.dark`); the other bins keep theirs.
- **Why:** the PO's design system puts the "where" views on this layout. All figures are the engine's own; no formula or run changes.
- **Alternatives:**
  - The rail on the right, as on the live Hazard Map: the design study puts it on the left.
  - Baseline as a matrix column: it doesn't fit the rail, and it is the same for every scenario, so it is one line above the matrix.
- **Consequences:**
  - The matrix table keeps its caption and buttons for screen readers.
  - The A-20 note is small in the rail and normal size under the movers.
  - The unit test for "baseline once" now reads the line beside the matrix.
  - Locally, E-01 misses 3 s whenever another test runs beside it, on the previous commit as well (3.29 s beside E-10). It is a machine-load effect, not this change.

---

### ADR-089 · 2026-12-22 · Backtest Lab in the GroupOverviewScreen layout
- **Decision (PO request):** the Backtest Lab moves to the design system's GroupOverviewScreen layout, which its notes name for "the Backtest Lab with hits and misses in the four band tiles". It uses the Overview accent (`/backtest` → `overview`). The printable slide (`/backtest/slide`) stays light, so it prints on white.
  - **Left column:** the settings (event, stress definition), then four outcome tiles for the chosen method (hits, misses, false alarms, all clear, each with its share of the districts counted), its headline and four key metrics (hit rate, precision, lift, median lead time).
  - **Centre:** the outcome map fills the column height on the dark map. The method switch (Chronic score / Early warning) floats top left and the legend with counts top right. One switch drives the tiles, map and register.
  - **Right:** the register of every district flagged or stressed, the map's table alternative. It is scrollable and keyboard-focusable.
  - **Below:** the two method cards with confusion tables and the slide link, the metrics table with definitions, the segment table, then the DPD upload.
  - On the dark map, "all clear" and "not evaluated" take darker colours (`BACKTEST_OUTCOME_DARK`); hits, misses and false alarms keep their Okabe–Ito colours. Tile text passes 4.5:1 on each tile.
- **Why:** the PO's design system puts status summaries on this layout. All numbers are the engine's own; no formula, metric or run change. The method-demo banner stays above the results.
- **Alternatives:**
  - Settings below the tiles: the tiles then pushed the form down when the run finished (CLS 0.13 > 0.1).
  - The DPD upload at the top, as before: it is used rarely and sat between the banner and the results.
- **Consequences:**
  - The wide metrics and segment tables scroll sideways on a phone instead of widening the page.
  - The register replaced the collapsed "Districts flagged or stressed" list under the map; tests read the same table.

---

### ADR-090 · 2026-12-22 · Business Case in the LendingScreen layout
- **Decision (PO request):** the Business Case moves to the design system's LendingScreen layout, which its notes name for Entities, Business Case and Assumptions ("how much" or "which"). It uses the lending accent (`/business-case` → `lending`).
  - **Header:** the title, with the case switch (Conservative / Base / Optimistic), "Reset all inputs" and "Export Excel" beside it. The illustrative note and the export note sit under it.
  - **Figures strip:** annual benefit, net annual benefit, payback and 3-year ROI.
  - **Charts:** two panels, annual benefit by lever and the 3-year cumulative net position.
  - **Ranked table:** the levers ranked by annual benefit, with formula, on/off, benefit, share and a relative-size bar ("keep the table under the charts").
  - **Inputs:** the lever panels (on/off, inputs, source tags, the hit-rate switch) in two columns, then the costs.
  - The charts use the tab's one accent instead of five lever colours: an enabled lever is in the accent, one that is off is grey. In the cumulative chart, the build year's cost is grey below zero and later years are in the accent. `BUSINESS_CASE_COLOURS` is removed.
- **Why:** the PO's design system: one accent per tab, the table under the charts. All figures are the engine's and the business-case function's own; no formula, default or export change.
- **Alternatives:** keeping the five Okabe–Ito lever colours. They added nothing that the labels and values beside the bars did not already say, and the design allows one accent per tab.
- **Consequences:**
  - The chart's "Table view" disclosures are replaced by the ranked table (benefit) and a screen-reader table (cumulative).
  - With this, every main tab is in the design system: Hazard Map, Event Simulator, Entities, Overview, Scenarios, Backtest Lab and Business Case. Data, Assumptions, Regulatory, Ask and Export keep the light palette.

---

### ADR-091 · 2026-12-22 · Assumptions in the LendingScreen layout
- **Decision (PO request):** the Assumptions page moves to the design system's LendingScreen layout, which its notes name for Entities, Business Case and Assumptions. It uses the lending accent (`/assumptions` → `lending`).
  - **Header:** the title, with the default/custom status line and "Reset to defaults" beside it.
  - **Figures strip:** editable values (28), values changed from METHODOLOGY.md, group ΔECL with the current values and context, and the PD uplift cap U_MAX.
  - **Input panels**, in a two-column grid: β; γ and caps; damage ratios and frequency.
  - **Sensitivity panel:** gains a range chart above its table. The accent bar spans ΔECL from β × 0.5 to β × 1.5 for the group and each lending entity, a light tick marks the current β, and the values are printed beside each bar.
  - **Full width below:** the read-only thresholds and the register.
  - The wide tables scroll sideways on a phone.
- **Why:** the PO's design system: figures, a chart and the table under it, one accent. No coefficient, limit, formula or engine change; edits still live in memory only.
- **Alternatives:** a chart of β by segment. It would only restate the editable grid, whereas the sensitivity range is the one result on this page.
- **Consequences:** Data, Regulatory, Ask Sanket and Export still use the light palette.

---

### ADR-092 · 2026-12-22 · Data, Regulatory, Ask Sanket and Export on the dark ground
- **Decision (PO request):** the last four light pages follow the design system's rule "Keep Data, Regulatory, Ask Sanket and Export simple: panels on `dash-ground`, no map". Each maps to the base dark theme with its teal accent (`map` in `DASH_THEMES`).
  - **Panels:** each block sits in a card panel (`rounded-lg border bg-card p-5`): data in use, templates, upload; the regulatory matrix and each regulator; the Ask key note and form; the two exports.
  - **Primary buttons** use the accent (`bg-brand`).
  - **Neutral notes:** the Ask "add a key" note, which was amber, and the regulatory "To verify" tag are neutral (dashed outline). The design keeps RAG colours for bands only.
  - **Printing:** the printable board summary (`/export/board`) stays light, like the Backtest slide (`LIGHT_PATHS`).
  - **Early Warning** (`/alerts`, a V1 placeholder) is unchanged.
- **Why:** the PO's design system; no new layout, no content or behaviour change.
- **Fixed on the way:** on a phone, the regulatory matrix's screen-reader labels (absolutely positioned) escaped its scroll box and widened the page to 857 px. The scroll box is now `relative`.
- **Consequences:** every page in the module rail except Early Warning (V1) is now in the dark look. Print still uses the light palette everywhere.

---

### ADR-093 · 2026-12-22 · The header's methodology version links to METHODOLOGY.md
- **Decision (PO request):** the "Methodology v0.12" label in the header is now a link to `docs/METHODOLOGY.md` on GitHub (`METHODOLOGY_DOC_URL`, the same target the ⓘ references use). It opens in a new tab with `rel="noreferrer noopener"`.
  - Its tooltip says what the reader will find there: every formula, coefficient and threshold behind the figures.
  - It is dotted-underlined, solid on hover, with a focus ring.
- **Why:** the PO asked whether the label matters. It does: golden rule 7 requires the methodology version on every page and export. As a link, it also gives the reader the rulebook behind each number.
- **Alternatives:**
  - Removing the label: it would break rule 7 and the tests that check it.
  - Shortening it to "v0.12": "Methodology" says what the version is of.
- **Consequences:**
  - It is a plain link the user clicks; nothing is fetched and no data is sent.
  - The label text is unchanged, so every page and export check still matches.
  - The repository is public, so the link opens for anyone.

---

### ADR-094 · 2026-12-22 · Trial setup: a pilot label, the methodology in the app and a version freeze
- **Decision (PO request, before real-data trials):**
  - **Pilot label:** the header shows "Methodology v0.12" with a "Pilot" chip. Its tooltip says the coefficients are illustrative assumptions, not validated parameters. The stage lives in `METHODOLOGY_STAGE` (`src/config/version.ts`); change it when the methodology leaves the pilot.
  - **The methodology in the app:** a read-only page at `/methodology`, built from `docs/METHODOLOGY.md` when the site is built, so it always matches the deployed version.
    - The header link and the ⓘ references now go there, in the same tab, instead of to GitHub (this replaces ADR-093's link target). The page keeps GitHub's heading anchors, so each ⓘ lands on its section.
    - It has a contents list of the 15 sections and the version history at the top.
    - Trial users no longer need the repository, so they don't see the decision log, progress notes or roadmap, and the links keep working if the repository goes private.
  - **Version freeze:** the page opens with a "For trial participants" panel (text in `METHODOLOGY_TRIAL_TEXT`). It says three things:
    - this is a pilot methodology, not advice;
    - during a trial the version stays fixed; any change gets a new version, a dated note in the version history and notice to participants before it goes live;
    - quote the version when sharing a figure or giving feedback.
- **How it renders:** a small parser (`src/lib/methodology-doc.ts`) reuses Ask Sanket's inline Markdown (ADR-082). It handles headings, paragraphs, block quotes, lists, tables and code blocks. It allows no links (links to other repository files show as plain text) and no raw HTML. React renders everything as escaped text. No new dependency.
- **Why:** a risk or audit team in a trial needs every figure tied to a model version, a rulebook it can read, and assurance that the model will not change mid-trial without notice.
- **Alternatives:**
  - Shortening the label to "v0.12": rejected.
  - Linking to GitHub (ADR-093): this exposes internal documents and breaks if the repository goes private.
  - A Markdown library: it would be a new dependency, and the document uses a small subset.
- **Consequences:**
  - A methodology change shows on the page after the next deploy, with no separate copy to update.
  - `/methodology` is not in the side menu. It is reached from the header and the ⓘ references.
  - The theme map gives it the dark ground with the base accent (ADR-092).
  - The PO's trial process: before inviting participants, agree the trial window and do not bump `METHODOLOGY_VERSION` during it without notice (METHODOLOGY.md §14).

---

### ADR-095 · 2026-12-23 · A circular ripple where a district is clicked, instead of a focus box
- **Decision (PO request):** clicking a district on any map no longer draws a rectangle. Instead a circular ripple spreads from the click point: two teal rings in the tab's accent, the second following the first.
  - Where: every map built on the shared `LeafletMap` (Hazard Map, Scenarios, Event Simulator, Backtest outcome map, Overview).
  - Timing and size live in `MAP.ripple` (900 ms, 220 ms apart, 140 px).
- **Why the rectangle appeared:** the click gave the district's SVG shape focus, and the global focus style (`outline-ring/50`, 5 px) drew a ring around its bounding box.
  - District shapes are not in the tab order; the table under each map is the keyboard route.
  - So that ring marked nothing a keyboard user could reach. It is removed for map shapes only (`.leaflet-container path.leaflet-interactive:focus`).
  - Every other focus ring is unchanged, including the Overview pins and the zoom buttons.
- **Accessibility:**
  - The ripple is decoration: `aria-hidden`, takes no clicks, and is removed after the animation.
  - With "reduce motion" set in the operating system it is not drawn at all (script and CSS).
  - The selected district keeps its thick outline, so the selection never depends on the animation.
- **Look:** a 3 px accent ring with a thin dark edge, so it reads on light, amber and dark fills.
- **Consequences:**
  - No new dependency; one small DOM element per click.
  - Tests check the ripple appears, is hidden from screen readers, is removed on time, and is skipped with reduced motion.

---

### ADR-096 · 2026-12-25 · Overview: the map takes the width, the hotspot register goes under it
- **Decision (PO request):** the Overview's three columns (figures, map, register) become two.
  - Left: the figures, unchanged.
  - Right: the map, now the whole remaining width (about 380 px → 912 px at a 1600 px window, 678 px at 1366 px), with the hotspot register under it as a grid of cards: 1 column on a phone, 2 from 640 px, 3 from 1536 px.
  - The register no longer scrolls inside a fixed-height column, so all hotspots show at once.
- **Why:** the map was squeezed between two fixed columns, and India was too small to read or to navigate by district. The map is the page's main exhibit and the register is its key, so the key sits directly under the picture.
- **Picking from the register:** when the map has scrolled more than half a window away, picking a card scrolls the map back to the top, so the zoom to that hotspot is seen. It scrolls smoothly, or jumps with reduced motion.
- **Layout stability:**
  - The map loads after the figures (ADR-049), and with the register under it, its empty slot would have made the cards jump when it arrived (CLS 0.22 in the e2e test).
  - The page now holds the map's exact height and caption while it loads (`hotspot-map-frame.tsx`, no Leaflet), and CLS is back under 0.1.
- **Consequences:**
  - This refines ADR-087's layout: the design system's look stays, and the register moves.
  - The table below ("Hotspots by entity") is unchanged.
  - Tests check that the register card scrolls back to the map only when needed.

---

### ADR-097 · 2026-12-25 · Early Warning tab: a V1 preview instead of a blank page
- **Decision (PO request):** `/alerts` was a bare "Alerts" heading. It now previews V1 from `docs/V1-PLAN.md` (saved in the repo with this change), on the dark ground with the other simple pages (ADR-092):
  1. Heading with a "Coming in V1" chip, and a plain note that nothing is live: no forecasts are fetched and no alerts are issued.
  2. Why early warning comes next: the Backtest Lab's 2024 heatwave finding (chronic lift 0.9×, early-warning method 2.8×, 2.3 weeks ahead), with the method-demo caveat and a link to the Lab.
  3. How it will work: forecast → detect → alert → act, and the privacy promise (coordinates only).
  4. What an alert will look like: the table's columns with grey bars and band chips, and no names or rupee values, so nothing reads as a real alert.
  5. V1a (A1–A11 with P0/P1/P2) and V1b (B1–B7). Ask Sanket is marked "Live now".
  6. Links to what works today: Event Simulator, Backtest Lab, Hazard Map, Scenarios.
- **Why:** a blank tab looks broken in a demo. The V1-PLAN carry-over already says "never a blank page". The preview also explains the product's direction to trial users.
- **Text lives in `src/config/early-warning-preview.ts`.** No coefficients and no engine change. The lift values are the Backtest Lab's own (PROGRESS.md: chronic 0.94, acute 2.82), so the plan's "1.0×" reads 0.9× here and in V1-PLAN.md.
- **Wording:** V1-PLAN.md says "tested" where the draft said "validated" (RULES.md), and "model review" for Risk's role.
- **Consequences:** when A1 ships, the page body is replaced by the live alerts, and the preview config is deleted.

---

### ADR-098 · 2026-12-26 · Ask Sanket without a key: a visitor preview, admin steps folded away
- **Decision (PO request):** when no AI key is set on the server, `/ask` used to show a developer instruction ("Set GROQ_API_KEY in .env.local…") and three example answers. It now shows a preview in the same style as the Early Warning preview (ADR-097):
  1. A "Not switched on here" chip on the heading, and a plain status: questions are off, and every other page works.
  2. How it works: you ask → Sanket sends totals → you get an answer with the provider, model and figures sent.
  3. What leaves the browser, in two columns. Sent: district and segment totals, hazard scores, group figures and hotspots, horizon, scenario and methodology version. Never sent: loan or policy rows, uploaded files, API keys. This list was checked against `slimAskContext` and the engine `meta`.
  4. The three illustrative examples, still labelled "Example", each with a link to the page that has the live figures (Overview, Hazard Map, Event Simulator).
  5. The admin steps inside a closed "For the person running this site" panel.
- **Where it shows:** the live site has a key, so visitors there see the question form, unchanged. The preview shows on local copies, forks and trial deployments without a key, or if the key is removed.
- **Text lives in `src/config/ask-preview.ts`.** The status title keeps "Add an API key to enable Ask Sanket", so E-09 is unchanged. No change to the API route, the adapter or the payload.

---

### ADR-099 · 2026-12-26 · Data v0.1.1: IMD 2025, ERA5 provisional gap days, IBTrACS 2025–2026 catalogue
- **Decision (PO request, V1a data refresh):**
  1. **IMD:** cache every complete year imdlib can download after 2024. 2025 is published (rain and Tmax) and cached. 2026 is not: IMD returned an empty file, and imdlib saves only full-size years, so there is never a partial IMD year to mark provisional. `01_fetch_imd.py` now accepts up to 2026 and logs an unpublished year as "not published" instead of crashing or counting it as a failure.
  2. **ERA5 for the gap:** `06_fetch_era5_recent.py` fetches daily Tmax and rain from the Open-Meteo historical API (model `era5`) at the 773 district centroids, from 2026-01-01 to 6 days before the run. Every row is labelled `reanalysis, provisional`.
     - It keeps a 9,000-unit daily budget (free cap 10,000) and paces itself under the hour and minute caps.
     - It caches per district and resumes. About 19,500 units in all, so three daily runs.
     - This is a named exception to DATA.md's rule against bulk historical series on the Open-Meteo free tier: one bounded gap window, centroids only. No other historical series.
  3. **IBTrACS:** re-downloaded. The file is byte-identical to 16 Dec (only NOAA's timestamp moved), and the cyclone index recomputes with 0 differences.
     - `07_storm_catalogue.py` lists the storms from 2025 in `pipeline/reference/ibtracs_storms_2025_2026.json`: 17 best-track storms (2025) and 5 provisional ones (2026, IBTrACS `PROVISIONAL`, JTWC wind only, not converted to IMD 3-minute wind).
     - For each storm it records the district centroids within the 100 km radius.
  4. **Baselines unchanged:** chronic heat and rain stay IMD 1991–2020; cyclone stays 1980–2024 main tracks with IMD wind. METHODOLOGY.md is untouched.
  5. **No new presets:** 2025–2026 events become replay or backtest presets only after the acute method is in METHODOLOGY.md.
  6. **Recorded:** DATA.md §2.1 (releases, sources, dates, provisional rules), `pipeline/qa/data_refresh_v0.1.1.md`, the storm catalogue report and the manifest. `DATA_FILES.version` is now v0.1.1, and the manifest's new `data_version` field follows it; a contract test keeps the two equal.
- **Why a patch version:** no published file changed (all 17 output hashes identical), so file names keep v0.1 and scores are unchanged. The LGD carry-over in V1-PLAN moves to v0.1.2.
- **Manifest honesty:**
  - The ERA5 source entry appears only once the fetch ledger exists, dated by its first fetch day. A manifest lists sources actually used.
  - The toolchain and build record were kept from the v0.1 build, because this release rebuilt no output.
- **Open:**
  - The Open-Meteo host has to be allowed in the build environment before the ERA5 fetch can run.
  - ERA5 centroids are not IMD area means and differ in level. The acute method must use an ERA5 normal or a bias correction, not the IMD normal directly.
  - IMD also offers provisional real-time gridded data on the same host as the archive, which could replace ERA5 for 2026. That is a PO choice.

---

### ADR-100 · 2026-12-27 · Scripted demo video

- **Context.** The PO asked for an end-to-end demo video of 50–90 s for sharing. A screen recording by hand drifts each time and is slow to redo after UI changes.
- **Decision.** `scripts/demo-video.mjs` (`pnpm demo:video [url]`) drives the site with Playwright (already a dependency; no new one) at 1440 × 900 and records it. It adds a caption pill and a cursor dot in the page, and title and end cards as an overlay, so the app never reloads on camera. It warms the scenario runs off camera, then trims that warm-up with ffmpeg and encodes H.264. The words and hold times sit in one `SCENES` table. Output goes to `.screens/sanket-demo.mp4` (git-ignored); the video is not committed.
- **Guardrails.** Default target is the public site on the demo data, so every shot shows DEMO · synthetic data; the Backtest Lab shot keeps the method-demo banner; the end card carries the disclaimer. The tour returns to the chronic view after the event, so later pages show chronic figures.
- **Consequences.** About 86 s with the current timings. It waits for scenario and event runs to finish, so a slow network lengthens it a little. ffmpeg is needed on PATH; without it the raw .webm is kept. `PLAYWRIGHT_MODULE` or `CHROMIUM_PATH` let it use a machine-wide Playwright where the project's browsers are not installed.

<!-- Template
### ADR-0XX · <date> · <title>
- **Decision:**
- **Why:**
- **Alternatives:**
- **Consequences:**
-->
