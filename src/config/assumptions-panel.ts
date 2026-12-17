/**
 * Assumptions Panel settings (PRD M8, ADR-053): which values can be edited, the range each
 * accepts, and the thresholds shown read-only. The ranges are input checks, not methodology
 * values: they keep every edited value inside what the formulas in METHODOLOGY.md §6 accept.
 */
export const ASSUMPTION_LIMITS = {
  /** β, PD sensitivity per unit of h_p (§6.1, A-01). 5 is well above any default (max 0.9). */
  beta: { min: 0, max: 5, step: 0.05 },
  /** γ, LGD haircut per unit of h_p (§6.2, A-02); LGD is capped at 1 anyway. */
  gamma: { min: 0, max: 1, step: 0.01 },
  /** U_MAX, PD uplift cap (§6.1, A-03); 1 means no uplift. */
  upliftMax: { min: 1, max: 10, step: 0.1 },
  /** k_ins, share of γ kept when collateral is insured (§6.2, A-10). */
  insuredCollateralFactor: { min: 0, max: 1, step: 0.05 },
  /** Damage ratio as a share of sum insured (§6.4, A-04). */
  damageRatio: { min: 0, max: 1, step: 0.005 },
  /** Annual event frequency scalar (§6.4, A-05). */
  frequency: { min: 0, max: 1, step: 0.01 },
} as const;

/** ±50% on every β (PRD M8 sensitivity). */
export const SENSITIVITY = { betaLow: 0.5, betaHigh: 1.5 } as const;

/** Why the thresholds are not editable here (product owner, 2026-12-17). */
export const READ_ONLY_THRESHOLD_NOTES = {
  hazard:
    "Set in the data pipeline when the hazard scores are computed. Changing one means re-running the pipeline, so it cannot be changed in the browser.",
  rag: "Band cut-offs drive every colour, badge, SI in Red, hotspot and damage-ratio band, so they change only through a methodology version (METHODOLOGY §14).",
} as const;
