/**
 * Credit layer (ROADMAP 2.3): METHODOLOGY.md §6.1–6.3, PD floor A-22 (v0.6).
 * Property tests P-01, P-02, P-03, P-05, P-06, P-07, P-08 (TESTING.md §3).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BETA, CAPS, GAMMA, LENDING_SEGMENTS, PERILS } from "@/config";
import type { Peril } from "@/config";
import {
  DEFAULT_CREDIT_INPUTS,
  climateLgd,
  climatePd,
  creditLoss,
  pdUplift,
} from "@/engine/credit";
import type {
  CreditExposure,
  CreditInputs,
  LendingSegment,
} from "@/engine/credit";
import { eventPerilScores } from "@/engine/hazard";
import type { PerilScores } from "@/engine/hazard";

const base: CreditExposure = {
  segment: "NBFC_MSME",
  ead_inr: 1_000_000,
  pd_base: 0.02,
  lgd_base: 0.5,
  secured: false,
  collateral_insured: false,
};

const withBeta = (
  segment: LendingSegment,
  beta: Record<Peril, number>,
): CreditInputs => ({
  ...DEFAULT_CREDIT_INPUTS,
  beta: { ...DEFAULT_CREDIT_INPUTS.beta, [segment]: beta },
});

// Arbitraries
const segmentArb = fc.constantFrom(...LENDING_SEGMENTS);
const score = fc.double({ min: 0, max: 100, noNaN: true });
const rate = fc.double({ min: 0, max: 1, noNaN: true });
const scoresArb: fc.Arbitrary<PerilScores> = fc.record(
  { heat: score, rain: score, cyclone: score },
  { requiredKeys: [] },
);
const exposureArb: fc.Arbitrary<CreditExposure> = fc.record({
  segment: segmentArb,
  ead_inr: fc.double({ min: 0, max: 1e10, noNaN: true }),
  pd_base: rate,
  lgd_base: rate,
  secured: fc.boolean(),
  collateral_insured: fc.boolean(),
});

describe("pdUplift (§6.1)", () => {
  it("is 1 + Σ β h", () => {
    const { uplift, capped } = pdUplift("NBFC_2W", {
      heat: 50,
      rain: 20,
      cyclone: 0,
    });
    expect(uplift).toBeCloseTo(1 + 0.6 * 0.5 + 0.5 * 0.2, 12);
    expect(capped).toBe(false);
  });

  it("skips a missing peril instead of treating it as 0 or failing", () => {
    expect(pdUplift("NBFC_MSME", { heat: 50, cyclone: 50 }).uplift).toBeCloseTo(
      1 + 0.8 * 0.5 + 0.9 * 0.5,
      12,
    );
  });

  it("caps at U_MAX (A-03)", () => {
    expect(
      pdUplift("NBFC_MSME", { heat: 100, rain: 100, cyclone: 100 }),
    ).toEqual({
      uplift: CAPS.upliftMax,
      capped: true,
    });
  });

  it("rejects negative or non-finite β and out-of-range scores", () => {
    const neg = withBeta("NBFC_MSME", { heat: -0.1, rain: 0, cyclone: 0 });
    expect(() => pdUplift("NBFC_MSME", { heat: 10 }, neg)).toThrow(RangeError);
    const nan = withBeta("NBFC_MSME", {
      heat: Number.NaN,
      rain: 0,
      cyclone: 0,
    });
    expect(() => pdUplift("NBFC_MSME", {}, nan)).toThrow(RangeError);
    expect(() => pdUplift("NBFC_MSME", { heat: 101 })).toThrow(RangeError);
  });

  it("uses edited β (assumptions flow through)", () => {
    const edited = withBeta("NBFC_MSME", { heat: 0, rain: 0, cyclone: 2 });
    expect(pdUplift("NBFC_MSME", { cyclone: 50 }, edited).uplift).toBe(2);
  });
});

describe("climatePd (§6.1, floor A-22)", () => {
  it("multiplies below the cap", () => {
    expect(climatePd(0.02, 1.5)).toEqual({ pd: 0.03, capped: false });
  });

  it("caps at PD_CAP", () => {
    expect(climatePd(0.4, 3)).toEqual({ pd: CAPS.pdCap, capped: true });
  });

  it.each([0.995, 1])("never goes below a base PD above the cap (%d)", (pd) => {
    expect(climatePd(pd, 1)).toEqual({ pd, capped: true });
    expect(climatePd(pd, 2.5)).toEqual({ pd, capped: true });
  });

  it("rejects a base PD outside [0, 1] and an uplift below 1", () => {
    expect(() => climatePd(-0.01, 1)).toThrow(RangeError);
    expect(() => climatePd(1.01, 1)).toThrow(RangeError);
    expect(() => climatePd(0.1, 0.9)).toThrow(RangeError);
    expect(() => climatePd(0.1, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("climateLgd (§6.2)", () => {
  const homeLoan = {
    segment: "HFC_HOME" as const,
    lgd_base: 0.25,
    secured: true,
    collateral_insured: false,
  };

  it("adds γ h for rain and cyclone only, never heat", () => {
    expect(
      climateLgd(homeLoan, { heat: 100, rain: 50, cyclone: 50 }),
    ).toBeCloseTo(0.25 + 0.08 * 0.5 + 0.12 * 0.5, 12);
    expect(climateLgd(homeLoan, { heat: 100 })).toBe(0.25);
  });

  it("halves the haircut for insured collateral (A-10)", () => {
    expect(
      climateLgd({ ...homeLoan, collateral_insured: true }, { rain: 100 }),
    ).toBeCloseTo(0.25 + 0.08 * CAPS.insuredCollateralFactor, 12);
  });

  it("caps at 1", () => {
    expect(
      climateLgd({ ...homeLoan, lgd_base: 0.95 }, { rain: 100, cyclone: 100 }),
    ).toBe(1);
  });

  it("leaves unsecured loans and segments without γ at LGD_base", () => {
    expect(climateLgd({ ...homeLoan, secured: false }, { cyclone: 100 })).toBe(
      0.25,
    );
    expect(
      climateLgd({ ...homeLoan, segment: "NBFC_MSME" }, { cyclone: 100 }),
    ).toBe(0.25);
    expect(Object.keys(GAMMA).sort()).toEqual(["HFC_HOME", "NBFC_2W"]);
  });

  it("rejects LGD outside [0, 1] and negative γ", () => {
    expect(() => climateLgd({ ...homeLoan, lgd_base: 1.2 }, {})).toThrow(
      RangeError,
    );
    const neg: CreditInputs = {
      ...DEFAULT_CREDIT_INPUTS,
      gamma: { HFC_HOME: { rain: -0.1, cyclone: 0 } },
    };
    expect(() => climateLgd(homeLoan, { rain: 10 }, neg)).toThrow(RangeError);
  });
});

describe("creditLoss (§6.3)", () => {
  it("returns ECL base, climate and the overlay", () => {
    const r = creditLoss(base, { heat: 50, rain: 0, cyclone: 0 });
    const pd = 0.02 * (1 + 0.8 * 0.5);
    expect(r.pdClimate).toBeCloseTo(pd, 12);
    expect(r.eclBase).toBeCloseTo(0.02 * 0.5 * 1_000_000, 6);
    expect(r.eclClimate).toBeCloseTo(pd * 0.5 * 1_000_000, 6);
    expect(r.deltaEcl).toBeCloseTo((pd - 0.02) * 0.5 * 1_000_000, 6);
    expect(r).toMatchObject({
      partial: false,
      missing: [],
      upliftCapped: false,
    });
  });

  it("flags a missing peril the segment is sensitive to (§6.1)", () => {
    const r = creditLoss(base, { heat: 50, cyclone: 50 });
    expect(r).toMatchObject({ partial: true, missing: ["rain"] });
  });

  it("does not flag a missing peril with zero β and γ", () => {
    const inputs = withBeta("NBFC_MSME", { heat: 0.8, rain: 0, cyclone: 0.9 });
    expect(creditLoss(base, { heat: 50, cyclone: 50 }, inputs).partial).toBe(
      false,
    );
  });

  it("flags a missing peril through γ for secured loans", () => {
    const inputs = withBeta("HFC_HOME", { heat: 0.1, rain: 0, cyclone: 0.4 });
    const loan: CreditExposure = {
      ...base,
      segment: "HFC_HOME",
      secured: true,
    };
    expect(creditLoss(loan, { heat: 10, cyclone: 10 }, inputs).missing).toEqual(
      ["rain"],
    );
    expect(
      creditLoss({ ...loan, secured: false }, { heat: 10, cyclone: 10 }, inputs)
        .missing,
    ).toEqual([]);
  });

  it("keeps ΔECL at 0 for a base PD of 1 (A-22)", () => {
    const r = creditLoss(
      { ...base, pd_base: 1 },
      { heat: 100, rain: 100, cyclone: 100 },
    );
    expect(r.pdClimate).toBe(1);
    expect(r.deltaEcl).toBe(0);
  });

  it("rejects negative or non-finite EAD", () => {
    expect(() => creditLoss({ ...base, ead_inr: -1 }, {})).toThrow(RangeError);
    expect(() => creditLoss({ ...base, ead_inr: Number.NaN }, {})).toThrow(
      RangeError,
    );
  });

  it("matches the config β table for every lending segment", () => {
    for (const s of LENDING_SEGMENTS) {
      for (const p of PERILS) {
        const scores = { [p]: 100 } as PerilScores;
        expect(pdUplift(s, scores).uplift).toBeCloseTo(
          Math.min(CAPS.upliftMax, 1 + BETA[s][p]),
          12,
        );
      }
    }
  });
});

describe("credit properties (TESTING.md §3)", () => {
  it("P-01 PD_climate is non-decreasing in every H_p", () => {
    fc.assert(
      fc.property(
        exposureArb,
        scoresArb,
        fc.constantFrom(...PERILS),
        score,
        (e, s, p, bump) => {
          const lower = creditLoss(e, s).pdClimate;
          const higherScore = Math.max(s[p] ?? 0, bump);
          const higher = creditLoss(e, { ...s, [p]: higherScore }).pdClimate;
          // An absent peril adds nothing, so giving it any score cannot lower PD either.
          expect(higher).toBeGreaterThanOrEqual(lower);
        },
      ),
    );
  });

  it("P-01 PD_climate is non-decreasing in every β_p", () => {
    fc.assert(
      fc.property(
        exposureArb,
        scoresArb,
        fc.constantFrom(...PERILS),
        fc.double({ min: 0, max: 2, noNaN: true }),
        (e, s, p, extra) => {
          const beta = DEFAULT_CREDIT_INPUTS.beta[e.segment];
          const bumped = withBeta(e.segment, { ...beta, [p]: beta[p] + extra });
          expect(creditLoss(e, s, bumped).pdClimate).toBeGreaterThanOrEqual(
            creditLoss(e, s).pdClimate,
          );
        },
      ),
    );
  });

  it("P-02 PD_climate ≤ max(0.99, PD_base) and 0 ≤ LGD_climate ≤ 1", () => {
    fc.assert(
      fc.property(exposureArb, scoresArb, (e, s) => {
        const r = creditLoss(e, s);
        expect(r.pdClimate).toBeGreaterThanOrEqual(0);
        expect(r.pdClimate).toBeLessThanOrEqual(
          Math.max(CAPS.pdCap, e.pd_base),
        );
        expect(r.lgdClimate).toBeGreaterThanOrEqual(0);
        expect(r.lgdClimate).toBeLessThanOrEqual(1);
      }),
    );
  });

  it("P-03 ΔECL ≥ 0 for every loan", () => {
    fc.assert(
      fc.property(exposureArb, scoresArb, (e, s) => {
        expect(creditLoss(e, s).deltaEcl).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it("P-05 deterministic", () => {
    fc.assert(
      fc.property(exposureArb, scoresArb, (e, s) => {
        expect(creditLoss(e, s)).toEqual(creditLoss(e, s));
      }),
    );
  });

  it("P-06 scaling EAD by k scales every ECL figure by k", () => {
    fc.assert(
      fc.property(
        exposureArb,
        scoresArb,
        fc.double({ min: 0, max: 1000, noNaN: true }),
        (e, s, k) => {
          const r = creditLoss(e, s);
          const scaled = creditLoss({ ...e, ead_inr: e.ead_inr * k }, s);
          // ΔECL is a difference, so its rounding error scales with ECL_climate, not ΔECL.
          const tol = 1e-9 * Math.max(1, r.eclClimate * k);
          for (const key of ["eclBase", "eclClimate", "deltaEcl"] as const) {
            expect(Math.abs(scaled[key] - r[key] * k)).toBeLessThanOrEqual(tol);
          }
        },
      ),
    );
  });

  it("P-07 unsecured loans keep LGD_base", () => {
    fc.assert(
      fc.property(exposureArb, scoresArb, (e, s) => {
        expect(creditLoss({ ...e, secured: false }, s).lgdClimate).toBe(
          e.lgd_base,
        );
      }),
    );
  });

  it("P-08 event mode: outside the footprint ΔECL = 0", () => {
    fc.assert(
      fc.property(
        exposureArb,
        fc.constantFrom(...PERILS),
        score,
        (e, peril, intensity) => {
          const scores = eventPerilScores("OUT", {
            peril,
            intensity,
            footprint: ["IN"],
          });
          expect(creditLoss(e, scores).deltaEcl).toBe(0);
        },
      ),
    );
  });
});
