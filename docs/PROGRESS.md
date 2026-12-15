# Sanket: Progress Log (handover between Cursor and Claude Code)

> Updated at the **end of every working session**, whichever tool you used.
> The next session (in either tool) reads this first. Newest entry at the top.
> ROADMAP.md ticks say *what* is done; this log says *where we stopped and why*.

---

## Current state

| Field | Value |
|---|---|
| Release | MVP (v0.x) |
| Current phase / task | Phase 1 · **CCKP 64 files downloaded and cropped.** District values not started. |
| Active branch | `main` |
| Last green CI commit | `ff358cc` (CI run 49612992152, success). A newer docs commit is on main and its CI result is not confirmed here. |
| Data status | IMD rain and Tmax, 1991–2024, cached and gitignored. LGD master list committed. District TopoJSON committed for 771 of 790 master districts. |
| Blockers | 19 master districts have no polygon, including six new Ladakh districts. Parent districts were not guessed. 0.8 (Vercel) is still open. |

---

## Session log

### 2026-12-16 · Cursor · branch `main` · CCKP download
**Did:** Downloaded the approved 64 CCKP climatologies into `pipeline/cache/cckp/`, cropped each to 6°N–38°N, 68°E–98°E, and deleted the global originals. 186,226,506 bytes before cropping, 6,177,317 bytes after. Every file opened in xarray with the expected variable, period, scenario, percentile, and statistic. Citation and sizes are in `manifest.json`. Comparison map: `pipeline/qa/cckp_hd40_1995-2014_vs_2040-2059_ssp370.png`. Added `h5py` and `h5netcdf` so xarray can read these NetCDFs.
**Tests:** pipeline pytest 15 passed.
**Stopped at:** Cropped files only. District means and the IMD cross-check are not started.
**Next:**
1. Wait for approval before computing district values.
**Open questions / decisions needed:**
- None on the file list. The India box is 6°N–38°N, 68°E–98°E.
**Notes for the next tool:** Do not run `pipeline/archive/openmeteo/`. Cache is gitignored. Re-running the fetch scripts skips files already in `pipeline/cache/cckp/`.

### 2026-12-16 · Cursor · branch `main` · CCKP replaces Open-Meteo
**Did:** Cancelled the Open-Meteo historical and climate download. Moved `02_fetch_openmeteo_hist.py`, `03_fetch_openmeteo_climate.py`, `openmeteo_fetch.py`, their test, and the trial shape files to `pipeline/archive/openmeteo/`. Removed the Open-Meteo source entries from `manifest.json`. Listed the CCKP NetCDFs for P1.3 (64 files, 186,226,506 bytes) and stopped before downloading. The doc pack copy had replaced this log with an empty template; the earlier session entries were restored from git.
**Tests:** pipeline pytest 10 passed after the Open-Meteo checks were moved out of the test path. No new fetch code.
**Stopped at:** Waiting for approval of the CCKP file list. Nothing downloaded.
**Next:**
1. After approval, write `02_fetch_cckp_era5.py` and `03_fetch_cckp_cmip6.py` and download only the listed files into `pipeline/cache/cckp/`.
**Open questions / decisions needed:**
- Approve the 64-file list before any download.
**Notes for the next tool:** Do not run anything under `pipeline/archive/openmeteo/`. Open-Meteo is V1 forecast only. The trial cache under `pipeline/cache/openmeteo/` is gitignored and can be deleted. Docs in the working tree (DATA, METHODOLOGY, ROADMAP, DECISIONS, PROMPT, CLAUDE) are the updated pack and are not committed yet.

