/**
 * Hazard layer (ROADMAP 2.2): METHODOLOGY.md §3.4 composite score and RAG, §6.1 event mode,
 * A-21 insurance weights (v0.5). Property tests P-01 (monotone) and P-02 (0–100) for scores.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BETA, LENDING_SEGMENTS, PERILS, RAG, SEGMENTS } from "@/config";
import type { Peril, SegmentCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import {
  allPerilsScore,
  compositeScore,
  districtPerilScores,
  eventPerilScores,
  hazardFactors,
  indexHazard,
  ragBand,
  segmentHazardWeights,
} from "@/engine/hazard";
import type { PerilScores } from "@/engine/hazard";

const ALL_SEGMENTS = Object.keys(SEGMENTS) as SegmentCode[];
const crs = (scores: PerilScores, segment: SegmentCode) =>
  compositeScore(scores, segmentHazardWeights(segment));

describe("ragBand (§3.4: Green < 40, Amber 40–70, Red > 70)", () => {
  it.each([
    [0, "green"],
    [39.999, "green"],
    [40, "amber"],
    [55, "amber"],
    [70, "amber"],
    [70.001, "red"],
    [100, "red"],
  ] as const)("%d → %s", (score, band) => {
    expect(ragBand(score)).toBe(band);
  });

  it("follows the configured thresholds", () => {
    expect(ragBand(RAG.amberMin)).toBe("amber");
    expect(ragBand(RAG.redAbove)).toBe("amber");
  });

  it.each([-1, 100.5, Number.NaN, Infinity])("rejects %d", (score) => {
    expect(() => ragBand(score)).toThrow(RangeError);
  });
});

describe("segment weights", () => {
  it("lending segments use β (A-01)", () => {
    for (const segment of LENDING_SEGMENTS) {
      expect(segmentHazardWeights(segment)).toEqual(BETA[segment]);
    }
  });

  it("insurance lines use the Red damage ratios (A-21): heat 0", () => {
    expect(segmentHazardWeights("GI_MOTOR")).toEqual({
      heat: 0,
      rain: 0.02,
      cyclone: 0.04,
    });
    expect(segmentHazardWeights("GI_PROPERTY")).toEqual({
      heat: 0,
      rain: 0.03,
      cyclone: 0.08,
    });
  });

  it("uses edited assumptions when given", () => {
    const beta = { ...BETA, NBFC_MSME: { heat: 1, rain: 0, cyclone: 0 } };
    const weights = segmentHazardWeights("NBFC_MSME", {
      beta,
      damageRatios: {
        GI_MOTOR: {
          heat: { red: 0 },
          rain: { red: 0 },
          cyclone: { red: 0 },
        },
        GI_PROPERTY: {
          heat: { red: 0.1 },
          rain: { red: 0 },
          cyclone: { red: 0 },
        },
      },
    });
    expect(weights).toEqual({ heat: 1, rain: 0, cyclone: 0 });
  });
});

describe("compositeScore (§3.4)", () => {
  it("MSME: β-weighted mean of the peril scores", () => {
    const r = crs({ heat: 50, rain: 20, cyclone: 80 }, "NBFC_MSME");
    // (0.8×50 + 0.6×20 + 0.9×80) / 2.3 = 124 / 2.3
    expect(r.score).toBeCloseTo(124 / 2.3, 9);
    expect(r).toMatchObject({ band: "amber", partial: false, missing: [] });
  });

  it("property: Red-damage-ratio weights, heat ignored", () => {
    const r = crs({ heat: 100, rain: 60, cyclone: 90 }, "GI_PROPERTY");
    // (0.03×60 + 0.08×90) / 0.11 = 9 / 0.11
    expect(r.score).toBeCloseTo(9 / 0.11, 9);
    expect(r.band).toBe("red");
  });

  it("motor: a heat-only district scores 0, not the heat score", () => {
    expect(crs({ heat: 95, rain: 0, cyclone: 0 }, "GI_MOTOR").score).toBe(0);
  });

  it("missing peril: weights renormalised over the perils with data, flagged partial", () => {
    const r = crs({ heat: 50, cyclone: 80 }, "NBFC_MSME");
    // (0.8×50 + 0.9×80) / 1.7
    expect(r.score).toBeCloseTo(112 / 1.7, 9);
    expect(r).toMatchObject({ partial: true, missing: ["rain"] });
  });

  it("missing peril is never read as 0", () => {
    const withGap = crs({ heat: 60, cyclone: 60 }, "HFC_HOME").score;
    const withZero = crs({ heat: 60, rain: 0, cyclone: 60 }, "HFC_HOME").score;
    expect(withGap).toBe(60);
    expect(withZero).toBeLessThan(60);
  });

  it("insurance line with only heat data: weights sum to 0 → score 0, partial", () => {
    expect(crs({ heat: 80 }, "GI_PROPERTY")).toEqual({
      score: 0,
      band: "green",
      partial: true,
      missing: ["rain", "cyclone"],
    });
  });

  it("no peril with data → null score", () => {
    expect(crs({}, "NBFC_2W")).toEqual({
      score: null,
      band: null,
      partial: true,
      missing: ["heat", "rain", "cyclone"],
    });
  });

  it.each([40, 70])(
    "equal scores of %d keep their band for every segment (no float drift)",
    (h) => {
      for (const segment of ALL_SEGMENTS) {
        const r = crs({ heat: h, rain: h, cyclone: h }, segment);
        expect(r.band, segment).toBe("amber");
      }
    },
  );

  it("rejects negative weights and out-of-range scores", () => {
    expect(() =>
      compositeScore({ heat: 10 }, { heat: -1, rain: 0, cyclone: 0 }),
    ).toThrow(RangeError);
    expect(() => crs({ heat: 101 }, "NBFC_MSME")).toThrow(RangeError);
  });
});

describe("allPerilsScore (map 'All perils' view)", () => {
  it("is the max over perils with data", () => {
    expect(allPerilsScore({ heat: 30, rain: 75, cyclone: 10 })).toMatchObject({
      score: 75,
      band: "red",
      partial: false,
    });
    expect(allPerilsScore({ heat: 30, cyclone: 10 })).toMatchObject({
      score: 30,
      partial: true,
      missing: ["rain"],
    });
    expect(allPerilsScore({}).score).toBeNull();
  });
});

describe("property tests", () => {
  const score = fc.double({ min: 0, max: 100, noNaN: true });
  const scores = fc.record(
    { heat: score, rain: score, cyclone: score },
    { requiredKeys: [] },
  );
  const segment = fc.constantFrom(...ALL_SEGMENTS);

  it("P-02: composite lies in [min, max] of the available scores, within 0–100", () => {
    fc.assert(
      fc.property(scores, segment, (s, seg) => {
        const r = crs(s, seg);
        const values = PERILS.flatMap((p) =>
          s[p] === undefined ? [] : [s[p]],
        );
        if (values.length === 0) return r.score === null;
        const total = PERILS.filter((p) => s[p] !== undefined).reduce(
          (sum, p) => sum + segmentHazardWeights(seg)[p],
          0,
        );
        if (total === 0) return r.score === 0;
        return (
          r.score! >= Math.min(...values) &&
          r.score! <= Math.max(...values) &&
          r.band === ragBand(r.score!)
        );
      }),
    );
  });

  it("P-01: composite is non-decreasing in every peril score", () => {
    fc.assert(
      fc.property(
        fc.record({ heat: score, rain: score, cyclone: score }),
        segment,
        fc.constantFrom<Peril>(...PERILS),
        score,
        (s, seg, peril, bump) => {
          const higher = { ...s, [peril]: Math.max(s[peril], bump) };
          return crs(higher, seg).score! >= crs(s, seg).score! - 1e-9;
        },
      ),
    );
  });
});

const district = (overrides: Partial<DistrictHazard> = {}): DistrictHazard => {
  const set = (heat: number, rain: number | null, cyclone: number) => ({
    heat,
    rain,
    cyclone,
  });
  return {
    district_code: "603",
    district_name: "Test",
    state_name: "Test State",
    centroid: [93.8, 7.0],
    scores: {
      baseline: { observed: set(10, null, 40) },
      "2030": {
        orderly: set(11, null, 40),
        delayed: set(12, null, 40),
        hothouse: set(13, null, 40),
      },
      "2050": {
        orderly: set(21, null, 40),
        delayed: set(22, null, 40),
        hothouse: set(23, null, 40),
      },
    },
    raw: {
      heat: { baseline: 1, unit: "days/year" },
      rain: { baseline: null, unit: "days/year" },
      cyclone: { baseline: 0.1, unit: "tracks/year" },
    },
    confidence: "low",
    inherited_from: null,
    on_lgd_master: true,
    exceeds_baseline: { heat: false, rain: false, cyclone: false },
    partial_hazard: true,
    excluded_perils: { rain: "no IMD cell" },
    ...overrides,
  };
};

describe("districtPerilScores", () => {
  it("reads the horizon and scenario; drops excluded (null) perils", () => {
    expect(districtPerilScores(district(), "2050", "hothouse")).toEqual({
      heat: 23,
      cyclone: 40,
    });
    expect(districtPerilScores(district(), "2030", "delayed")).toEqual({
      heat: 12,
      cyclone: 40,
    });
  });

  it("baseline ignores the scenario", () => {
    for (const scenario of ["orderly", "delayed", "hothouse"] as const) {
      expect(districtPerilScores(district(), "baseline", scenario)).toEqual({
        heat: 10,
        cyclone: 40,
      });
    }
  });
});

describe("event mode (§6.1)", () => {
  const event = {
    peril: "cyclone",
    intensity: 85,
    footprint: ["1", "2"],
  } as const;

  it("footprint districts get the intensity for the event peril only", () => {
    expect(eventPerilScores("2", event)).toEqual({
      heat: 0,
      rain: 0,
      cyclone: 85,
    });
  });

  it("districts outside the footprint get 0 for every peril (P-08 input)", () => {
    expect(eventPerilScores("3", event)).toEqual({
      heat: 0,
      rain: 0,
      cyclone: 0,
    });
  });

  it("the intensity applies even to a peril excluded in the chronic data", () => {
    expect(
      eventPerilScores("603", {
        peril: "rain",
        intensity: 55,
        footprint: ["603"],
      }).rain,
    ).toBe(55);
  });

  it("G-01 to G-03 hazard input: intensity 85 → h = 0.85, Red", () => {
    const scores = eventPerilScores("1", event);
    expect(hazardFactors(scores)).toEqual({ heat: 0, rain: 0, cyclone: 0.85 });
    expect(ragBand(scores.cyclone)).toBe("red");
  });

  it.each([-5, 120, Number.NaN])("rejects intensity %d", (intensity) => {
    expect(() => eventPerilScores("1", { ...event, intensity })).toThrow(
      RangeError,
    );
  });
});

describe("hazardFactors and indexHazard", () => {
  it("h_p = H_p / 100 for the perils with data", () => {
    expect(hazardFactors({ heat: 50, cyclone: 85 })).toEqual({
      heat: 0.5,
      cyclone: 0.85,
    });
  });

  it("indexes by district code and rejects duplicates", () => {
    const a = district();
    const b = district({ district_code: "1" });
    expect(indexHazard([a, b]).get("1")).toBe(b);
    expect(() => indexHazard([a, a])).toThrow(/duplicate/);
  });
});
