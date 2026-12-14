# Sanket: Data Specification

> Sources, schemas, pipeline, synthetic data and data modes.
> Rule: the public deployment contains **public climate data and synthetic portfolios only**.

---

## 1. Climate and geography sources

| Dataset | Use | Access | Licence / note |
|---|---|---|---|
| India district boundaries (GeoJSON) | Map, zonal statistics | Community sources (e.g., DataMeet) or official portals | Verify licence; boundaries must be consistent with the official depiction of India |
| LGD district codes | Stable district IDs | Local Government Directory (Govt of India) | Public |
| IMD gridded rainfall (0.25°) | Baseline `rain` metric | IMD Pune data portal (registration) | Check IMD terms; cite IMD |
| IMD gridded max temperature (1°) | Baseline `heat` metric | IMD Pune data portal | Check IMD terms; cite IMD |
| ERA5 (Copernicus) | Fallback / cross-check for temperature and rain | Copernicus CDS (free account) | Cite Copernicus |
| IBTrACS (North Indian Ocean) | `cyclone` metric | NOAA NCEI (free) | Public domain; cite |
| NASA NEX-GDDP-CMIP6 | Future `heat`, `rain` (SSP1-2.6, 2-4.5, 3-7.0) | NASA / AWS open data (free) | Cite NASA NEX |
| NGFS scenario documentation | Scenario narratives and mapping | NGFS / IIASA Scenario Explorer (free registration) | Cite NGFS |
| Open-Meteo forecast API | 7-day early warning | No key; free for non-commercial use, < 10,000 calls/day | CC BY 4.0, attribution required |

Each processed output records: source, version / download date, processing script commit hash.

---

## 2. Pipeline (offline, one-time, Google Colab)

```
pipeline/
├── 01_boundaries.ipynb       # load + clean district GeoJSON, attach LGD codes, simplify geometry
├── 02_hazard_baseline.ipynb  # IMD / ERA5 + IBTrACS → raw baseline metrics per district
├── 03_hazard_future.ipynb    # NEX-GDDP-CMIP6 → model deltas → future raw metrics
├── 04_scores.ipynb           # percentile / ECDF scoring, confidence flags, QA report
├── 05_synthetic_portfolio.py # seeded synthetic loans and policies
└── qa/                       # QA outputs: maps, histograms, null checks
```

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
├── templates/                   # BYOD templates + data_dictionary.md
└── manifest.json                # versions, sources, dates, commit hashes
```

Heavy raw files (NetCDF) are **never** committed; they stay in Colab / Drive.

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
  centroid: [number, number];     // [lon, lat]
  scores: Record<Horizon, Partial<Record<Scenario | "observed", Record<Peril, number>>>>; // 0–100
  raw: Record<Peril, { baseline: number; unit: string }>;
  confidence: "high" | "medium" | "low";
  exceeds_baseline?: Partial<Record<Peril, boolean>>;
}
```

### 3.2 Loan (loan-level template)

| Column | Type | Required | Rule |
|---|---|---|---|
| `loan_id` | string | yes | Unique; no personal identifiers |
| `entity` | string | yes | e.g., `NBFC`, `HFC` |
| `segment` | enum | yes | `NBFC_MSME`, `NBFC_2W`, `NBFC_CONSUMER`, `HFC_HOME` |
| `district_code` | string | yes* | LGD code (*or `district_name` + `state_name`, matched by fuzzy lookup with confirmation) |
| `ead_inr` | number | yes | ≥ 0, rupees |
| `pd_base` | number | yes | 0 ≤ x ≤ 1 (percent input auto-detected and converted with warning) |
| `lgd_base` | number | yes | 0 ≤ x ≤ 1 |
| `secured` | boolean | no | default by segment |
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
| `pd_base`, `lgd_base` | exposure-weighted averages (lending only) |

### 3.5 DPD history template (for Backtest Lab)

| Column | Type | Rule |
|---|---|---|
| `entity` | string | e.g., `NBFC`, `HFC` |
| `segment` | enum | lending segments only |
| `district_code` | string | LGD code |
| `month` | `YYYY-MM` | ≥ 24 consecutive months recommended (needs same month last year) |
| `exposure_inr` | number | Outstanding at month end |
| `dpd30_rate` | number | 0 ≤ x ≤ 1, share of exposure 30+ days past due |

Aggregated only. No loan-level rows, no personal data. This is the dataset to request from a risk team for the real backtest.

### 3.6 Dated hazard observations (for point-in-time backtests)

`public/data/hazard_daily_events.v0.1.json`: daily district Tmax and rainfall for event windows only (Mar–Jul 2024 heat; Nov–Dec 2023 Chennai floods), each record with `date`. Monthly hot-day counts and climatology means for 2023–2024 are stored for the synthetic DPD generator.

**Forbidden columns** (rejected with a clear message): name, phone, email, PAN, Aadhaar, address, account number, date of birth, or any column the mapper cannot classify as allowed.

---

## 4. Synthetic portfolio generator

`pipeline/05_synthetic_portfolio.py`, seed `42`, outputs clearly labelled **"Synthetic, illustrative, not representative of any institution."**

| Segment | Rows | Ticket size (₹) | PD base | LGD base | Geography weighting |
|---|---|---|---|---|---|
| `NBFC_MSME` | 15,000 | 2L–25L (log-normal) | 2–6% | 55–70% | Population, tilted to tier-2/3 and rural |
| `NBFC_2W` | 15,000 | 60k–1.5L | 2–5% | 40–55% | Population |
| `NBFC_CONSUMER` | 10,000 | 20k–1L | 1–3% | 60–75% | Urban-tilted |
| `HFC_HOME` | 8,000 | 15L–60L | 0.5–1.5% | 15–30% | Urban and peri-urban; coastal metros included |
| `GI_MOTOR` | 15,000 | SI 50k–10L | — | — | Population |
| `GI_PROPERTY` | 7,000 | SI 10L–1Cr | — | — | Urban and coastal-tilted |

Requirements:
- Deterministic (same seed → identical files; checksum in manifest)
- Must include deliberate concentrations in at least two coastal (Odisha, Tamil Nadu) and one heat-belt (e.g., Uttar Pradesh / Rajasthan) cluster so demo hotspots are meaningful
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

Upload (in app): see PRD M2 and TESTING.md §4.
