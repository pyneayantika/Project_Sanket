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
 * Wording (§12.4, PRD M12). Placeholders: {recall} {lead} {precision} {lift} (headline), {minDays} {threshold} {span} (acute rule), filled by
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
  /** §12.6 (v0.12): how to read the two methods, shown beside the results. */
  methodRoles: {
    chronic:
      "The chronic score shows where risk lives. It is not designed to catch short-term anomalies.",
    acute: "Anomaly-based early warning shows when it bites.",
  },
  /** §12.6 (v0.12): shown beside the method-demo banner on demo data. */
  syntheticNote:
    "Synthetic data. The DPD effect is planted from heat above each district's own normal, so this shows the two methods behave differently, not that either works on a real book.",
  /** §12.4 (v0.12) definitions, shown with the metrics. */
  definitions: {
    recall:
      "Hit rate: of the districts that later saw DPD stress, the share the method flagged before the stress window.",
    precision:
      "Precision: of the flagged districts, the share that later saw stress.",
    lift: "Lift: stress rate among flagged districts ÷ stress rate among unflagged districts in the same backtest. 1.0 = no better than unflagged.",
    rule: {
      chronic:
        "Flagged when any segment with at least 5% of the district's exposure has a baseline (1991–2020) climate risk score of 40 or more (Amber or Red), on the season start.",
      acute:
        "Flagged on the first day the district has {minDays} or more days at or above {threshold} within {span} days, using only data up to that day.",
    },
    universe:
      "Districts counted: every district with lending exposure in the DPD history.",
  },
  methodDemoBanner:
    "Method demo: synthetic DPD history with a planted climate effect. Not evidence of real-world performance.",
  /** 4.5.5b (ADR-067): the Lab's own label when the user's DPD history is in use. */
  yourDataBanner:
    "YOUR DATA · DPD history processed in your browser only. Flags come from a prototype whose coefficients are not validated: read the results as an indication on your book, not as proof.",
  /** 4.5.5b (PO): shown when the header (portfolio) label says DEMO but the Lab uses your DPD. */
  portfolioNote:
    "The header label is for the portfolio, which is still the demo. This backtest uses only your DPD history and the climate data.",
} as const;

/**
 * Business-case link (METHODOLOGY §13.1, v0.12, A-30): a measured recall may scale
 * PreventableShare only when it comes from this method on the user's own DPD history.
 */
export const BACKTEST_RECALL_LINK = {
  method: "acute",
  dataMode: "your-data",
} as const satisfies { method: BacktestFlagMethod; dataMode: string };

/** Why the business-case recall link cannot be used (PRD M13: "the switch stays off and says why"). */
export const BUSINESS_CASE_LINK_TEXT = {
  noBacktest: "No backtest has run yet. Open the Backtest Lab first.",
  demoData:
    "The backtest ran on the demo DPD history. Only a hit rate measured on your own DPD history can adjust the preventable share (METHODOLOGY 13.1, A-30).",
  chronicMethod:
    "Only the early-warning hit rate can adjust the preventable share; the chronic score is not designed to catch short-term stress (METHODOLOGY 13.1, A-30).",
  noRecall:
    "No district saw DPD stress in the backtest, so there is no hit rate to use.",
} as const;

/** Editable stress settings in the Lab (PRD M12): τ in pp; window months after the flag month. */
export const BACKTEST_LIMITS = {
  thresholdPp: { min: 0.5, max: 5, step: 0.1 },
  windowStartMonth: { min: 1, max: 3 },
  windowEndMonth: { min: 1, max: 6 },
} as const;

export const BACKTEST_OUTCOMES = ["TP", "FP", "FN", "TN"] as const;
export type BacktestOutcomeCode = (typeof BACKTEST_OUTCOMES)[number];

/**
 * Hits / misses map (PRD M12). Okabe–Ito colours (colour-blind safe); the outcome table
 * repeats every value. "none": a district with no lending book in the DPD history.
 */
export const BACKTEST_OUTCOME_STYLE: Readonly<
  Record<BacktestOutcomeCode | "none", { label: string; colour: string }>
> = {
  TP: { label: "Hit (flagged, then stressed)", colour: "#0072B2" },
  FP: { label: "False alarm (flagged, not stressed)", colour: "#E69F00" },
  FN: { label: "Miss (stressed, not flagged)", colour: "#D55E00" },
  TN: { label: "All clear (neither)", colour: "#D9D9D9" },
  none: { label: "Not evaluated (no lending book)", colour: "#FFFFFF" },
};

/**
 * The dark command view (ADR-089, GroupOverviewScreen): "all clear" and "not evaluated" become
 * darker so hits, misses and false alarms stand out; text on each outcome tile passes 4.5:1.
 */
export const BACKTEST_OUTCOME_DARK: Readonly<{
  colour: Partial<Record<BacktestOutcomeCode | "none", string>>;
  tileText: Record<BacktestOutcomeCode, string>;
}> = {
  colour: { TN: "#5d7680", none: "#1f3d49" },
  tileText: { TP: "#fbfefb", FN: "#04151a", FP: "#04151a", TN: "#fbfefb" },
};

/** Method names shown in the Lab (§12.2, §12.6). */
export const BACKTEST_METHOD_LABELS: Readonly<
  Record<BacktestFlagMethod, string>
> = {
  chronic: "Chronic score",
  acute: "Early warning",
};
