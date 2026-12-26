# Data refresh v0.1.1 (2026-12-26)

Scope: V1a data refresh (V1-PLAN §3). No published file changed: all 17 `public/data` outputs keep their SHA-256, so every score is unchanged. The chronic baseline stays IMD 1991–2020 (METHODOLOGY.md §2).

## 1. IMD gridded (imdlib 0.4.0)

| Year | Rain             | Tmax             | Status                                    |
| ---- | ---------------- | ---------------- | ----------------------------------------- |
| 2025 | cached, 365 days | cached, 365 days | complete; published by IMD                |
| 2026 | not published    | not published    | IMD returned an empty file; nothing saved |

IMD publishes complete years only, so no cached IMD year is partial and none is marked provisional.

| Variable | Year | Days | Valid cells × days | Min | Max   | Mean  | Land cells |
| -------- | ---- | ---- | ------------------ | --- | ----- | ----- | ---------- |
| rain     | 2024 | 366  | 28.5%              | 0.0 | 660.5 | 3.32  | 4964       |
| rain     | 2025 | 365  | 28.5%              | 0.0 | 469.2 | 3.47  | 4964       |
| tmax     | 2024 | 366  | 36.9%              | 3.6 | 48.1  | 30.92 | 355        |
| tmax     | 2025 | 365  | 36.9%              | 5.3 | 46.2  | 30.60 | 355        |

Result: 2025 has the same land grid and coverage as 2024 and values in range (rain mm/day, Tmax °C). Pass.

SHA-256: rain 2025 `b4fa5ffb…d611d`, tmax 2025 `673775ea…bd4b88` (full hashes in the manifest, source `imd-gridded`).

## 2. ERA5 provisional days (Open-Meteo historical API)

- Window 2026-01-01 to the latest ERA5 day (about 6 days behind the fetch), 773 district centroids, ≈ 19,500 call-units: three days of the free quota at a 9,000-unit daily budget.
- Status: **not fetched yet**. The host `archive-api.open-meteo.com` is not allowed in the build environment; the fetcher (`pipeline/06_fetch_era5_recent.py`) is ready, tested offline and resumable. Its own report is `pipeline/qa/era5_recent_report.md` once it runs.
- Every value will carry `reanalysis, provisional`.

## 3. IBTrACS (v04r01, North Indian Ocean)

- Re-downloaded 2026-12-26: Last-Modified moved to 24 Dec 2026, but the file is byte-identical to the 2026-12-16 copy (SHA-256 `fcfb8b0021f0f030…`). Last fix 2026-12-11 06:00 UTC.
- Chronic cyclone index recomputed from the cache: 0 differences over 773 districts (1980–2024 main tracks, IMD wind). Pass.
- Catalogue `pipeline/reference/ibtracs_storms_2025_2026.json`: 22 storms, 17 best track (2025) and 5 provisional (2026). Provisional tracks have no IMD wind; their JTWC 1-minute peak is shown separately and is not comparable. Details: `storm_catalogue_report.md`.

## 4. Not done in this release (by design)

- No 2025–2026 replay or backtest preset: those wait for the acute method in METHODOLOGY.md (V1-PLAN A2), as the PO asked.
- No change to METHODOLOGY.md, the chronic baseline or any coefficient.
