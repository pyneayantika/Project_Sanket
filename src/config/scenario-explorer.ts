/**
 * Scenario Explorer display settings (PRD M6, ROADMAP 5.1, ADR-075). Display choices only:
 * the scores and losses come from the engine (METHODOLOGY §4, §6.5). Changes are in score
 * points (0–100 scale) of the group district score (A-23).
 */
import type { Horizon, Scenario } from "@/config/dimensions";

export const SCENARIO_EXPLORER = {
  /** The comparison the page opens on when the header is on Baseline (PO, 5.1). */
  defaultCompare: { horizon: "2050", scenario: "hothouse" } as {
    horizon: Exclude<Horizon, "baseline">;
    scenario: Scenario;
  },
  /** Rows in the biggest-movers table. */
  moversCount: 10,
  /**
   * Change layer bins, lowest first: a district falls in the first bin whose `below` exceeds its
   * change (the last bin has no bound). Blue for lower, warm for higher (colour-blind safe).
   */
  changeBins: [
    { key: "lower", label: "Lower (below −1)", below: -1, colour: "#0072b2" },
    {
      key: "flat",
      label: "Little change (−1 to +1)",
      below: 1,
      colour: "#d9d9d9",
    },
    { key: "up1", label: "+1 to +5", below: 5, colour: "#f6c28b" },
    { key: "up5", label: "+5 to +10", below: 10, colour: "#e69f00" },
    { key: "up10", label: "Above +10", below: null, colour: "#d55e00" },
  ],
  /** Districts where the group has no exposure (no group district score). */
  noExposureColour: "#f2f2f2",
  /**
   * The dark map (ADR-088, HazardMapScreen): "little change" and "no exposure" become darker so
   * they sit back on the dark ground; the other bins keep their colours.
   */
  dark: { flat: "#7f969e", noExposure: "#1f3d49" },
} as const;

export type ChangeBinKey = (typeof SCENARIO_EXPLORER.changeBins)[number]["key"];
