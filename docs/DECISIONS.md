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

<!-- Template
### ADR-0XX · <date> · <title>
- **Decision:**
- **Why:**
- **Alternatives:**
- **Consequences:**
-->
