/** METHODOLOGY.md §3.4. Green < 40, Amber 40–70, Red > 70. */
export const RAG = {
  greenBelow: 40,
  amberMin: 40,
  amberMax: 70,
  redAbove: 70,
} as const;

/** METHODOLOGY.md §3.1, §3.3, §3.5 and §7. */
export const HAZARD = {
  hotDayTmaxC: 40,
  veryHeavyRainMm: 115.6,
  extremelyHeavyRainMm: 204.5,
  scoreMin: 0,
  scoreMax: 100,
  cycloneRadiusKm: 100,
  cycloneYearStart: 1980,
  cycloneYearEnd: 2024,
  cycloneFutureMultiplier: 1,
  highConfidenceMinGridCells: 3,
  mediumConfidenceMinGridCells: 1,
} as const;

/** IMD cyclone intensity weights. METHODOLOGY.md §3.1. Wind bounds are km/h. */
export const CYCLONE_INTENSITY_WEIGHTS = [
  { category: "depression", maxWindExclusiveKmh: 62, weight: 0 },
  { category: "cyclonic-storm", minWindKmh: 62, maxWindKmh: 88, weight: 1 },
  {
    category: "severe-cyclonic-storm",
    minWindKmh: 89,
    maxWindKmh: 117,
    weight: 2,
  },
  { category: "very-severe-and-above", minWindKmh: 118, weight: 4 },
] as const;

/** NGFS proxy mapping. METHODOLOGY.md §4, assumption A-09. */
export const SCENARIO_PROXIES = {
  orderly: { ngfs: "Net Zero 2050", ssp: "SSP1-2.6" },
  delayed: { ngfs: "Delayed Transition", ssp: "SSP2-4.5" },
  hothouse: { ngfs: "Current Policies", ssp: "SSP3-7.0" },
} as const;

/** Acute forecast bands. METHODOLOGY.md §7. Not used until V1 early warning. */
export const FORECAST_THRESHOLDS = {
  cacheHours: 6,
  heat: { amberTmaxC: 42, redTmaxC: 45 },
  rain: { amberMm: 115.6, redMm: 204.5 },
  wind: { amberGustKmh: 89, redGustKmh: 118 },
} as const;

/** Group stats. METHODOLOGY.md §6.5. */
export const CONCENTRATION = {
  ci10DistrictCount: 10,
  hotspotTopDecile: 0.1,
  hotspotMinEntities: 2,
} as const;

/** Backtest defaults. METHODOLOGY.md §12. Rates that the text states in percentage points stay in percentage points. */
export const BACKTEST = {
  /** Per peril (v0.3, ADR-029): floods come in one or two extreme days. */
  acuteMinDays: { heat: 3, rain: 1 },
  acuteRollingWindowDays: 14,
  stressThresholdPp: 1.5,
  observationWindowStartMonth: 1,
  observationWindowEndMonth: 3,
  districtSegmentExposureShare: 0.05,
  heatSeasonStart: "04-01",
  northeastMonsoonSeasonStart: "10-01",
  dpdLagMonths: 1,
  epsilonSdPp: 0.3,
  nonClimateShockShare: 0.05,
  /** v0.4 (ADR-032): calibrated to the demo backtest targets (pipeline/22_calibrate_kappa.py), = 3.5 × v0.3. */
  kappaPpPerExcessHotDay: {
    NBFC_MSME: 0.42,
    NBFC_2W: 0.35,
    NBFC_CONSUMER: 0.14,
    HFC_HOME: 0.035,
  },
} as const;

/**
 * Upload rules (DATA.md §3, ADR-033 as revised by the product owner 2026-12-16; TESTING.md V-02).
 * Percent columns: a rate column is read as percentages only when every value is in
 * [0, percentMax] and at least one is above 1. DPD history: fewer than dpdMinMonths
 * months is rejected (no year-on-year comparison); fewer than dpdFullMonths runs with a warning.
 */
export const UPLOAD_RULES = {
  percentColumns: ["pd_base", "lgd_base", "dpd30_rate"],
  percentMax: 100,
  dpdMinMonths: 13,
  dpdFullMonths: 24,
  yearOnYearLagMonths: 12,
  /**
   * District name lookup (TESTING V-04, ADR-054): similarity (1 − edit distance / length)
   * a state or district name must reach to be suggested. Exact names need no confirmation.
   */
  districtMatch: { state: 0.8, district: 0.6 },
  /** Rejected rows listed in the validation report; the total is always shown. */
  reportRowLimit: 200,
} as const;
