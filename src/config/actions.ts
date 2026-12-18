/**
 * Suggested actions: METHODOLOGY.md §8 (rule-based, not advice). ROADMAP 4.3, ADR-058.
 * A peril rule fires in a district where that peril's score is Red (> RAG.redAbove) and the group
 * has exposure in one of the rule's segments. The group-hotspot rule fires on a §6.5 group hotspot.
 * The wording of each action is §8's (`Claims_event` written as "illustrative event claims");
 * change it only through §8.
 */
import type { Peril } from "@/config/dimensions";
import type { SegmentCode } from "@/config/segments";

export type ActionRuleId =
  "heat_collections" | "flood_home_loans" | "flood_insurance" | "group_hotspot";

export type PerilActionRule = {
  id: ActionRuleId;
  kind: "peril";
  perils: readonly Peril[];
  segments: readonly SegmentCode[];
  /** The §8 trigger, as shown to the user. */
  trigger: string;
  action: string;
  /** Show the event claims of the matching rows as the reserve basis (§8: "using Claims_event"). */
  reserveFromClaims: boolean;
};

export type HotspotActionRule = {
  id: ActionRuleId;
  kind: "hotspot";
  trigger: string;
  action: string;
};

export type ActionRule = PerilActionRule | HotspotActionRule;

export const SUGGESTED_ACTIONS: readonly ActionRule[] = [
  {
    id: "heat_collections",
    kind: "peril",
    perils: ["heat"],
    segments: ["NBFC_MSME", "NBFC_2W"],
    trigger: "Heat Red in a district with MSME or two-wheeler loans",
    action:
      "Shift field collections to early morning; push digital repayment reminders",
    reserveFromClaims: false,
  },
  {
    id: "flood_home_loans",
    kind: "peril",
    perils: ["rain", "cyclone"],
    segments: ["HFC_HOME"],
    trigger: "Rain or cyclone Red in a district with home loans",
    action:
      "Prepare moratorium / restructuring readiness; flag collateral inspection after event",
    reserveFromClaims: false,
  },
  {
    id: "flood_insurance",
    kind: "peril",
    perils: ["rain", "cyclone"],
    segments: ["GI_MOTOR", "GI_PROPERTY"],
    trigger: "Rain or cyclone Red in a district with insurance policies",
    action:
      "Pre-position surveyors; set initial event reserve using illustrative event claims",
    reserveFromClaims: true,
  },
  {
    id: "group_hotspot",
    kind: "hotspot",
    trigger: "Group hotspot in the footprint",
    action: "Escalate to Group CRO; include in board risk note",
  },
] as const;

/** Shown with every list of suggested actions (METHODOLOGY §8 title). */
export const SUGGESTED_ACTIONS_NOTE =
  "Rule-based suggestions from METHODOLOGY §8, not advice. Decisions stay with your teams.";
