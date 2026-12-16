/**
 * Model dimensions: DATA.md §3.1, METHODOLOGY.md §3–4.
 * `observed` is the scenario key of the baseline horizon (no scenario applies there).
 */
export const PERILS = ["heat", "rain", "cyclone"] as const;
export const HORIZONS = ["baseline", "2030", "2050"] as const;
export const SCENARIOS = ["orderly", "delayed", "hothouse"] as const;
export const BASELINE_SCENARIO = "observed" as const;
export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;

export type Peril = (typeof PERILS)[number];
export type Horizon = (typeof HORIZONS)[number];
export type Scenario = (typeof SCENARIOS)[number];
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];
