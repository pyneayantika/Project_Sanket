# Sanket: Data Specification

> Sources, schemas, pipeline, synthetic data and data modes.
> Rule: the public deployment contains **public climate data and synthetic portfolios only**.

---

## 1. Climate and geography sources

### 1.1 MVP data plan: who fetches what

"Agent" = Claude Code writing and running a script on your machine, with your approval. "You" = a step only you can do (account registration, accepting terms).

| Dataset | Use (MVP) | How it's fetched | Login? | Who | Licence / note |
|---|---|---|---|---|---|
| **IMD gridded rainfall (0.25°, daily)** | Baseline `rain` (1991–2020) + 2023–24 event windows; 2025 cached for V1 events and backtests (data v0.1.1) | `imdlib` or `imddata` Python packages download yearly files from IMD Pune | No (check IMD terms) | Agent | Cite IMD Pune; MIT-licensed tools |
| **IMD gridded Tmax (1°, daily)** | Baseline `heat` + 2024 heatwave window; 2025 cached (v0.1.1) | Same packages | No | Agent | Cite IMD |
| **ERA5 via Open-Meteo historical API** | Provisional daily Tmax and rain at district centroids for the days after the last complete IMD year (**V1a**, §2.1) | HTTP API, 20 centroids a request, paced under the free quota | No key | Agent | Free tier non-commercial, CC BY 4.0 ("Weather data by Open-Meteo.com"); cite Copernicus C3S ERA5 |
| **World Bank CCKP ERA5 0.25° climatology** | Cross-check for baseline (`hd40` hot days, 1991–2020) | Single NetCDF climatology files (AWS open data or CCKP download) | No | Agent | World Bank open data; cite CCKP + Copernicus ERA5 |
| **World Bank CCKP CMIP6 0.25° (downscaled, bias-corrected)** | **Future `heat`, `rain`** (MVP) | Precomputed climatologies: `hd40` (days Tmax > 40 °C), `r50mm`, `rx1day`; reference 1995–2014; periods 2020–2039 and 2040–2059; SSP1-2.6 / SSP2-4.5 / SSP3-7.0; multi-model median (p10 / p90 for range) | No | Agent | World Bank open data; cite "World Bank, Climate Change Knowledge Portal" with access date |
| **IBTrACS North Indian Ocean (CSV)** | `cyclone` metric (1980–2024); 2025–2026 storm catalogue for V1 presets (§2.1) | Direct CSV download from NOAA NCEI | No | Agent | Public domain; cite NOAA IBTrACS |
| **District boundaries** | Map, point sampling, zonal stats | **Primary:** `LGD_Districts` from the CC0 community release `ramSeraph/indian_admin_boundaries` (tag `districts`), sourced from LGD / Bharatmaps with LGD codes. **Cross-check / official alternative:** Survey of India OVSF/1M/7 (free; download manually from the SOI Online Maps Portal, or the `SOI_Districts` file in the same release). **Fallback only:** DataMeet (Census 2011, ~640 districts) | No | Agent downloads; **you** confirm boundary vintage and depiction | CC0 (attribute LGD / Bharatmaps / SOI and the maintainer); outer boundary must match the official depiction of India |
| **LGD district codes** | Stable district IDs | Download CSV from Local Government Directory | Usually no | You (manual download), agent joins | Public |
| NASA NEX-GDDP-CMIP6 | Daily data, custom indices (e.g., exact 115.6 mm threshold) | AWS open data (no login), very large files | No | Agent, **V2** if ever needed | Cite NASA NEX |
| ERA5 via Copernicus CDS | Deeper reanalysis work | `cdsapi` with personal API key | **Yes** (free account) | You register, agent uses key | Cite Copernicus |
| NGFS Scenario Explorer | Scenario narratives | Web portal | **Yes** (free) | You (reading only) | Cite NGFS |
| PMFBY district data | Crop exposure map (**V1**) | PMFBY dashboard / India Data Portal export | No | Agent or you | Open Data Commons Attribution |
| Open-Meteo Forecast API | 7-day early warning (**V1**) | HTTP API | No key | App at runtime | CC BY 4.0 |

