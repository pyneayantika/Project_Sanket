/**
 * Chart colours outside the map (Okabe–Ito palette, readable with colour-vision deficiency).
 * Every chart also carries its values in text or a table (RULES §3.10).
 */
export const EVENT_WATERFALL_COLOURS = {
  base: "#999999",
  deltaEcl: "#d55e00",
  claims: "#cc79a7",
  total: "#1f4b6e",
} as const;

/** The waterfall on the dark Event Simulator (ADR-085): the total bar in dash-ink-soft. */
export const EVENT_WATERFALL_DARK_TOTAL = "#bfd5d9";

/**
 * Entities in the LendingScreen layout (ADR-086): the "districts by average PD" chart groups
 * districts into bins of `pdBinWidth`; the last bin holds every district at or above
 * `pdBinWidth × (pdBins − 1)`. Grey is the base case, the tab accent the climate case.
 */
export const LENDING_CHARTS = {
  pdBinWidth: 0.01,
  pdBins: 12,
  baseColour: "#999999",
  /** Rows in the "Districts adding the most ΔECL" table. */
  topDistricts: 10,
} as const;