### 2026-12-16 · Cursor · branch `main` · Open-Meteo trial
**Did:** Added `pipeline/02_fetch_openmeteo_hist.py` and `pipeline/03_fetch_openmeteo_climate.py`. They request daily `temperature_2m_max` and `precipitation_sum` at the sample points, batch coordinates, cache with requests-cache, and stop at 8,000 weighted calls per UTC day. Attribution for Open-Meteo, Copernicus, and CMIP6 is in `public/data/manifest.json`. Trial only: the first 5 districts (16 points). Historical 1991-01-01 to 1991-03-11 returned 16 locations × 70 days, cost 16. Climate 1991-01-01 to 1991-01-14 returned the same 16 locations × 14 days, with both variables for all 7 HighResMIP models, cost 22.4.
**Tests:** pipeline pytest 15 passed. `pnpm lint`, `pnpm typecheck`, and `pnpm test` (17) passed.
**Stopped at:** Trial shape only. Roadmap 1.3 and 1.4 stay unticked.
**Next:**
1. Wait for approval before any further Open-Meteo calls. Historical for all 3,833 points is about 680,000 weighted calls (85 days at 8,000/day). Climate 1991–2050 for all points and all 7 models is about 8.4 million weighted calls (1,050 days at 8,000/day).
**Open questions / decisions needed:**
- Whether to run the historical fetch across ~85 days, and what to do about the climate fetch, which does not fit a short MVP window on the free quota.
**Notes for the next tool:** Do not start the full fetch. Cache and the call log are under `pipeline/cache/openmeteo/` and are gitignored. Re-running the same windows is a cache hit and is not charged.

### 2026-12-16 · Cursor · branch `main` · boundaries
**Did:** Converted the LGD workbook to CSV (790 districts, 36 states/UTs, Ladakh separate, no blank district codes). Cross-checked the Ram Seraph districts snapshot of 8 Dec 2026: same 790 codes and names. Joined the 11 Dec 2023 LGD polygon release onto the CSV. 771 districts are in `public/data/districts.topo.json` (1.5 MB). 19 master districts have no polygon. 14 polygon rows were excluded because their codes are not on the master list.
**Tests:** pipeline pytest 10 passed. `pnpm lint`, `pnpm typecheck`, and `pnpm test` (17) passed.
**Stopped at:** Task 1.1. Did not start 1.3.
**Next:**
1. Wait for approval before the next data fetch. The product owner asked to wait before task 1.2; on the current checklist 1.2 (IMD cache) is already done, so the next unticked task is 1.3.
**Open questions / decisions needed:**
- Whether to supply parent districts for the 19 unmatched master rows.
- The two code-0 polygons (Mirpur, Muzaffarabad) were excluded. The shipped map therefore does not draw those shapes.
**Notes for the next tool:** Do not replace `pipeline/reference/lgd_districts_2026-12-16.csv`. Polygon files stay in `pipeline/cache/`.

### 2026-12-16 · Cursor · branch `main`
**Did:** Synced the doc pack. `DATA.md` §1.1–1.2, ADR-015–017, `PROMPT.md`, and `SECURITY.md` are in the repo. README now links those docs. `.env.example` already matched the pack. Roadmap ticks kept for work already built: 0.1–0.7, 1.0, and 1.2 (IMD cache). Engineering notes that used the old ADR numbers are kept as ADR-018–020.
**Tests:** No code change this session. Last full local run before the doc sync: lint, typecheck, and 17 unit tests passed; pipeline pytest 7 passed.
**Stopped at:** Doc sync committed. No boundary download.
**Next:**
1. Task 1.1 with the source in DATA.md §1.1 (`ramSeraph/indian_admin_boundaries`, tag `districts`), after the product owner confirms it and supplies the LGD CSV path.
**Open questions / decisions needed:**
- Confirm that CC0 community release before download. DataMeet Census 2011 is fallback only.
**Notes for the next tool:** Do not re-download IMD 1991–2024. `pipeline/01_fetch_imd.py` skips cached years. Code still has no A-17 scaling factors; see the conflict list in the doc-sync session. Raw grids are gitignored.

### 2026-12-15 · Cursor · branch `main`
**Did:** App scaffold (Next.js 16, Tailwind, shadcn base-nova), tests, CI, `src/config/` from the then-current methodology, app shell, Python 3.11 pipeline venv, and `pipeline/01_fetch_imd.py`. IMD rain and Tmax for 1991–2024 downloaded.
**Tests:** lint ✓ · typecheck ✓ · unit 17/17 · pipeline pytest 7/7. Playwright axe on the home page passed earlier the same day.
**Stopped at:** IMD cache complete. District boundaries not started. Vercel not connected.
**Next:**
1. Was 1.1, then blocked on a boundary-source choice. The new doc pack now names the source.
**Open questions / decisions needed:**
- None left on the IMD fetch.
**Notes for the next tool:** Work so far is on `main`, not on `p1/…` branches. GitHub Free on this private repo cannot enforce branch protection.