**Rules for the agent when fetching:**
- Use official APIs, packages or direct download links only; no scraping of pages that don't offer downloads.
- Prefer precomputed climatology files over daily series. Throttle any API calls; cache every download under `pipeline/cache/`; never re-download what is cached.
- Do **not** use the Open-Meteo free tier for bulk historical or climate series (quota counts long series as many calls). Open-Meteo is for the V1 7-day forecast, with **one exception** (PO decision, ADR-099): the ERA5 gap days after the last complete IMD year at district centroids, by `pipeline/06_fetch_era5_recent.py`, inside a 9,000-unit daily budget. No other historical series.
- Never commit raw downloads (`pipeline/cache/` and `pipeline/raw/` are in `.gitignore`); commit only processed outputs in `public/data/`.
- Record source URL, download date, package version and script commit in `manifest.json` (`pipeline/90_manifest.py`, run last; it adds per-file SHA-256, the toolchain and licence statuses, ADR-030).
- Stop and ask before any step that needs a login, a paid tier, or more than ~5 GB of disk.

### 1.2 District list and boundary reconciliation

- **The LGD district list is the master list** (current districts, LGD codes). Freeze it with an as-of date in `manifest.json`.
- Join polygons to the master list on LGD code (fallback: normalised state + district name, reviewed by you).
- **District with no polygon** (created after the boundary vintage): the map shows its **parent district** (the district it was carved from, per LGD history); copy the parent's hazard values (the mean of both parents when the crosswalk names two), and set `confidence = "low"`, `inherited_from = [<parent LGD code>, …]` and `centroid = null`. List these in the QA report.
- **Abolished district that still has a polygon**: dissolve its polygon into its primary parent (`pipeline/reference/district_crosswalk.csv`) and recompute the parent's values on the dissolved shape. List these in the QA report.
- **Polygon with no LGD match** and no crosswalk row: if it is a real district absent from the master (Mahe, Yanam), value it from its own polygon, flag it `on_lgd_master = false`, keep it on the map, and leave it out of the master count and the score distribution. A polygon with code 0 (outside the area administered by India) is kept as map outline only (`in_analysis = false`). List both in the QA report.
- **Crosswalk**: `pipeline/reference/district_crosswalk.csv` (district, state, change_type, parent_primary, parent_secondary, effective, confidence, note), reviewed by the product owner. The build stops on any name that does not resolve to an LGD code. Provisional until replaced by the official LGD modifications report (ADR-025).
- **Peril with no reliable data for a district** (no grid cell of the source within one grid step, and no like-for-like fallback): exclude that peril for that district and report it; never set it to 0. Each exclusion needs a reason and product-owner approval in `pipeline/reference/excluded_perils.csv`; the build stops on any unapproved null. The district gets `partial_hazard = true` and confidence `low` (ADR-023).
- Checks: Ladakh is a separate UT; outer boundary matches the Survey of India depiction; district count within ±2% of the LGD master list.

### 1.3 District sampling (MVP)

For API sources, sample each district at its centroid **plus up to 4 interior points** (a small grid clipped to the polygon) and average them. Districts with only the centroid get `confidence = "medium"`. Gridded IMD data uses area-weighted cell means (`confidence = "high"` with ≥ 3 cells).

### 1.4 Scenarios in the MVP

CCKP provides real SSP scenarios, so no scaling is needed:
- `orderly` = SSP1-2.6 · `delayed` = SSP2-4.5 · `hothouse` = SSP3-7.0
- `2030` = 2020–2039 climatology · `2050` = 2040–2059 climatology
- Change is measured against the CCKP model reference period 1995–2014 and applied to the IMD 1991–2020 baseline (delta method, METHODOLOGY §3.3)

---

## 2. Pipeline (offline, run once; Python scripts the agent can run)

