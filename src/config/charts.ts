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
