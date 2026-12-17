/**
 * "Why this score": METHODOLOGY.md §3.4, peril contribution (A-25, v0.8). ROADMAP 2.6.
 * Pure: no React, DOM, fetch, Date.now or randomness.
 *
 * A contribution is a peril's points in the composite climate risk score, c_p = w_p × H_p,
 * so contributions add up to the score. It explains the score, never a rupee split of ΔECL or
 * claims (that is V1). The UI shows it as `EXPLAIN.label`, in points and %.
 */
import { PERILS } from "@/config";
import type { Peril } from "@/config";
import { compositeScore } from "@/engine/hazard";
import type { PerilScores, PerilWeights } from "@/engine/hazard";

/** One peril's part of a score. */
export type Driver = {
  peril: Peril;
  /** Points of the 0–100 score that come from this peril. */
  points: number;
  /** points / Σ points, in [0, 1]; 0 when the score is 0. */
  share: number;
};

export type Explanation = {
  /** Composite score the drivers add up to; null when no peril has data. */
  score: number | null;
  /** Perils with data, largest contribution first, ties in peril order. Missing perils are absent. */
  drivers: Driver[];
  partial: boolean;
  missing: Peril[];
};

/**
 * Contributions to the composite score of one segment in one district (§3.4, A-25):
 * c_p = (w_p / Σ w over perils with data) × H_p. Same weights and validation as `compositeScore`.
 */
export function perilContributions(
  scores: PerilScores,
  weights: PerilWeights,
): Explanation {
  const composite = compositeScore(scores, weights);
  const { partial, missing } = composite;
  if (composite.score === null) {
    return { score: null, drivers: [], partial, missing };
  }
  const available = PERILS.filter((p) => scores[p] !== undefined);
  const total = available.reduce((sum, p) => sum + weights[p], 0);
  const points = available.map((peril) => ({
    peril,
    points: total > 0 ? (weights[peril] / total) * scores[peril]! : 0,
  }));
  return {
    score: composite.score,
    drivers: toDrivers(points),
    partial,
    missing,
  };
}

/** Shares and order: largest first, ties in PERILS order (heat, rain, cyclone). */
function toDrivers(
  points: readonly { peril: Peril; points: number }[],
): Driver[] {
  const sum = points.reduce((s, d) => s + d.points, 0);
  return points
    .map((d) => ({ ...d, share: sum > 0 ? d.points / sum : 0 }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        PERILS.indexOf(a.peril) - PERILS.indexOf(b.peril),
    );
}
