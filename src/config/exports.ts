/**
 * Exports (PRD M11, ROADMAP 4.5, ADR-060). The disclaimer is RULES.md §7, word for word; it is
 * on the footer of every page and every export.
 */
export const DISCLAIMER =
  "Illustrative prototype. Coefficients not validated. Not regulatory, credit or investment advice.";

export const DATA_MODE_LABELS = {
  demo: "DEMO · synthetic data",
  "your-data": "YOUR DATA · processed in your browser only",
} as const;

export const EXPORTS = {
  /** File name stem; the date (YYYY-MM-DD) is appended. */
  fileStem: "sanket",
  /** Hotspots listed on the board summary. */
  boardHotspots: 10,
  /** Districts listed for the event on the board summary. */
  boardEventDistricts: 5,
  /** Excel number formats: crore with two decimals, rates as percentages, scores as integers. */
  formats: { crore: "#,##0.00", percent: "0.0%", score: "0.0" },
} as const;
