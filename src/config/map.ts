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
  /**
   * Event Simulator in the dashboard look (ADR-085, EventSimulatorScreen): footprint in the
   * tab accent, the rest as land; arcs join the selected district to the others hit by the
   * same event (not a money flow); circles sized by event loss for the largest losses.
   */
  eventDark: {
    accent: "#dd9bc4",
    footprintOpacity: 0.42,
    land: "#1f3d49",
    landOpacity: 0.9,
    nodeOutline: "#04151a",
    nodeSelected: "#fbfefb",
    arcOpacity: 0.75,
    /** Circles for the largest losses; the selected district is added if it is not among them. */
    nodeCount: 10,
    /** Circle diameter in pixels: min + span × √(loss / largest loss). */
    nodeMinDiameter: 12,
    nodeDiameterSpan: 20,
    /** Bow of an arc, as a share of the distance between its ends. */
    arcBend: 0.28,
    /** Points along each arc. */
    arcSteps: 24,
    /** Zoom to the footprint; a jump when the reader prefers reduced motion. */
    zoomSeconds: 0.6,
    /** Rows in the "Largest losses" list. */
    listRows: 12,
  },
  /**
   * Overview command map (ADR-087, GroupOverviewScreen): districts shaded by group exposure in
   * the tab accent (not hazard); only group hotspots are Red. Hotspots are grouped by state until
   * a group is chosen, then shown as numbered pins that match the register.
   */
  overviewDark: {
    accent: "#a9b6f7",
    hotspot: "#d55e00",
    hotspotOpacity: 0.85,
    /** Fill opacity = min + span × min(1, gain × √exposure / √largest). */
    exposureOpacityMin: 0.13,
    exposureOpacitySpan: 0.6,
    exposureOpacityGain: 2.4,
    clusterDiameter: 40,
    pinDiameter: 26,
    zoomSeconds: 0.6,
  },
  /** Dark map only: fill opacity rises with the score inside its band. */
  bandOpacity: { min: 0.7, max: 1 },
  /** Exposure circles drawn for the book chosen beside the map. */
  bookBubbleCount: 40,
  /** Largest bubble radius in pixels; area is proportional to sum insured. */
  bubbleMaxRadius: 18,
  bubbleFillOpacity: 0.25,
  /**
   * The circular ripple where a district is clicked (ADR-095): two rings, the second
   * starting `delayMs` after the first, each growing to `sizePx` across over `durationMs`.
   */
  ripple: { durationMs: 900, delayMs: 220, sizePx: 140 },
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