```
pipeline/
├── 00_fetch_boundaries.py    # download district boundaries; attach LGD codes; simplify → TopoJSON
├── 01_fetch_imd.py           # imdlib: rain and tmax 1991–2025 → cache (complete years only)
├── 02_fetch_cckp_era5.py     # CCKP ERA5 hd40 climatology 1991–2020 (cross-check)
├── 03_fetch_cckp_cmip6.py    # CCKP CMIP6 hd40, r50mm, rx1day climatologies: 1995–2014 ref + 2020–39, 2040–59 × 3 SSPs (median, p10, p90)
├── 04_fetch_ibtracs.py       # IBTrACS NI basin CSV
├── 06_fetch_era5_recent.py   # ERA5 (Open-Meteo) daily Tmax + rain at centroids after the last IMD year; provisional, resumable
├── 07_storm_catalogue.py     # IBTrACS storms from 2025 → pipeline/reference/ibtracs_storms_2025_2026.json
├── 10_hazard_baseline.py     # raw baseline metrics per district (METHODOLOGY §3.1)
├── 11_hazard_future.py       # delta method → 2030 / 2050 × 3 scenarios (§3.3, §4)
├── 12_scores.py              # percentile / ECDF scores, confidence, exceeds_baseline
├── 13_event_windows.py       # dated daily hazard for 2024 heat and Dec 2023 Chennai floods
├── 20_synthetic_portfolio.py # seeded loans, policies, aggregated file
├── 21_synthetic_dpd.py       # seeded DPD history (METHODOLOGY §12.5)
├── 25_templates.py           # BYOD templates, district codes, data dictionary
├── 30_qa.py                  # blocking QA checks on committed files + review plots → pipeline/qa/ (ADR-034)
├── 90_manifest.py            # manifest.json (run after any data change; then 30_qa.py)
├── requirements.txt
├── cache/                    # raw downloads (git-ignored)
└── qa/                       # QA reports; qa_summary.md and review/ plots from 30_qa.py (committed)
```

Runs locally (Python 3.11 venv). If a step is too heavy for the laptop (mainly NEX-GDDP in V1), run the same script in Google Colab.

Outputs (committed to repo, small):

```
public/data/
├── districts.topo.json          # simplified boundaries (TopoJSON, < 3 MB)
├── hazard_scores.v0.1.json      # scores for all districts × perils × horizons × scenarios
├── hazard_raw.v0.1.json         # raw metrics (for tooltips)
├── synthetic/
│   ├── loans.v0.1.csv
│   ├── policies.v0.1.csv
│   └── aggregated.v0.1.csv
├── templates/                   # BYOD templates (4 CSVs with EXAMPLE rows), district_codes.csv, data_dictionary.md (pipeline/25_templates.py)
└── manifest.json                # versions, sources, dates, commit hashes
```

Heavy raw files (NetCDF) are **never** committed; they stay in Colab / Drive.

### 2.1 Data releases and provisional data

The data version is `DATA_FILES.version` in `src/config/data-files.ts`, stamped on every engine run and written to `manifest.json` as `data_version` (a contract test keeps them equal). File names carry the version of their last content change, so an additive release can leave them as they are.

| Release | Date | What changed | Published files |
|---|---|---|---|
| v0.1 | 2026-12-18 | MVP data: IMD 1991–2024, CCKP, IBTrACS 1980–2024, GHSL, LGD | all `*.v0.1.*` |
| **v0.1.1** | 2026-12-26 | IMD 2025 cached; ERA5 provisional days for 2026 (fetcher ready, pending host approval); IBTrACS re-checked and 2025–2026 storm catalogue | none changed (17 output hashes identical); scores unchanged |

**Sources and dates in v0.1.1** (full record in `manifest.json`; checks in `pipeline/qa/data_refresh_v0.1.1.md`):

| Source | Period | Checked / downloaded | Status flag |
|---|---|---|---|
| IMD gridded rain (0.25°) and Tmax (1°) | 1991–2025 cached | 2025 downloaded 2026-12-26 | Complete years only. 2026 **not published** (IMD returned an empty file); nothing partial is cached, so no IMD year is provisional |
| ERA5 via Open-Meteo, district centroids | 2026-01-01 to about 6 days before the fetch | Pending (host not yet allowed in the build environment) | Every value `reanalysis, provisional` |
| IBTrACS v04r01 NI | Tracks to 2026-12-11 | Re-downloaded 2026-12-26: byte-identical to 2026-12-16 | 2025 storms `best track`; 2026 storms `provisional` (IBTrACS `PROVISIONAL`, JTWC wind only) |

