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
  /** File name stem of the Business Case workbook (ROADMAP 4.5.8). */
  businessCaseFileStem: "sanket-business-case",
  /**
   * Excel number formats: crore with two decimals, rates as percentages, scores with one
   * decimal. `croreExact` keeps small inputs readable (₹20,000 a day is 0.002 crore);
   * `decimal` is for multipliers and months.
   */
  formats: {
    crore: "#,##0.00",
    croreExact: "#,##0.00####",
    percent: "0.0%",
    score: "0.0",
    decimal: "#,##0.00",
  },
} as const;

/**
 * Data sources credited in the footer (RULES §10, SECURITY.md §2, ADR-072): every source the
 * build uses, matching `public/data/manifest.json`. Open-Meteo is added when the V1 forecast
 * goes live; NASA NEX-GDDP is not used (future climate comes from the World Bank CCKP).
 */
export const DATA_ATTRIBUTION = [
  "India Meteorological Department (IMD) gridded rainfall and temperature",
  "World Bank Climate Change Knowledge Portal: Copernicus ERA5 and CMIP6 (CC BY-SA 4.0)",
  "NOAA IBTrACS (public domain)",
  "District boundaries: LGD / Bharatmaps, Government of India, via DataMeet (CC0)",
  "GHSL population 2020, European Commission JRC (CC BY 4.0), for the synthetic demo book",
  "NGFS scenario names (proxies only)",
] as const;
