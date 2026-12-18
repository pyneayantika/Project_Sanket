/**
 * Event Simulator settings (PRD M5, ROADMAP 4.1, ADR-056).
 * Intensity labels: METHODOLOGY.md §6.4, assumption A-28 (display only; losses use the
 * band of `ragBand`, Green < 40, Amber 40–70, Red > 70). Presets: product owner, 2026-12-18.
 */
import type { Peril } from "@/config/dimensions";

/** One row of the §6.4 label table: inclusive `min`..`max` on the 0–100 intensity. */
export type IntensityLabelRow = {
  min: number;
  max: number;
  label: Record<Peril, string>;
};

export const EVENT_INTENSITY_LABELS: readonly IntensityLabelRow[] = [
  {
    min: 0,
    max: 39,
    label: {
      cyclone: "Depression or deep depression",
      rain: "Heavy rain",
      heat: "Hot, below heatwave",
    },
  },
  {
    min: 40,
    max: 55,
    label: {
      cyclone: "Cyclonic storm",
      rain: "Very heavy rain",
      heat: "Heatwave",
    },
  },
  {
    min: 56,
    max: 70,
    label: {
      cyclone: "Severe cyclonic storm",
      rain: "Very heavy rain",
      heat: "Heatwave",
    },
  },
  {
    min: 71,
    max: 85,
    label: {
      cyclone: "Very severe cyclonic storm",
      rain: "Extremely heavy rain",
      heat: "Severe heatwave",
    },
  },
  {
    min: 86,
    max: 100,
    label: {
      cyclone: "Extremely severe or super cyclonic storm",
      rain: "Extremely heavy rain",
      heat: "Severe heatwave",
    },
  },
];

/** Slider: whole numbers; a new draft starts at Red, as in the golden example (§10). */
export const EVENT_INTENSITY = {
  min: 0,
  max: 100,
  step: 1,
  initial: 85,
} as const;

/** A preset footprint: listed LGD codes, or districts of `states` whose baseline score for `peril` is above `minScore`. */
export type EventPresetFootprint =
  | { districtCodes: readonly string[] }
  | { states: readonly string[]; peril: Peril; minScore: number };

export type EventPreset = {
  id: string;
  title: string;
  description: string;
  peril: Peril;
  intensity: number;
  footprint: EventPresetFootprint;
};

export const EVENT_PRESETS: readonly EventPreset[] = [
  {
    id: "odisha_coast_cyclone",
    title: "Odisha coast cyclone",
    description:
      "Very severe cyclonic storm over the 7 coastal districts of Odisha (intensity as in the worked example, METHODOLOGY §10).",
    peril: "cyclone",
    intensity: 85,
    // Baleshwar, Bhadrak, Ganjam, Jagatsinghapur, Kendrapada, Khordha, Puri (as SYNTHETIC_PORTFOLIO's odisha_coast)
    footprint: {
      districtCodes: ["346", "348", "354", "355", "360", "362", "369"],
    },
  },
  {
    id: "chennai_urban_flood",
    title: "Chennai urban flood",
    description:
      "Extremely heavy rain over Chennai and its neighbours, the districts hit in December 2023.",
    peril: "rain",
    intensity: 80,
    // Chennai, Thiruvallur, Kancheepuram, Chengalpattu
    footprint: { districtCodes: ["568", "589", "574", "730"] },
  },
  {
    id: "north_india_heatwave",
    title: "North India heatwave",
    description:
      "Severe heatwave over the hottest districts of the north-west: baseline heat score above 70 in Uttar Pradesh, Rajasthan, Haryana, Delhi and Punjab.",
    peril: "heat",
    intensity: 80,
    footprint: {
      states: ["Uttar Pradesh", "Rajasthan", "Haryana", "Delhi", "Punjab"],
      peril: "heat",
      minScore: 70,
    },
  },
];

/** Saved events and comparison (PRD M5, ROADMAP 4.4, ADR-059): kept in memory, at most 3. */
export const EVENT_COMPARE = {
  maxSaved: 3,
} as const;