**Rules for provisional data:**
- The chronic baseline stays IMD 1991–2020 and the cyclone index 1980–2024 main tracks with IMD wind (METHODOLOGY.md §2, §3.1). Provisional data never enters a score.
- ERA5 centroid values are one ~25 km cell, not a district area mean, and differ in level from IMD. An anomaly from them needs an ERA5 normal or a bias correction; the acute method in METHODOLOGY.md decides which.
- Replace ERA5 days with IMD as soon as IMD publishes the year, and provisional IBTrACS tracks when NOAA reanalyses them; bump the data version.
- JTWC 1-minute winds are not converted to IMD 3-minute winds; the catalogue keeps them apart.
- 2025–2026 events become replay or backtest presets only after the acute method is in METHODOLOGY.md (V1-PLAN A2, A3).

---

## 3. Schemas

### 3.1 District hazard record

```ts
type Peril = "heat" | "rain" | "cyclone";
type Horizon = "baseline" | "2030" | "2050";
type Scenario = "orderly" | "delayed" | "hothouse"; // ignored for baseline

interface DistrictHazard {
  district_code: string;          // LGD code
  district_name: string;
  state_name: string;
  centroid: [number, number] | null; // [lon, lat]; null for a district inherited from its parent
  scores: Record<Horizon, Partial<Record<Scenario | "observed", Record<Peril, number | null>>>>; // 0–100; null only for an excluded peril
  raw: Record<Peril, { baseline: number | null; unit: string }>;
  confidence: "high" | "medium" | "low";
  exceeds_baseline?: Partial<Record<Peril, boolean>>;
  inherited_from: string[] | null; // parent LGD code(s) when the district has no polygon (DATA §1.2)
  on_lgd_master: boolean;          // false for polygons valued but not on the LGD master (Mahe, Yanam)
  partial_hazard: boolean;         // a peril is excluded with an approved reason (ADR-023)
  excluded_perils: Partial<Record<Peril, string>>;
}
```

Zod schemas for this record, the other `public/data/` files and the upload rows of §3.2–3.5 are in `src/data/schemas.ts` (ADR-035); types are inferred from them. Perils, horizons and scenarios are listed in `src/config/dimensions.ts`.

### 3.2 Loan (loan-level template)

| Column | Type | Required | Rule |
|---|---|---|---|
| `loan_id` | string | yes | Unique; no personal identifiers |
| `entity` | string | yes | e.g., `NBFC`, `HFC` |
| `segment` | enum | yes | `NBFC_MSME`, `NBFC_2W`, `NBFC_CONSUMER`, `HFC_HOME` |
| `district_code` | string | yes* | LGD code (*or `district_name` + `state_name`, matched by fuzzy lookup with confirmation) |
| `ead_inr` | number | yes | ≥ 0, rupees |
| `pd_base` | number | yes | 0 ≤ x ≤ 1; percent column detected and converted with warning (see percent rule below) |
| `lgd_base` | number | yes | 0 ≤ x ≤ 1; percent rule below |
| `secured` | boolean | no | default by segment; `true` in a segment without γ (MSME, consumer) → no haircut, warning "no collateral haircut defined for this segment" |
| `collateral_insured` | boolean | no | default false |

### 3.3 Policy (policy-level template)

| Column | Type | Required | Rule |
|---|---|---|---|
| `policy_id` | string | yes | Unique; no personal identifiers |
| `entity` | string | yes | e.g., `GI` |
| `segment` | enum | yes | `GI_MOTOR`, `GI_PROPERTY` |
| `district_code` | string | yes* | as above |
| `sum_insured_inr` | number | yes | ≥ 0 |

### 3.4 Aggregated template (preferred for real data)

| Column | Rule |
|---|---|
| `entity`, `segment`, `district_code` | as above |
| `exposure_inr` | EAD for lending, SI for insurance |
| `count` | number of loans / policies (optional) |
| `pd_base`, `lgd_base` | exposure-weighted averages (lending only); percent rule below |

### 3.5 DPD history template (for Backtest Lab)

| Column | Type | Rule |
|---|---|---|
| `entity` | string | e.g., `NBFC`, `HFC` |
| `segment` | enum | lending segments only |
| `district_code` | string | LGD code |
| `month` | `YYYY-MM` | < 13 months (or no month with the same month a year earlier) → rejected, no year-on-year comparison possible; 13–23 → runs with a warning; ≥ 24 consecutive recommended. Only months with a same-month-last-year value are evaluated, and their number is reported |
| `exposure_inr` | number | Outstanding at month end |
| `dpd30_rate` | number | 0 ≤ x ≤ 1, share of exposure 30+ days past due; percent rule below |

