/**
 * Explain (ROADMAP 2.6): METHODOLOGY.md §3.4 peril contribution, A-25 (v0.8).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LENDING_SEGMENTS, PERILS, SEGMENTS } from "@/config";
import type { SegmentCode } from "@/config";
import { perilContributions } from "@/engine/explain";
import { compositeScore, segmentHazardWeights } from "@/engine/hazard";
import type { PerilScores } from "@/engine/hazard";

const score = fc.double({ min: 0, max: 100, noNaN: true });
const scoresArb: fc.Arbitrary<PerilScores> = fc.record(
  { heat: score, rain: score, cyclone: score },
  { requiredKeys: [] },
);
const segmentArb = fc.constantFrom(...(Object.keys(SEGMENTS) as SegmentCode[]));

describe("perilContributions (§3.4, A-25)", () => {
  it("worked example: NBFC_MSME, heat 50, rain 80, cyclone 20", () => {
    // β = 0.8, 0.6, 0.9; Σβ = 2.3.
    const out = perilContributions(
      { heat: 50, rain: 80, cyclone: 20 },
      segmentHazardWeights("NBFC_MSME"),
    );
    expect(out.drivers.map((d) => d.peril)).toEqual([
      "rain",
      "heat",
      "cyclone",
    ]);
    expect(out.drivers[0]!.points).toBeCloseTo((0.6 / 2.3) * 80, 9);
    expect(out.drivers[1]!.points).toBeCloseTo((0.8 / 2.3) * 50, 9);
    expect(out.drivers[2]!.points).toBeCloseTo((0.9 / 2.3) * 20, 9);
    expect(out.score).toBeCloseTo(106 / 2.3, 9);
    expect(out.drivers[0]!.share).toBeCloseTo(48 / 106, 9);
    expect(out.partial).toBe(false);
  });

  it("leaves a missing peril out and renormalises over the rest", () => {
    const out = perilContributions(
      { heat: 60, cyclone: 30 },
      segmentHazardWeights("NBFC_MSME"),
    );
    expect(out.drivers.map((d) => d.peril)).toEqual(["heat", "cyclone"]);
    expect(out.drivers[0]!.points).toBeCloseTo((0.8 / 1.7) * 60, 9);
    expect(out.partial).toBe(true);
    expect(out.missing).toEqual(["rain"]);
  });

  it("has no drivers when no peril has data", () => {
    expect(perilContributions({}, segmentHazardWeights("HFC_HOME"))).toEqual({
      score: null,
      drivers: [],
      partial: true,
      missing: [...PERILS],
    });
  });

  it("gives 0 points and 0 share when every weight is 0 (insurance, heat only)", () => {
    const out = perilContributions(
      { heat: 90 },
      segmentHazardWeights("GI_MOTOR"),
    );
    expect(out.score).toBe(0);
    expect(out.drivers).toEqual([{ peril: "heat", points: 0, share: 0 }]);
  });

  it("keeps a zero-weight peril with 0 points (insurance heat)", () => {
    const out = perilContributions(
      { heat: 90, rain: 60, cyclone: 30 },
      segmentHazardWeights("GI_PROPERTY"),
    );
    expect(out.drivers.at(-1)).toEqual({ peril: "heat", points: 0, share: 0 });
  });

  it("breaks ties in peril order", () => {
    const out = perilContributions(
      { heat: 50, rain: 50, cyclone: 50 },
      { heat: 1, rain: 1, cyclone: 1 },
    );
    expect(out.drivers.map((d) => d.peril)).toEqual([
      "heat",
      "rain",
      "cyclone",
    ]);
  });

  it("rejects out-of-range scores and weights like compositeScore", () => {
    const w = segmentHazardWeights("NBFC_2W");
    expect(() => perilContributions({ heat: 101 }, w)).toThrow(RangeError);
    expect(() => perilContributions({ heat: 50 }, { ...w, rain: -1 })).toThrow(
      RangeError,
    );
  });
});

describe("perilContributions properties", () => {
  it("points add up to the composite score and shares to 1", () => {
    fc.assert(
      fc.property(scoresArb, segmentArb, (scores, seg) => {
        const w = segmentHazardWeights(seg);
        const out = perilContributions(scores, w);
        const composite = compositeScore(scores, w);
        expect(out.score).toBe(composite.score);
        if (out.score === null) return;
        const points = out.drivers.reduce((s, d) => s + d.points, 0);
        expect(points).toBeCloseTo(out.score, 9);
        const shares = out.drivers.reduce((s, d) => s + d.share, 0);
        if (points > 0) expect(shares).toBeCloseTo(1, 12);
        for (const d of out.drivers) {
          expect(d.points).toBeGreaterThanOrEqual(0);
          expect(d.share).toBeGreaterThanOrEqual(0);
          expect(d.share).toBeLessThanOrEqual(1);
        }
      }),
    );
  });

  it("lists drivers largest first", () => {
    fc.assert(
      fc.property(scoresArb, segmentArb, (scores, seg) => {
        const { drivers } = perilContributions(
          scores,
          segmentHazardWeights(seg),
        );
        for (let i = 1; i < drivers.length; i++) {
          expect(drivers[i - 1]!.points).toBeGreaterThanOrEqual(
            drivers[i]!.points,
          );
        }
      }),
    );
  });

  it("for lending, shares equal each peril's share of the PD uplift Σ β × h", () => {
    const lending = fc.constantFrom(...LENDING_SEGMENTS);
    fc.assert(
      fc.property(scoresArb, lending, (scores, seg) => {
        const beta = segmentHazardWeights(seg);
        const uplift = PERILS.reduce(
          (s, p) =>
            s + (scores[p] === undefined ? 0 : (beta[p] * scores[p]) / 100),
          0,
        );
        if (uplift === 0) return;
        for (const d of perilContributions(scores, beta).drivers) {
          expect(d.share).toBeCloseTo(
            (beta[d.peril] * scores[d.peril]!) / 100 / uplift,
            9,
          );
        }
      }),
    );
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(scoresArb, segmentArb, (scores, seg) => {
        const w = segmentHazardWeights(seg);
        expect(perilContributions(scores, w)).toEqual(
          perilContributions(scores, w),
        );
      }),
    );
  });
});
