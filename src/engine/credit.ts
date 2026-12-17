/**
 * Layers 3–4, lending: METHODOLOGY.md §6.1 (PD uplift), §6.2 (LGD uplift), §6.3 (ECL, ΔECL).
 * ROADMAP 2.3. Pure: no React, DOM, fetch, Date.now or randomness.
 *
 * Money is in rupees, rates are decimals in [0, 1]. Hazard comes in as 0–100 scores
 * (`PerilScores`); a peril absent from the scores (approved exclusion, ADR-023) has no term in
 * the sums and the result is flagged `partial`. Event mode passes `eventPerilScores`, which
 * covers every peril.
 */
import { CAPS, GAMMA, BETA, LENDING_SEGMENTS, PERILS } from "@/config";
import type { Peril } from "@/config";
import { hazardFactors } from "@/engine/hazard";
import type { PerilScores, PerilWeights } from "@/engine/hazard";

export type LendingSegment = (typeof LENDING_SEGMENTS)[number];

/** Perils that move collateral value (§6.2). */
export const LGD_PERILS = [
  "rain",
  "cyclone",
] as const satisfies readonly Peril[];
type LgdPeril = (typeof LGD_PERILS)[number];

/** β, γ and the caps: the editable credit assumptions (A-01, A-02, A-03, A-10). */
export type CreditInputs = {
  beta: Readonly<Record<LendingSegment, PerilWeights>>;
  gamma: Readonly<
    Partial<Record<LendingSegment, Readonly<Record<LgdPeril, number>>>>
  >;
  caps: {
    upliftMax: number;
    pdCap: number;
    lgdCap: number;
    insuredCollateralFactor: number;
    uninsuredCollateralFactor: number;
  };
};

export const DEFAULT_CREDIT_INPUTS: CreditInputs = {
  beta: BETA,
  gamma: GAMMA,
  caps: CAPS,
};

/** One loan, or one aggregated district × segment row (§5). */
export type CreditExposure = {
  segment: LendingSegment;
  ead_inr: number;
  pd_base: number;
  lgd_base: number;
  secured: boolean;
  collateral_insured: boolean;
};

export type CreditResult = {
  /** U = min(U_MAX, 1 + Σ β h). */
  uplift: number;
  /** True when U hit U_MAX (A-03). */
  upliftCapped: boolean;
  pdClimate: number;
  /** True when PD_base × U was above PD_CAP. */
  pdCapped: boolean;
  lgdClimate: number;
  eclBase: number;
  eclClimate: number;
  /** ECL_climate − ECL_base, the climate overlay; always ≥ 0. */
  deltaEcl: number;
  /** True when a peril the segment is sensitive to has no data (§6.1). */
  partial: boolean;
  missing: Peril[];
};

/** U = min(U_MAX, 1 + Σ_p β_p,seg × h_p) over the perils with data (§6.1). */
export function pdUplift(
  segment: LendingSegment,
  scores: PerilScores,
  inputs: CreditInputs = DEFAULT_CREDIT_INPUTS,
): { uplift: number; capped: boolean } {
  const beta = inputs.beta[segment];
  const h = hazardFactors(scores);
  let raw = 1;
  for (const peril of PERILS) {
    assertNonNegative(beta[peril], `β ${segment} ${peril}`);
    const factor = h[peril];
    if (factor !== undefined) raw += beta[peril] * factor;
  }
  const max = inputs.caps.upliftMax;
  return raw > max
    ? { uplift: max, capped: true }
    : { uplift: raw, capped: false };
}

/**
 * PD_climate = max(PD_base, min(PD_CAP, PD_base × U)) (§6.1, A-22, v0.6). The floor keeps the
 * climate PD from falling below a base PD that is already above the cap, so ΔECL ≥ 0.
 */
export function climatePd(
  pdBase: number,
  uplift: number,
  inputs: CreditInputs = DEFAULT_CREDIT_INPUTS,
): { pd: number; capped: boolean } {
  assertRate(pdBase, "pd_base");
  if (!Number.isFinite(uplift) || uplift < 1) {
    throw new RangeError("uplift must be a finite number ≥ 1");
  }
  const scaled = pdBase * uplift;
  const cap = inputs.caps.pdCap;
  if (scaled <= cap) return { pd: scaled, capped: false };
  return { pd: Math.max(pdBase, cap), capped: true };
}

/**
 * LGD_climate = min(1, LGD_base + Σ_{rain, cyclone} γ_p,seg × h_p × k_ins) for secured loans
 * in a segment with γ (§6.2); otherwise LGD_base (P-07). k_ins = 0.5 insured, 1 not (A-10).
 */
export function climateLgd(
  exposure: Pick<
    CreditExposure,
    "segment" | "lgd_base" | "secured" | "collateral_insured"
  >,
  scores: PerilScores,
  inputs: CreditInputs = DEFAULT_CREDIT_INPUTS,
): number {
  assertRate(exposure.lgd_base, "lgd_base");
  const gamma = inputs.gamma[exposure.segment];
  if (!exposure.secured || gamma === undefined) return exposure.lgd_base;
  const k = exposure.collateral_insured
    ? inputs.caps.insuredCollateralFactor
    : inputs.caps.uninsuredCollateralFactor;
  const h = hazardFactors(scores);
  let lgd = exposure.lgd_base;
  for (const peril of LGD_PERILS) {
    assertNonNegative(gamma[peril], `γ ${exposure.segment} ${peril}`);
    const factor = h[peril];
    if (factor !== undefined) lgd += gamma[peril] * factor * k;
  }
  return Math.min(inputs.caps.lgdCap, lgd);
}

/** PD, LGD, ECL and ΔECL of one exposure under the given hazard (§6.1–6.3). */
export function creditLoss(
  exposure: CreditExposure,
  scores: PerilScores,
  inputs: CreditInputs = DEFAULT_CREDIT_INPUTS,
): CreditResult {
  const ead = exposure.ead_inr;
  if (!Number.isFinite(ead) || ead < 0) {
    throw new RangeError("ead_inr must be a finite number ≥ 0");
  }
  const { uplift, capped: upliftCapped } = pdUplift(
    exposure.segment,
    scores,
    inputs,
  );
  const { pd: pdClimate, capped: pdCapped } = climatePd(
    exposure.pd_base,
    uplift,
    inputs,
  );
  const lgdClimate = climateLgd(exposure, scores, inputs);
  const eclBase = exposure.pd_base * exposure.lgd_base * ead;
  const eclClimate = pdClimate * lgdClimate * ead;
  const missing = missingPerils(exposure, scores, inputs);
  return {
    uplift,
    upliftCapped,
    pdClimate,
    pdCapped,
    lgdClimate,
    eclBase,
    eclClimate,
    deltaEcl: eclClimate - eclBase,
    partial: missing.length > 0,
    missing,
  };
}

/** Perils with a positive β (or γ, for secured loans) but no score for the district. */
function missingPerils(
  exposure: CreditExposure,
  scores: PerilScores,
  inputs: CreditInputs,
): Peril[] {
  const beta = inputs.beta[exposure.segment];
  const gamma = exposure.secured ? inputs.gamma[exposure.segment] : undefined;
  return PERILS.filter((peril) => {
    if (scores[peril] !== undefined) return false;
    const g = gamma !== undefined && peril !== "heat" ? gamma[peril] : 0;
    return beta[peril] > 0 || g > 0;
  });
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