Aggregated only. No loan-level rows, no personal data. This is the dataset to request from a risk team for the real backtest.

**Upload (ROADMAP 4.5.5b, ADR-067).** Uploaded on the Backtest Lab page, read and checked in the upload worker (`src/data/upload/validate-dpd.ts`), held in memory only. Codes only, so there is no district-name step. Order of checks: blocked or unmapped columns stop the upload; the percent rule on `dpd30_rate`; the row schema; a later row for the same entity × segment × district × month is rejected as a duplicate; a `district_code` not in the climate data is left out with a warning; then the length rule (V-12 to V-14) on the accepted months. A warning is also shown for each Lab event whose watch window (months 1–6 after the season start) has no evaluated month. While held, the Lab and its slide show YOUR DATA for the backtest; the header label stays the portfolio's. "Clear my data" on the Data page clears it too.

**Template source (ADR-033).** The columns, types, allowed values and rules of §3.2–3.5 are defined once in `src/data/templates.ts`, which the upload schemas (ROADMAP 2.1) and `pipeline/25_templates.py` both use. The script writes `public/data/templates/`: the four templates (header plus a few `EXAMPLE-` rows from the synthetic book), `district_codes.csv` (the 790 LGD master districts plus Mahe and Yanam, flagged `on_lgd_master = false`) and `data_dictionary.md`. `secured` blank → `SEGMENTS[segment].securedByDefault` (`src/config/segments.ts`): home and two-wheeler loans true (the segments with an LGD haircut, METHODOLOGY §6.2), MSME and consumer false. Blocked column names: `FORBIDDEN_COLUMN_TERMS`, applied word by word by `isForbiddenColumn` (`src/data/privacy.ts`), with `district_name` and `state_name` allowed. **Percent rule (ADR-033, revised 2026-12-16).** Checked per column for `pd_base`, `lgd_base` and `dpd30_rate`, blanks ignored: if every value is in [0, 100] and at least one is above 1, the whole column is read as percentages, divided by 100, and a warning is shown; otherwise any value outside [0, 1] rejects its row (TESTING V-02, V-10, V-11). A column that mixes decimals and percentages (e.g. 0.45 and 65) is read entirely as percentages, so 0.45 becomes 0.0045; the warning names the column so the user can check. Secured loans in a segment without γ get no haircut and a warning. DPD history length: V-12 to V-14. Rules: `src/data/upload-rules.ts`, thresholds in `UPLOAD_RULES` (`src/config/thresholds.ts`).

### 3.6 Dated hazard observations (for point-in-time backtests)

`public/data/hazard_daily_events.v0.1.json`: daily district Tmax and rainfall for event windows only (Mar–Jul 2024 heat; Nov–Dec 2023 Chennai floods), each record with `date`. Monthly hot-day counts and climatology means for 2023–2024 are stored for the synthetic DPD generator.

```ts
interface HazardDailyEvents {
  methodology_version: string;
  district_codes: string[];                      // column order for every `values` array (all 792 records)
  inherited_from: Record<string, string[]>;      // new districts: mean of parents (ADR-025)
  windows: {
    id: "heat_2024" | "chennai_floods_2023";
    peril: "heat" | "rain";
    variable: "tmax" | "rain";                   // one variable per window: the acute rule's peril
    unit: "degC" | "mm/day";
    start: string; end: string;                  // ISO dates
    chronic_flag_date: string;                   // BACKTEST season start (METHODOLOGY §12.2)
    days: { date: string; values: (number | null)[] }[];   // one record per day, ascending
  }[];
  monthly_hot_days: {
    threshold_c: number;
    months: { month: string; values: (number | null)[] }[];               // "2023-01" … "2024-12"
    climatology_1991_2020: { month: string; values: (number | null)[] }[]; // "01" … "12"
  };
}
```

Null only where the district has no IMD cell within one grid step (islands; ADR-023), never 0. The file is written with one day per line and excluded from Prettier (ADR-028).

**Forbidden columns** (rejected with a clear message): name, phone, email, PAN, Aadhaar, address, account number, date of birth, or any column the mapper cannot classify as allowed.

