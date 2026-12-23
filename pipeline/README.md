# Sanket pipeline

Offline climate processing for the MVP. The app never runs this code. Heavy inputs stay in `pipeline/raw/` and `pipeline/cache/` (both gitignored). Only the small files in `public/data/` are committed.

Python 3.11 virtualenv: `pipeline/.venv` (gitignored). Create it with `py -3.11 -m venv pipeline/.venv`, then install `pipeline/requirements.txt`. On Windows the interpreter is `pipeline/.venv/Scripts/python.exe`.

Geometry simplification uses [mapshaper](https://github.com/mbloch/mapshaper) through npx, at the step that builds `districts.topo.json`:

```text
npx mapshaper -i pipeline/cache/boundaries/districts.geojson snap -simplify visvalingam 8% keep-shapes -o format=topojson public/data/districts.topo.json
```

`01_fetch_imd.py` downloads IMD rain and Tmax with `imdlib` into `pipeline/cache/archive/`. A year whose file is already the expected size is skipped. Three consecutive failures stop the run. Rain and Tmax for 1991–2024 are cached locally and are not committed. To rebuild a missing year:

```text
pipeline/.venv/Scripts/python.exe pipeline/01_fetch_imd.py --start 1991 --end 2024
```

The notebooks and `05_synthetic_portfolio.py` are specified here and are written in later roadmap tasks. `01_fetch_imd.py` is the only fetch script, and it has been run for 1991–2024.

## District crosswalk (ADR-025)

`crosswalk.py` reconciles the LGD master list (790) with the 2023 polygons using `pipeline/reference/district_crosswalk.csv`. Abolished districts that still have polygons are dissolved into their parent. New districts with no polygon inherit their parent's values (or the mean of two parents), with confidence `low` and `inherited_from`. Mahe and Yanam are valued but flagged `on_lgd_master = false`. Code-0 polygons stay on the map outline only. `00_boundaries.py` and `hazard_build.py` both use it. The build stops on any name that does not resolve. Rebuild the map layer after `00_boundaries.py` with:

```text
npx mapshaper -i pipeline/cache/boundaries/districts.geojson snap -simplify visvalingam 8% keep-shapes -o format=topojson public/data/districts.topo.json
```

Order after a crosswalk change: `00_boundaries.py`, then mapshaper, then `12_scores.py`, then `04_fetch_ibtracs.py`. `12_scores.py` computes the cyclone index itself (task 1.6, ADR-026) and needs the IBTrACS CSV that `04_fetch_ibtracs.py` downloads; the contract test checks the two files agree.

## Cyclone index (task 1.5)

`04_fetch_ibtracs.py` downloads the IBTrACS v04r01 North Indian Ocean CSV from NOAA NCEI into `pipeline/cache/ibtracs/` (reused when cached; `--refresh` downloads again), then computes METHODOLOGY.md §3.1 for every district centroid in `public/data/hazard_scores.v0.1.json`. Radius, years and IMD weights are read from `src/config/thresholds.ts` (`ts_config.py`); the maths is in `ibtracs.py`; choices are in ADR-022. It writes `public/data/cyclone_index.v0.1.json`, `pipeline/qa/cyclone_top30.png`, `pipeline/qa/cyclone_report.md`, and the `ibtracs-ni` entry in `manifest.json`, and exits non-zero if the coastal/inland spot-check fails. Runs in seconds and needs only the IBTrACS file, not the IMD or CCKP cache.

```text
pipeline/.venv/bin/python pipeline/04_fetch_ibtracs.py          # Linux / macOS
pipeline/.venv/Scripts/python.exe pipeline/04_fetch_ibtracs.py  # Windows
```

## Event windows (task 1.8)

`13_event_windows.py` reads the cached IMD daily files (2023, 2024 and 1991–2020 Tmax) and writes `public/data/hazard_daily_events.v0.1.json`, `pipeline/qa/events_report.md` and two figures. It exits non-zero if a pre-specified check fails. Runs in about 10 seconds once the IMD cache is present (`01_fetch_imd.py --start 2023 --end 2024` for the event years). Re-run it after any crosswalk change.

## Run order

| Step | Script | Reads | Writes | Runtime | Disk while running |
|---|---|---|---|---|---|
| 1 | `01_boundaries.ipynb` | District GeoJSON; LGD district-code table | `public/data/districts.topo.json` (< 3 MB); a crosswalk of names to LGD codes under `pipeline/cache/` | Minutes | Under 100 MB |
| 2 | `02_hazard_baseline.ipynb` | District polygons; IMD daily rain and Tmax; IBTrACS North Indian Ocean CSV | `public/data/hazard_raw.v0.1.json` baseline block; cached district-year and district-month counts | About 1–2 hours for zonal means over ~780 districts | About 1 GB of IMD and IBTrACS files |
| 3 | `03_hazard_future.ipynb` | Baseline raw metrics; NEX-GDDP-CMIP6 `tasmax` and `pr`, India subset | Future raw metrics inside `hazard_raw.v0.1.json` | Several hours per model on a laptop; the slow step | About 1.3–1.9 GB downloaded per model |
| 4 | `04_scores.ipynb` | Raw metrics | `public/data/hazard_scores.v0.1.json`; plots and null checks in `pipeline/qa/` | Minutes | A few MB of plots |
| 5 | `05_synthetic_portfolio.py` | District list; IMD monthly excess hot days (1991–2020 means and 2023–2024) | `public/data/synthetic/loans.v0.1.csv`, `policies.v0.1.csv`, `aggregated.v0.1.csv` (seed 42); `dpd_history.v0.1.csv` (seed 7) | Seconds | The CSVs are a few tens of MB |

`05_fetch_population.py` downloads the 14 GHSL GHS-POP 2020 1 km tiles covering India (47 MB) into `pipeline/cache/population/ghsl/`, merges them and writes `pipeline/reference/district_population_ghsl2020.csv` (committed) and the `ghsl-pop-2020` manifest source. `20_synthetic_portfolio.py` (seed 42) writes `public/data/synthetic/{loans,policies,aggregated}.v0.1.csv` and `pipeline/qa/synthetic_portfolio_report.md`; `21_synthetic_dpd.py` (seed 7) then writes `dpd_history.v0.1.csv` and `pipeline/qa/synthetic_dpd_report.md`, and exits non-zero if a check fails. `22_calibrate_kappa.py` re-runs the κ calibration and writes `pipeline/qa/kappa_calibration.md` (it reports; κ itself is set in `src/config/thresholds.ts`). Settings: `src/config/synthetic.ts` (ADR-031, ADR-032). `25_templates.py` writes the BYOD templates, `district_codes.csv` and `data_dictionary.md` to `public/data/templates/` from `src/data/templates.ts` (ADR-033). Run order: 05 → 20 → 21 → 22 → 25 → 90 → 30.

`90_manifest.py` runs **last**, after any script that writes `public/data/`: it formats the JSON outputs with Prettier, then records every output (size, SHA-256 over LF-normalised bytes, records, producing script and its commit, sources), the toolchain versions, the IMD source entry and licence statuses in `manifest.json` (ADR-030). CI fails if a data file changes without it. BYOD templates come with task 1.11. Open-Meteo is the 7-day forecast and is V1, so this pipeline does not call it.

## QA (task 1.12)

`30_qa.py` runs after `90_manifest.py`. It reads only committed files, so it needs no cache, and runs in about 15 seconds:

```text
pipeline/.venv/bin/python pipeline/30_qa.py              # checks + plots + summary
pipeline/.venv/bin/python pipeline/30_qa.py --no-plots   # checks + summary only
```

It runs the 17 blocking checks in `qa_checks.py` (district count, scores 0–100 with no NaN, approved nulls only, scenario sanity, cyclone spot-check, map layer, raw metrics, sample points, event districts, no personal-data columns, aggregation, same seed → same checksum, DPD panel, manifest checksums), writes `pipeline/qa/qa_summary.md` with a review checklist, and draws six plots into `pipeline/qa/review/`. It exits non-zero if a check fails (ADR-034).

## What each script computes

**Boundaries.** Clean the district polygons so they match the official depiction of India, attach LGD codes, and simplify to TopoJSON under 3 MB. Districts are the geography for every later zonal mean.

**Baseline hazard (METHODOLOGY.md §3.1, §3.5).** For 1991–2020:

- `hot_days`: mean annual count of days with Tmax ≥ 40 °C, from IMD 1° daily maximum temperature.
- `very_heavy_rain_days`: mean annual count of days with rainfall ≥ 115.6 mm, from IMD 0.25° daily rainfall.
- `cyclone_index`: IBTrACS North Indian Ocean tracks, 1980–2024, within 100 km of the district centroid. Wind weights are 0 below 62 km/h, then 1, 2, and 4. Divide the weighted sum by the number of years.

The district value is the area-weighted mean of intersecting grid cells. A district smaller than one cell uses the centroid and is marked `confidence = "medium"`. A state-mean fill is `low`. Three or more cells and no fill is `high`.

Also keep monthly hot-day counts for 1991–2020 and for 2023–2024, and daily Tmax and rain for March–July 2024 and November–December 2023. Those series feed the synthetic DPD panel and the point-in-time backtest (METHODOLOGY.md §12.5 and DATA.md §3.6). Downloading the continuous years 1991–2024 covers them.

**Future hazard (METHODOLOGY.md §3.3–§4).** Horizons are 2030 = 2020–2039 and 2050 = 2040–2059 (the CCKP climatology periods, `HORIZONS` in `hazard_math.py`). Scenarios are SSP1-2.6 (orderly), SSP2-4.5 (delayed), and SSP3-7.0 (hothouse). For each district, peril, horizon, and scenario:

```text
raw_future = raw_baseline_observed + (raw_model_future − raw_model_historical)
```

`raw_model_*` is the multi-model median. CMIP6 historical runs end in 2014, so the model baseline for 1991–2020 is historical 1991–2014 plus that same SSP for 2015–2020. Cyclone has no future change in v0.1 (`cyclone_future_multiplier = 1`). Variables are `tasmax` and `pr` only.

**Scores.** Baseline score is the percentile rank across districts. A raw value of 0 scores 0. A future score is the position of the future raw value in the baseline distribution, capped at 100, with `exceeds_baseline` when it passes the baseline maximum.

**Synthetic books.** Loan and policy rows follow DATA.md §4. The DPD panel is district × lending segment, January 2023–December 2024, using the planted formula in METHODOLOGY.md §12.5 and real IMD excess hot days. Labels stay synthetic.

ERA5 is the documented fallback if an IMD year is missing. It is not part of the first download. NGFS is already mapped in `src/config/`; no scenario-explorer download is required for the scores.

## Download estimate (not started)

Figures below are planning numbers from published file sizes. No climate file was requested for this estimate.

| Source | Why | Volume | HTTP calls | In the first fetch? |
|---|---|---|---|---|
| District boundaries | Map and zonal stats | 5–30 MB (typical community GeoJSON; not measured with a request) | 1 | Yes, after approval |
| LGD district codes | Stable ids | Under 5 MB | 1 | Yes, after approval |
| IMD rain 0.25°, 1991–2024 | Baseline rain, flood-window days, monthly means | 34 files, **865,107,540 bytes**, cached | 34 | Cached |
| IMD Tmax 1°, 1991–2024 | Baseline heat, 2023–2024 hot days, event-window days | 34 files, **47,738,636 bytes**, cached | 34 | Cached |
| IBTrACS v04r01 North Indian CSV | Cyclone index, 1980–2024 | **27,959,848 bytes** (server Last-Modified 2026-12-13) | 1 | Fetched 2026-12-16 by `04_fetch_ibtracs.py`, cached |
| NEX-GDDP-CMIP6 `tasmax` + `pr` | Future heat and rain | See below | See below | No. Task 1.6, and only after a model count is chosen |
| ERA5 | Fallback / cross-check only | Daily India subset, 2 variables, 1991–2024: about **1–2 GB** if CDS subsets the grid. Hourly global files are not the plan | About 8 decade-sized CDS jobs, or 68 yearly jobs | No, unless IMD fails |
| NGFS / IIASA | Scenario names already mapped | None for the calculation | 0 | No |
| Open-Meteo | 7-day forecast | V1, not this pipeline | 0 now. Later about 780 district calls per refresh, under the 10,000/day non-commercial cap | No |

**First fetch, if approved:** about **0.9–1.0 GB** and about **71 HTTP calls** (boundaries, LGD, 34 rain years, 34 Tmax years, one IBTrACS file). The virtualenv is already on disk at about 560 MB and is separate from this.

**NEX-GDDP-CMIP6, not in that fetch.** NASA’s data paper gives yearly global NetCDF files of about 200–290 MB. One model needs 162 years × 2 variables = 324 files: historical 1991–2014 (24) plus each of the three SSPs for 2015–2060 (46 × 3). That is about **63–92 GB per model** if whole global files are saved, and about **1.3–1.9 GB per model** if the transfer is cut to the India window (about 2% of the 0.25° grid from 60°S–90°N). The archive has 35 models. Whole-file upper bound: about **2.2–3.2 TB** and **11,340** file requests. India-subset upper bound: about **45–65 GB**, same request count. A 10-model median is about **13–19 GB** and **3,240** requests. The methodology says “multi-model median” and does not name the models, so that choice waits with the NEX approval.

IMD terms and the boundary licence still have to be checked before those files are committed downstream. Raw NetCDF and `.grd` files are never committed.
