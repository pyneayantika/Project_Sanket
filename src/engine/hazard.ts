/**
 * Layer 1, hazard: METHODOLOGY.md §3.4 (composite score, RAG) and §6.1 (event mode).
 * ROADMAP 2.2. Pure: no React, DOM, fetch, Date.now or randomness.
 *
 * Scores are 0–100 (`H`). A peril missing for a district (approved exclusion, ADR-023) is
 * absent from `PerilScores`, never 0: sums and maxima run over the perils that have data
 * and the result is flagged `partial`.
 */
import {
  BASELINE_SCENARIO,
  BETA,
  DAMAGE_RATIOS,
  HAZARD,
  PERILS,
  RAG,
} from "@/config";
import type { Horizon, Peril, Scenario, SegmentCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";

/** Scores per peril; an absent key means "no reliable data", not 0. */
export type PerilScores = Partial<Record<Peril, number>>;

/** Per-peril weights before renormalisation (β for lending, §3.4). */
export type PerilWeights = Readonly<Record<Peril, number>>;

export type RagBand = "green" | "amber" | "red";

export type CompositeResult = {
  /** 0–100, or null when the district has no peril with data. */
  score: number | null;
  band: RagBand | null;
  /** True when a peril is missing (METHODOLOGY §3.4, `partial_hazard`). */
  partial: boolean;
  missing: Peril[];
};

/** A single event (METHODOLOGY §6.1, PRD M5). */
export type EventSpec = {
  peril: Peril;
  /** Event intensity on the 0–100 hazard scale. */
  intensity: number;
  /** LGD district codes in the footprint. */
  footprint: readonly string[];
};

/** RAG band of a 0–100 score: Green < 40, Amber 40–70, Red > 70 (§3.4). */
export function ragBand(score: number): RagBand {
  assertScore(score, "score");
  if (score > RAG.redAbove) return "red";
  if (score >= RAG.amberMin) return "amber";
  return "green";
}

/** Scores of one district for a horizon and scenario. Baseline ignores the scenario. */
export function districtPerilScores(
  district: DistrictHazard,
  horizon: Horizon,
  scenario: Scenario,
): PerilScores {
  const values =
    horizon === "baseline"
      ? district.scores.baseline[BASELINE_SCENARIO]
      : district.scores[horizon][scenario];
  const out: PerilScores = {};
  for (const peril of PERILS) {
    const value = values[peril];
    if (value !== null) out[peril] = value;
  }
  return out;
}

/**
 * Composite score for a segment: CRS = Σ_p w_p × H_p with w_p = weight_p / Σ_{p∈P_d} weight_p,
 * over the perils P_d that have data (§3.4). If the weights of every available peril are 0
 * the score is 0 (the segment is not sensitive to the perils that have data).
 */
export function compositeScore(
  scores: PerilScores,
  weights: PerilWeights,
): CompositeResult {
  const available = availablePerils(scores);
  for (const peril of PERILS) {
    const w = weights[peril];
    if (!Number.isFinite(w) || w < 0) {
      throw new RangeError(`weight for ${peril} must be a number >= 0`);
    }
  }
  if (available.length === 0) return emptyResult();
  const total = available.reduce((sum, p) => sum + weights[p], 0);
  if (total === 0) return result(0, available);
  const values = available.map((p) => scores[p]!);
  const mean = available.reduce(
    (sum, p) => sum + (weights[p] / total) * scores[p]!,
    0,
  );
  // A weighted mean lies between the smallest and largest value; clamping removes float
  // drift (all perils at 40 would otherwise give 39.999… and fall into Green).
  const score = Math.min(
    Math.max(mean, Math.min(...values)),
    Math.max(...values),
  );
  return result(score, available);
}

/** β by lending segment and damage ratios by insurance line (the editable assumptions). */
export type HazardWeightInputs = {
  beta: Readonly<Record<keyof typeof BETA, PerilWeights>>;
  damageRatios: Readonly<
    Record<keyof typeof DAMAGE_RATIOS, Readonly<Record<Peril, { red: number }>>>
  >;
};

export const DEFAULT_HAZARD_WEIGHT_INPUTS: HazardWeightInputs = {
  beta: BETA,
  damageRatios: DAMAGE_RATIOS,
};

/**
 * Composite weights of a segment (§3.4): β for lending (A-01); for insurance lines, the Red
 * damage ratio of each peril (A-21, v0.5): motor rain 1/3, cyclone 2/3; property rain 3/11,
 * cyclone 8/11; heat 0 (its damage ratio is 0). Renormalised in `compositeScore`.
 */
export function segmentHazardWeights(
  segment: SegmentCode,
  inputs: HazardWeightInputs = DEFAULT_HAZARD_WEIGHT_INPUTS,
): PerilWeights {
  if (segment === "GI_MOTOR" || segment === "GI_PROPERTY") {
    const dr = inputs.damageRatios[segment];
    return { heat: dr.heat.red, rain: dr.rain.red, cyclone: dr.cyclone.red };
  }
  return inputs.beta[segment];
}

/** "All perils" view, no segment: CRS = max_p H_p over the perils with data (§3.4). */
export function allPerilsScore(scores: PerilScores): CompositeResult {
  const available = availablePerils(scores);
  if (available.length === 0) return emptyResult();
  return result(Math.max(...available.map((p) => scores[p]!)), available);
}

/**
 * Event-mode scores (§6.1): a footprint district gets the event intensity for the event's
 * peril and 0 for the others; every other district gets 0 for every peril. The intensity is
 * the user's input for the event, so it applies even where the chronic data excludes that peril.
 */
export function eventPerilScores(
  districtCode: string,
  event: EventSpec,
): Record<Peril, number> {
  assertScore(event.intensity, "event intensity");
  const inFootprint = event.footprint.includes(districtCode);
  const out = { heat: 0, rain: 0, cyclone: 0 } satisfies Record<Peril, number>;
  if (inFootprint) out[event.peril] = event.intensity;
  return out;
}

/** h_p = H_p / 100, the hazard factor used by the PD, LGD and AAL formulas (§6). */
export function hazardFactors(
  scores: PerilScores,
): Partial<Record<Peril, number>> {
  const out: Partial<Record<Peril, number>> = {};
  for (const peril of availablePerils(scores)) {
    out[peril] = scores[peril]! / HAZARD.scoreMax;
  }
  return out;
}

/** District code → hazard record, for lookups by the other engine modules. */
export function indexHazard(
  districts: readonly DistrictHazard[],
): Map<string, DistrictHazard> {
  const index = new Map<string, DistrictHazard>();
  for (const d of districts) {
    if (index.has(d.district_code)) {
      throw new Error(
        `duplicate hazard record for district ${d.district_code}`,
      );
    }
    index.set(d.district_code, d);
  }
  return index;
}

function availablePerils(scores: PerilScores): Peril[] {
  return PERILS.filter((p) => {
    const value = scores[p];
    if (value === undefined) return false;
    assertScore(value, `${p} score`);
    return true;
  });
}

function result(score: number, available: Peril[]): CompositeResult {
  const missing = PERILS.filter((p) => !available.includes(p));
  return { score, band: ragBand(score), partial: missing.length > 0, missing };
}

function emptyResult(): CompositeResult {
  return { score: null, band: null, partial: true, missing: [...PERILS] };
}

function assertScore(value: number, what: string): void {
  if (
    !Number.isFinite(value) ||
    value < HAZARD.scoreMin ||
    value > HAZARD.scoreMax
  ) {
    throw new RangeError(
      `${what} must be between ${HAZARD.scoreMin} and ${HAZARD.scoreMax}`,
    );
  }
}