---

## 4. Synthetic portfolio generator

`pipeline/20_synthetic_portfolio.py` (and `21_synthetic_dpd.py`), seed `42`, outputs clearly labelled **"Synthetic, illustrative, not representative of any institution."**

| Segment | Rows | Ticket size (₹) | PD base | LGD base | Geography weighting |
|---|---|---|---|---|---|
| `NBFC_MSME` | 15,000 | 2L–25L (log-normal) | 2–6% | 55–70% | Population, tilted to tier-2/3 and rural |
| `NBFC_2W` | 15,000 | 60k–1.5L | 2–5% | 40–55% | Population |
| `NBFC_CONSUMER` | 10,000 | 20k–1L | 1–3% | 60–75% | Urban-tilted |
| `HFC_HOME` | 8,000 | 15L–60L | 0.5–1.5% | 15–30% | Urban and peri-urban; coastal metros included |
| `GI_MOTOR` | 15,000 | SI 50k–10L | — | — | Population |
| `GI_PROPERTY` | 7,000 | SI 10L–1Cr | — | — | Urban and coastal-tilted |

Requirements:
- Generator rules (ADR-031; settings in `src/config/synthetic.ts`): ticket ranges are the 5th–95th percentile of a log-normal, clipped to the range; PD and LGD uniform in their ranges; `NBFC_2W` and `HFC_HOME` secured (collateral insured 60% and 70%), MSME and consumer unsecured; district weight = GHSL GHS-POP 2020 population (WorldPop was the first choice; ADR-032) × (density ÷ median density)^e, e = −0.3 rural-tilted, 0 population, +0.5 urban, ×1.5 where the cyclone index > 0 for urban-and-coastal; districts without a polygon share their parent's population (`pipeline/05_fetch_population.py` → `pipeline/reference/district_population_ghsl2020.csv`). κ for the DPD history is calibrated by `pipeline/22_calibrate_kappa.py` (methodology v0.4, ADR-032). Labelled by `public/data/synthetic/README.md` and the manifest (a comment line in the CSV would break parsing).
- Deterministic (same seed → identical files; checksum in manifest)
- Must include deliberate concentrations in at least two coastal (Odisha, Tamil Nadu) and one heat-belt (e.g., Uttar Pradesh / Rajasthan) cluster so demo hotspots are meaningful. Coastal clusters are listed districts (7 in Odisha, 8 in Tamil Nadu, weight ×3); the heat belt is Uttar Pradesh and Rajasthan districts with baseline heat score > 70 (×2)
- Also produce `aggregated.v0.1.csv` from the loan / policy files
- Also produce `synthetic/dpd_history.v0.1.csv` (Jan 2023 – Dec 2024, district × lending segment) per METHODOLOGY.md §12.5, seed `7`, using **real** IMD excess hot days for 2024 so the heatwave backtest uses genuine hazard timing

---

## 5. Data modes

| | Demo mode | Your data mode (BYOD) | Enterprise deployment |
|---|---|---|---|
| Where | Public Vercel | Public Vercel, browser only | Organisation's own cloud / network |
| Portfolio | Synthetic, bundled | Uploaded by user | Internal systems / uploads |
| Leaves the browser? | n/a | **Never** | Stays inside the organisation |
| Storage | Static files | In-memory only; cleared on tab close or "Clear my data" | Per organisation policy |
| AI Analyst | Aggregates only | Off by default; opt-in, aggregates only | Organisation-approved LLM |
| Switch | Default | Upload | `NEXT_PUBLIC_DEPLOYMENT=enterprise` config flag |

---

## 6. Data quality checks

Pipeline (blocking):
- District count within ±2% of expected; every district has `district_code`
- All scores in [0, 100]; no NaN
- Inland districts have cyclone score 0 unless within 100 km of a track (spot-check list)
- Future scores ≥ 0; `hothouse` 2050 heat score ≥ `orderly` 2050 for ≥ 90% of districts (sanity)
- QA maps visually reviewed and saved in `pipeline/qa/`
- All of the above run together in `pipeline/30_qa.py` (summary `pipeline/qa/qa_summary.md`, plots `pipeline/qa/review/`); the product owner ticks the review checklist in the summary

Upload (in app): see PRD M2 and TESTING.md §4.
