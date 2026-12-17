/**
 * Insurance layer (ROADMAP 2.4): METHODOLOGY.md §6.4. Properties P-05 (deterministic),
 * P-06 analogue (claims and AAL scale with SI), P-08 (outside the footprint claims = 0).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DAMAGE_RATIOS,
  FREQUENCY_SCALARS,
  INSURANCE_SEGMENTS,
  PERILS,
} from "@/config";
import {
  DEFAULT_INSURANCE_INPUTS,
  annualExpectedLoss,
  damageRatio,
  eventClaims,
  climateShiftedExposure,
} from "@/engine/insurance";
import type { InsuranceExposure, InsuranceInputs } from "@/engine/insurance";
import type { PerilScores } from "@/engine/hazard";

const property: InsuranceExposure = {
  segment: "GI_PROPERTY",
  district_code: "D1",
  sum_insured_inr: 1_000_000,
};

const withFrequency = (
  frequency: InsuranceInputs["frequency"],
): InsuranceInputs => ({ ...DEFAULT_INSURANCE_INPUTS, frequency });

describe("damageRatio (§6.4)", () => {
  it.each([
    [0, 0],
    [39.999, 0],
    [40, 0.02],
    [70, 0.02],
    [70.001, 0.08],
    [100, 0.08],
  ])("property cyclone at %d → %d", (intensity, dr) => {
    expect(damageRatio("GI_PROPERTY", "cyclone", intensity)).toBe(dr);
  });

  it("matches the config table for every line, peril and band", () => {
    for (const s of INSURANCE_SEGMENTS) {
      for (const p of PERILS) {
        expect(damageRatio(s, p, 55)).toBe(DAMAGE_RATIOS[s][p].amber);
        expect(damageRatio(s, p, 85)).toBe(DAMAGE_RATIOS[s][p].red);
      }
    }
  });

  it("is 0 for heat (v0.1)", () => {
    expect(damageRatio("GI_MOTOR", "heat", 100)).toBe(0);
    expect(damageRatio("GI_PROPERTY", "heat", 100)).toBe(0);
  });

  it("rejects intensities outside 0–100 and damage ratios outside [0, 1]", () => {
    expect(() => damageRatio("GI_MOTOR", "rain", 101)).toThrow(RangeError);
    expect(() => damageRatio("GI_MOTOR", "rain", -1)).toThrow(RangeError);
    const bad: InsuranceInputs = {
      ...DEFAULT_INSURANCE_INPUTS,
      damageRatios: {
        ...DAMAGE_RATIOS,
        GI_MOTOR: {
          ...DAMAGE_RATIOS.GI_MOTOR,
          rain: { amber: 1.5, red: 0.02 },
        },
      },
    };
    expect(() => damageRatio("GI_MOTOR", "rain", 50, bad)).toThrow(RangeError);
  });
});

describe("eventClaims (§6.4)", () => {
  it("is 0 outside the footprint", () => {
    const r = eventClaims(property, {
      peril: "cyclone",
      intensity: 90,
      footprint: ["D2"],
    });
    expect(r).toEqual({
      claims: 0,
      damageRatio: 0,
      inFootprint: false,
      illustrative: true,
    });
  });

  it("reports the damage ratio used inside the footprint", () => {
    const r = eventClaims(property, {
      peril: "rain",
      intensity: 90,
      footprint: ["D1"],
    });
    expect(r).toMatchObject({ damageRatio: 0.03, inFootprint: true });
    expect(r.claims).toBeCloseTo(30_000, 6);
  });

  it("rejects negative or non-finite sums insured", () => {
    const event = { peril: "rain" as const, intensity: 50, footprint: ["D1"] };
    expect(() =>
      eventClaims({ ...property, sum_insured_inr: -1 }, event),
    ).toThrow(RangeError);
    expect(() =>
      eventClaims({ ...property, sum_insured_inr: Number.NaN }, event),
    ).toThrow(RangeError);
  });
});

describe("annualExpectedLoss (§6.4 chronic)", () => {
  it("is Σ SI × DR_red × f × h over rain and cyclone; heat adds nothing", () => {
    const r = annualExpectedLoss(property, {
      heat: 100,
      rain: 50,
      cyclone: 80,
    });
    const expected = 1_000_000 * (0.03 * 0.1 * 0.5 + 0.08 * 0.05 * 0.8);
    expect(r.aal).toBeCloseTo(expected, 6);
    expect(r).toMatchObject({
      partial: false,
      missing: [],
      illustrative: true,
    });
  });

  it("skips and flags a missing rain or cyclone score; missing heat is not flagged", () => {
    const r = annualExpectedLoss(property, { cyclone: 100 });
    expect(r.aal).toBeCloseTo(1_000_000 * 0.08 * 0.05, 6);
    expect(r).toMatchObject({ partial: true, missing: ["rain"] });
  });

  it("does not flag a missing peril whose frequency is 0", () => {
    const inputs = withFrequency({
      rain: 0,
      cyclone: FREQUENCY_SCALARS.cyclone,
    });
    expect(annualExpectedLoss(property, { cyclone: 50 }, inputs).partial).toBe(
      false,
    );
  });

  it("rejects a negative frequency and out-of-range scores", () => {
    const inputs = withFrequency({ rain: -0.1, cyclone: 0.05 });
    expect(() => annualExpectedLoss(property, {}, inputs)).toThrow(RangeError);
    expect(() => annualExpectedLoss(property, { rain: 120 })).toThrow(
      RangeError,
    );
  });
});

// Properties
const segmentArb = fc.constantFrom(...INSURANCE_SEGMENTS);
const MAX_DR = Math.max(
  ...INSURANCE_SEGMENTS.flatMap((s) =>
    PERILS.flatMap((p) => [DAMAGE_RATIOS[s][p].amber, DAMAGE_RATIOS[s][p].red]),
  ),
);
const score = fc.double({ min: 0, max: 100, noNaN: true });
const scoresArb: fc.Arbitrary<PerilScores> = fc.record(
  { heat: score, rain: score, cyclone: score },
  { requiredKeys: [] },
);
const exposureArb: fc.Arbitrary<InsuranceExposure> = fc.record({
  segment: segmentArb,
  district_code: fc.constantFrom("D1", "D2"),
  sum_insured_inr: fc.double({ min: 0, max: 1e10, noNaN: true }),
});
const eventArb = fc.record({
  peril: fc.constantFrom(...PERILS),
  intensity: score,
  footprint: fc.subarray(["D1", "D2"]),
});

describe("insurance properties", () => {
  it("claims are between 0 and SI × max DR; AAL ≥ 0", () => {
    fc.assert(
      fc.property(exposureArb, eventArb, scoresArb, (e, ev, s) => {
        const c = eventClaims(e, ev).claims;
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(e.sum_insured_inr * MAX_DR + 1e-6);
        expect(annualExpectedLoss(e, s).aal).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it("claims and AAL are non-decreasing in intensity and score", () => {
    fc.assert(
      fc.property(exposureArb, eventArb, score, (e, ev, bump) => {
        const higher = { ...ev, intensity: Math.max(ev.intensity, bump) };
        expect(eventClaims(e, higher).claims).toBeGreaterThanOrEqual(
          eventClaims(e, ev).claims,
        );
        const s = { rain: ev.intensity, cyclone: ev.intensity };
        const sHigh = { rain: higher.intensity, cyclone: higher.intensity };
        expect(annualExpectedLoss(e, sHigh).aal).toBeGreaterThanOrEqual(
          annualExpectedLoss(e, s).aal,
        );
      }),
    );
  });

  it("P-05 deterministic", () => {
    fc.assert(
      fc.property(exposureArb, eventArb, scoresArb, (e, ev, s) => {
        expect(eventClaims(e, ev)).toEqual(eventClaims(e, ev));
        expect(annualExpectedLoss(e, s)).toEqual(annualExpectedLoss(e, s));
      }),
    );
  });

  it("P-06 analogue: scaling SI by k scales claims and AAL by k", () => {
    fc.assert(
      fc.property(
        exposureArb,
        eventArb,
        scoresArb,
        fc.double({ min: 0, max: 1000, noNaN: true }),
        (e, ev, s, k) => {
          const scaled = { ...e, sum_insured_inr: e.sum_insured_inr * k };
          const c = eventClaims(e, ev).claims * k;
          const a = annualExpectedLoss(e, s).aal * k;
          expect(
            Math.abs(eventClaims(scaled, ev).claims - c),
          ).toBeLessThanOrEqual(1e-9 * Math.max(1, c));
          expect(
            Math.abs(annualExpectedLoss(scaled, s).aal - a),
          ).toBeLessThanOrEqual(1e-9 * Math.max(1, a));
        },
      ),
    );
  });

  it("P-08 event mode: outside the footprint claims = 0", () => {
    fc.assert(
      fc.property(exposureArb, eventArb, (e, ev) => {
        const outside = {
          ...ev,
          footprint: ev.footprint.filter((d) => d !== e.district_code),
        };
        expect(eventClaims(e, outside).claims).toBe(0);
      }),
    );
  });
});

describe("climateShiftedExposure (§6.6)", () => {
  const bands = (red: number) => ({ red, amber: 0, green: 0 });
  it("gives SI in Red today and under the scenario, the change and its share of SI", () => {
    expect(
      climateShiftedExposure({
        exposure: 200,
        exposureByBand: bands(80),
        exposureByBandBaseline: bands(30),
      }),
    ).toEqual({
      total: 200,
      redBaseline: 30,
      red: 80,
      delta: 50,
      deltaPct: 0.25,
    });
  });

  it("can fall (a negative change) and has no % for an empty book", () => {
    expect(
      climateShiftedExposure({
        exposure: 100,
        exposureByBand: bands(10),
        exposureByBandBaseline: bands(40),
      }).delta,
    ).toBe(-30);
    expect(
      climateShiftedExposure({
        exposure: 0,
        exposureByBand: bands(0),
        exposureByBandBaseline: bands(0),
      }).deltaPct,
    ).toBeNull();
  });
});
