/**
 * Explain (ROADMAP 2.6): METHODOLOGY.md §3.4 peril contribution, A-25 (v0.8). Property P-10.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LENDING_SEGMENTS, PERILS, SEGMENTS } from "@/config";
import type { SegmentCode } from "@/config";
import { districtScores } from "@/engine/aggregate";
import type { ExposureResult } from "@/engine/aggregate";
import {
  combineDrivers,
  explainByDistrict,
  perilContributions,
} from "@/engine/explain";
import type { ExplainRow } from "@/engine/explain";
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
  it("P-10 points add up to the composite score and shares to 1", () => {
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

  it("P-10 lists drivers largest first", () => {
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

const explainRow = (
  district_code: string,
  exposure: number,
  segment: SegmentCode,
  scores: PerilScores,
): ExplainRow => ({
  district_code,
  exposure,
  explanation: perilContributions(scores, segmentHazardWeights(segment)),
});

describe("combineDrivers (district drivers, A-25)", () => {
  it("weights each segment's points by exposure", () => {
    // MSME CRS 46.09 (rain 20.87, heat 17.39, cyclone 7.83) on 300; HFC_HOME on 100.
    const msme = explainRow("D1", 300, "NBFC_MSME", {
      heat: 50,
      rain: 80,
      cyclone: 20,
    });
    const home = explainRow("D1", 100, "HFC_HOME", {
      heat: 10,
      rain: 90,
      cyclone: 70,
    });
    const out = combineDrivers([msme, home])!;
    for (const d of out.drivers) {
      const a = msme.explanation.drivers.find(
        (x) => x.peril === d.peril,
      )!.points;
      const b = home.explanation.drivers.find(
        (x) => x.peril === d.peril,
      )!.points;
      expect(d.points).toBeCloseTo((300 * a + 100 * b) / 400, 9);
    }
    expect(out.score).toBeCloseTo(
      (300 * msme.explanation.score! + 100 * home.explanation.score!) / 400,
      9,
    );
  });

  it("keeps a peril that only some rows have and flags partial", () => {
    const out = combineDrivers([
      explainRow("D1", 100, "NBFC_2W", { heat: 60 }),
      explainRow("D1", 100, "NBFC_2W", { heat: 60, cyclone: 40 }),
    ])!;
    expect(out.drivers.map((d) => d.peril)).toEqual(["heat", "cyclone"]);
    expect(out.partial).toBe(true);
    expect(out.missing).toEqual(["rain"]);
  });

  it("leaves out unscored and zero-exposure rows; null when nothing is scored", () => {
    const scored = explainRow("D1", 50, "NBFC_MSME", { heat: 80 });
    const out = combineDrivers([
      scored,
      explainRow("D1", 500, "NBFC_MSME", {}),
      explainRow("D1", 0, "NBFC_MSME", { rain: 100 }),
    ])!;
    expect(out.drivers).toEqual(scored.explanation.drivers);
    expect(combineDrivers([explainRow("D1", 10, "HFC_HOME", {})])).toBeNull();
    expect(combineDrivers([])).toBeNull();
  });

  it("rejects negative or non-finite exposure", () => {
    expect(() =>
      combineDrivers([explainRow("D1", -1, "HFC_HOME", { heat: 1 })]),
    ).toThrow(RangeError);
    expect(() =>
      combineDrivers([explainRow("D1", Number.NaN, "HFC_HOME", { heat: 1 })]),
    ).toThrow(RangeError);
  });
});

describe("explainByDistrict", () => {
  it("keys drivers by district, in code order, skipping districts with nothing scored", () => {
    const out = explainByDistrict([
      explainRow("D2", 10, "NBFC_MSME", { rain: 90 }),
      explainRow("D1", 10, "GI_MOTOR", { cyclone: 80, rain: 20 }),
      explainRow("D3", 10, "HFC_HOME", {}),
    ]);
    expect(Object.keys(out)).toEqual(["D1", "D2"]);
    expect(out.D2).toEqual([{ peril: "rain", points: 90, share: 1 }]);
    expect(out.D1!.map((d) => d.peril)).toEqual(["cyclone", "rain"]);
  });
});

describe("district drivers properties", () => {
  const districtArb = fc.constantFrom("D1", "D2", "D3");
  const rowArb = fc.record({
    district_code: districtArb,
    // 0, or at least one paisa: subnormal exposures (≈ 5e-324) underflow exposure × points to 0.
    exposure: fc.oneof(
      fc.constant(0),
      fc.double({ min: 0.01, max: 1e9, noNaN: true }),
    ),
    segment: segmentArb,
    scores: scoresArb,
  });

  it("P-10 district points add up to the group district score (A-23)", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 20 }), (raw) => {
        const rows = raw.map((r) =>
          explainRow(r.district_code, r.exposure, r.segment, r.scores),
        );
        const results: ExposureResult[] = rows.map((r) => ({
          entity: "NBFC",
          segment: "NBFC_MSME",
          district_code: r.district_code,
          exposure: r.exposure,
          crs: r.explanation.score,
          eclBase: 0,
          eclClimate: 0,
          deltaEcl: 0,
          insuranceLoss: 0,
          partial: r.explanation.partial,
        }));
        const scores = districtScores(results);
        const explain = explainByDistrict(rows);
        for (const [code, drivers] of Object.entries(explain)) {
          const sum = drivers.reduce((s, d) => s + d.points, 0);
          expect(sum).toBeCloseTo(scores.get(code)!, 6);
        }
        for (const code of scores.keys()) {
          if (
            results.some(
              (r) =>
                r.district_code === code && r.exposure > 0 && r.crs !== null,
            )
          ) {
            expect(explain[code]).toBeDefined();
          }
        }
      }),
    );
  });
});
