/**
 * Layers 3–4, insurance: METHODOLOGY.md §6.4 (damage ratios, event claims, chronic AAL).
 * ROADMAP 2.4. Pure: no React, DOM, fetch, Date.now or randomness.
 *
 * Sums insured are in rupees; damage ratios and frequencies are decimals. Every output carries
 * `illustrative: true`: MVP claims are not a catastrophe model (§6.6, TESTING I-04). The
 * climate-shifted exposure view (§6.6, SI in Red districts) comes with ROADMAP 3.4b.
 */
import {
  DAMAGE_RATIO_BELOW_AMBER,
  DAMAGE_RATIOS,
  FREQUENCY_SCALARS,
  INSURANCE_SEGMENTS,
} from "@/config";
import type { Peril } from "@/config";
import { hazardFactors, ragBand } from "@/engine/hazard";
import type { EventSpec, PerilScores } from "@/engine/hazard";

export type InsuranceSegment = (typeof INSURANCE_SEGMENTS)[number];

/** Perils with an annual frequency scalar, i.e. the perils in the AAL sum (§6.4, A-05). */
export const AAL_PERILS = [
  "rain",
  "cyclone",
] as const satisfies readonly Peril[];
type AalPeril = (typeof AAL_PERILS)[number];

/** Damage ratios and frequencies: the editable insurance assumptions (A-04, A-05). */
export type InsuranceInputs = {
  damageRatios: Readonly<
    Record<
      InsuranceSegment,
      Readonly<Record<Peril, Readonly<{ amber: number; red: number }>>>
    >
  >;
  frequency: Readonly<Record<AalPeril, number>>;
};

export const DEFAULT_INSURANCE_INPUTS: InsuranceInputs = {
  damageRatios: DAMAGE_RATIOS,
  frequency: FREQUENCY_SCALARS,
};

/** One policy, or one aggregated district × line row (§5). */
export type InsuranceExposure = {
  segment: InsuranceSegment;
  district_code: string;
  sum_insured_inr: number;
};

export type EventClaimsResult = {
  claims: number;
  damageRatio: number;
  inFootprint: boolean;
  illustrative: true;
};

export type AalResult = {
  aal: number;
  /** True when rain or cyclone has no data for the district. */
  partial: boolean;
  missing: Peril[];
  illustrative: true;
};

/**
 * DR(segment, peril, band(intensity)): Amber for 40–70, Red above 70, 0 below 40 (§6.4).
 * Bands follow the RAG thresholds (§3.4), so 40 and 70 are Amber.
 */
export function damageRatio(
  segment: InsuranceSegment,
  peril: Peril,
  intensity: number,
  inputs: InsuranceInputs = DEFAULT_INSURANCE_INPUTS,
): number {
  const band = ragBand(intensity);
  if (band === "green") return DAMAGE_RATIO_BELOW_AMBER;
  const dr = inputs.damageRatios[segment][peril][band];
  assertRate(dr, `damage ratio ${segment} ${peril} ${band}`);
  return dr;
}

/** Claims_event = SI × DR(seg, peril, band(intensity)) inside the footprint, else 0 (§6.4). */
export function eventClaims(
  exposure: InsuranceExposure,
  event: EventSpec,
  inputs: InsuranceInputs = DEFAULT_INSURANCE_INPUTS,
): EventClaimsResult {
  const si = assertAmount(exposure.sum_insured_inr);
  const dr = damageRatio(
    exposure.segment,
    event.peril,
    event.intensity,
    inputs,
  );
  const inFootprint = event.footprint.includes(exposure.district_code);
  return {
    claims: inFootprint ? si * dr : 0,
    damageRatio: inFootprint ? dr : 0,
    inFootprint,
    illustrative: true,
  };
}

/**
 * AAL = Σ_{rain, cyclone} SI × DR_red(seg, p) × f_p × h_p over the perils with data (§6.4).
 * A missing peril with a positive DR_red and f has no term and flags the result `partial`.
 */
export function annualExpectedLoss(
  exposure: Pick<InsuranceExposure, "segment" | "sum_insured_inr">,
  scores: PerilScores,
  inputs: InsuranceInputs = DEFAULT_INSURANCE_INPUTS,
): AalResult {
  const si = assertAmount(exposure.sum_insured_inr);
  const h = hazardFactors(scores);
  const drs = inputs.damageRatios[exposure.segment];
  let aal = 0;
  const missing: Peril[] = [];
  for (const peril of AAL_PERILS) {
    const dr = drs[peril].red;
    const f = inputs.frequency[peril];
    assertRate(dr, `damage ratio ${exposure.segment} ${peril} red`);
    assertNonNegative(f, `frequency ${peril}`);
    const factor = h[peril];
    if (factor === undefined) {
      if (dr > 0 && f > 0) missing.push(peril);
      continue;
    }
    aal += si * dr * f * factor;
  }
  return { aal, partial: missing.length > 0, missing, illustrative: true };
}

function assertAmount(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError("sum_insured_inr must be a finite number ≥ 0");
  }
  return value;
}

function assertRate(value: number, what: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${what} must be between 0 and 1`);
  }
}

function assertNonNegative(value: number, what: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${what} must be a finite number ≥ 0`);
  }
}

/** Exposure in Red districts today and under the selected horizon and scenario (§6.6). */
export type ShiftedExposure = {
  /** Σ SI (or EAD) of the set, scored or not: the denominator of the % change. */
  total: number;
  /** SI_Red(baseline): exposure whose baseline score is above 70. */
  redBaseline: number;
  /** SI_Red(h, s): exposure whose score for the selected horizon and scenario is above 70. */
  red: number;
  /** ΔSI_Red = SI_Red(h, s) − SI_Red(baseline). */
  delta: number;
  /** ΔSI_Red / Σ SI; null when Σ SI is 0. */
  deltaPct: number | null;
};

/**
 * Climate-shifted exposure (§6.6) from a roll-up: per line, for the insurance book, or for any
 * set of rows (the bands come from `aggregate`). At baseline both sides are the same.
 */
export function climateShiftedExposure(t: {
  exposure: number;
  exposureByBand: Record<"red" | "amber" | "green", number>;
  exposureByBandBaseline: Record<"red" | "amber" | "green", number>;
}): ShiftedExposure {
  const red = t.exposureByBand.red;
  const redBaseline = t.exposureByBandBaseline.red;
  const delta = red - redBaseline;
  return {
    total: t.exposure,
    redBaseline,
    red,
    delta,
    deltaPct: t.exposure > 0 ? delta / t.exposure : null,
  };
}
