/**
 * Backtest Lab presets and wording (METHODOLOGY.md §12, PRD M12). Numbers (τ, window, n_days,
 * exposure share, season starts) are in `BACKTEST` (thresholds.ts); daily thresholds are the
 * §7 Amber bands in `FORECAST_THRESHOLDS`.
 */
import type { Peril } from "@/config/dimensions";
import { BACKTEST, FORECAST_THRESHOLDS } from "@/config/thresholds";

export const BACKTEST_FLAG_METHODS = ["chronic", "acute"] as const;
export type BacktestFlagMethod = (typeof BACKTEST_FLAG_METHODS)[number];

/** Perils with a dated daily series and an acute rule (§12.2). */
export type BacktestPeril = Extract<Peril, "heat" | "rain">;

export type BacktestPreset = {
  /** `id` of the window in `hazard_daily_events` (pipeline/13_event_windows.py). */
  id: "heat_2024" | "chennai_floods_2023";
  label: string;
  peril: BacktestPeril;
  /** Event season start (§12.2): chronic flag date, and the window start for unflagged districts (§12.3). */
  seasonStart: string;
};

/** Event presets with real historical hazard data (PRD M12). */
export const BACKTEST_PRESETS: readonly BacktestPreset[] = [
  {
    id: "heat_2024",
    label: "North India heatwave 2024",
    peril: "heat",
    seasonStart: `2024-${BACKTEST.heatSeasonStart}`,
  },
  {
    id: "chennai_floods_2023",
    label: "Chennai floods Dec 2023",
    peril: "rain",
    seasonStart: `2023-${BACKTEST.northeastMonsoonSeasonStart}`,
  },
];

/** Acute daily threshold per peril: the §7 Amber band (heat °C Tmax, rain mm/day). */
export const BACKTEST_ACUTE_THRESHOLDS: Readonly<
  Record<BacktestPeril, number>
> = {
  heat: FORECAST_THRESHOLDS.heat.amberTmaxC,
  rain: FORECAST_THRESHOLDS.rain.amberMm,
};

/**
 * Wording (§12.4, PRD M12). Placeholders: {recall} {lead} {precision} {lift}, filled by
 * `backtestHeadline` in the engine.
 */
export const BACKTEST_TEXT = {
  headline:
    "Sanket would have flagged {recall}% of districts that later saw DPD stress, a median of {lead} ahead (precision {precision}%, lift {lift}).",
  noStress:
    "No district saw DPD stress in the observation window, so the hit rate cannot be measured.",
  noHits:
    "Sanket flagged none of the {stressed} districts that later saw DPD stress (precision {precision}, lift {lift}).",
  notAvailable: "n/a",
  methodDemoBanner:
    "Method demo: synthetic DPD history with a planted climate effect. Not evidence of real-world performance.",
} as const;
