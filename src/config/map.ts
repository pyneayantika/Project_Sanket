/**
 * Hazard map display settings (PRD M1, ADR-047). Band colours are the Okabe–Ito
 * colour-blind-safe set already used for RAG in globals.css; grey means "no reliable data",
 * never a score of 0.
 */
export const MAP = {
  colours: {
    green: "#009e73",
    amber: "#e69f00",
    red: "#d55e00",
    noData: "#bdbdbd",
    outline: "#ffffff",
    selected: "#1f4b6e",
    notAnalysed: "#eeeeee",
    /** Plain background (no basemap); white so the no-data grey stands out. */
    background: "#ffffff",
    /** GI sum-insured bubbles (3.4b): dark outline, see-through fill over the bands. */
    bubble: "#1f4b6e",
    /** Event Simulator (4.1): districts in the footprint, and the rest. */
    footprint: "#0072b2",
    outsideFootprint: "#e6e6e6",
  },
  /** Dashboard look (ADR-083): lines and grounds for the dark map. Band colours are unchanged. */
  darkColours: {
    outline: "#04151a",
    selected: "#fbfefb",
    notAnalysed: "#1f3d49",
    background: "transparent",
    bubble: "#fbfefb",
  },
  /** Dark map only: fill opacity rises with the score inside its band. */
  bandOpacity: { min: 0.7, max: 1 },
  /** Exposure circles drawn for the book chosen beside the map. */
  bookBubbleCount: 40,
  /** Largest bubble radius in pixels; area is proportional to sum insured. */
  bubbleMaxRadius: 18,
  bubbleFillOpacity: 0.25,
  fillOpacity: 0.85,
  /** India, roughly; the map fits the district outline on load. */
  initialBounds: [
    [6.5, 68],
    [37.5, 97.5],
  ] as [[number, number], [number, number]],
  perilLabels: {
    all: "All perils (max)",
    heat: "Heat",
    rain: "Rain",
    cyclone: "Cyclone",
  },
  /** Shown wherever an excluded peril would be (map, tooltip, legend, table). */
  noDataLabel: (peril: string) => `No reliable ${peril} data`,
  attribution: [
    "Boundaries: Local Government Directory (Ministry of Panchayati Raj) and LGD / Bharatmaps, Government of India, via DataMeet (CC0). The outer boundary follows the official depiction of India.",
    "Hazard: India Meteorological Department gridded rainfall and temperature; World Bank Climate Change Knowledge Portal (ERA5, CMIP6, CC BY-SA 4.0); NOAA IBTrACS (public domain).",
  ],
} as const;
