import type { SegmentCode } from "@/config/segments";

/** One crore in rupees. Business-case money is stored in rupees. */
export const RUPEES_PER_CRORE = 10_000_000;

/**
 * PD sensitivity β. METHODOLOGY.md §6.1, assumption A-01.
 * Insurance segments have no β in the methodology.
 */
export const BETA = {
  NBFC_MSME: { heat: 0.8, rain: 0.6, cyclone: 0.9 },
  NBFC_2W: { heat: 0.6, rain: 0.5, cyclone: 0.6 },
  NBFC_CONSUMER: { heat: 0.3, rain: 0.3, cyclone: 0.4 },
  HFC_HOME: { heat: 0.1, rain: 0.3, cyclone: 0.4 },
} as const;

/** LGD haircut γ for secured lending. METHODOLOGY.md §6.2, assumption A-02. */
export const GAMMA = {
  HFC_HOME: { rain: 0.08, cyclone: 0.12 },
  NBFC_2W: { rain: 0.05, cyclone: 0.05 },
} as const;

/** Caps and the insured-collateral factor. METHODOLOGY.md §6.1–6.2, A-03 and A-10. */
export const CAPS = {
  upliftMax: 3,
  pdCap: 0.99,
  lgdCap: 1,
  insuredCollateralFactor: 0.5,
  uninsuredCollateralFactor: 1,
  pdHorizonMonths: 12,
} as const;

/**
 * Damage ratios as decimals. METHODOLOGY.md §6.4 prints these as percents
 * (8% is 0.08). Heat is 0. Intensity below Amber is 0. Assumption A-04.
 */
export const DAMAGE_RATIOS = {
  GI_MOTOR: {
    heat: { amber: 0, red: 0 },
    rain: { amber: 0.005, red: 0.02 },
    cyclone: { amber: 0.01, red: 0.04 },
  },
  GI_PROPERTY: {
    heat: { amber: 0, red: 0 },
    rain: { amber: 0.01, red: 0.03 },
    cyclone: { amber: 0.02, red: 0.08 },
  },
} as const satisfies Record<
  Extract<SegmentCode, "GI_MOTOR" | "GI_PROPERTY">,
  Record<"heat" | "rain" | "cyclone", { amber: number; red: number }>
>;

export const DAMAGE_RATIO_BELOW_AMBER = 0;

/** Annual event frequency scalars. METHODOLOGY.md §6.4, assumption A-05. */
export const FREQUENCY_SCALARS = {
  rain: 0.1,
  cyclone: 0.05,
} as const;

/**
 * Business-case defaults. METHODOLOGY.md §13.
 * Shares and rates are decimals: 20% is 0.2, 0.5 pp is 0.005, 12% is 0.12.
 */
export const BUSINESS_CASE_DEFAULTS = {
  preventableShare: 0.2,
  lossRatioImprovement: 0.005,
  costOfCapital: 0.12,
  referenceRecall: 0.75,
  preventableShareCap: 0.5,
  caseMultipliers: { conservative: 0.5, base: 1, optimistic: 1.5 },
  greenGrowthEnabled: false,
  leversEnabled: {
    creditLossAvoided: true,
    lossRatioImprovement: true,
    provisioningPrecision: true,
    reportingEfficiency: true,
    greenGrowth: false,
  },
} as const;

/**
 * Worked example R-01, in rupees. METHODOLOGY.md §13.4 states crore.
 * 0.002 crore per team-day is 20,000 rupees.
 */
export const BUSINESS_CASE_EXAMPLE = {
  climateCreditCostInr: 200_000_000,
  exposedPremiumInr: 5_000_000_000,
  capitalFreedInr: 300_000_000,
  /** CapitalFreed 30 = max(0, buffer 50 − ΔECL 20) crore (§13.1 B3). */
  currentBlanketBufferInr: 500_000_000,
  consultantSavedInr: 3_000_000,
  teamDaysSaved: 50,
  loadedDayCostInr: 20_000,
  oneTimeCostInr: 5_000_000,
  annualRunCostInr: 2_000_000,
} as const;
