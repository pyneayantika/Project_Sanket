/**
 * Where the browser loads the static data from (public/data, DATA.md §4) and the data
 * version stamped on engine output. Bump both with a new data release.
 *
 * v0.1.1 (2026-12-26, DATA.md §2.1): IMD 2025 cached, ERA5 provisional days for 2026,
 * IBTrACS re-checked with a 2025–2026 storm catalogue. No published file changed, so the
 * file names keep v0.1 and every score is unchanged.
 */
export const DATA_FILES = {
  version: "v0.1.1",
  manifest: "/data/manifest.json",
  boundaries: "/data/districts.topo.json",
  hazardScores: "/data/hazard_scores.v0.1.json",
  /**
   * Dated daily hazard for the backtest event windows and monthly hot days (DATA.md §3.6,
   * ROADMAP 1.8 / 4.5.1). Loaded only by the Backtest Lab, never at startup.
   */
  hazardDailyEvents: "/data/hazard_daily_events.v0.1.json",
  demoLoans: "/data/synthetic/loans.v0.1.csv",
  demoPolicies: "/data/synthetic/policies.v0.1.csv",
  /** Synthetic DPD history, Jan 2023 – Dec 2024, seed 7 (METHODOLOGY §12.5); Backtest Lab demo only, loaded lazily. */
  demoDpd: "/data/synthetic/dpd_history.v0.1.csv",
  /** Folder of the downloadable BYOD templates (written by pipeline/25_templates.py). */
  templates: "/data/templates",
} as const;
