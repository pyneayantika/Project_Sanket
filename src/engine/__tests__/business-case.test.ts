/** Business case unit and property tests (METHODOLOGY §13, ROADMAP 4.5.6; golden R-xx elsewhere). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_LINK_TEXT,
  RUPEES_PER_CRORE,
} from "@/config";
import {
  BUSINESS_CASE_LEVERS,
  businessCase,
  linkPreventableShare,
} from "@/engine/business-case";
import { exampleInput } from "./business-case-fixture";

const cr = (inr: number) => inr / RUPEES_PER_CRORE;

describe("linkPreventableShare (§13.1, A-30)", () => {
  it("is off unless the switch is on", () => {
    expect(linkPreventableShare(0.2, undefined)).toEqual({
      share: 0.2,
      link: { status: "off" },
    });
    expect(
      linkPreventableShare(0.2, {
        enabled: false,
        measured: { recall: 1, method: "acute", dataMode: "your-data" },
      }),
    ).toEqual({ share: 0.2, link: { status: "off" } });
  });

  it("says why it cannot be used: no backtest, or no recall", () => {
    expect(
      linkPreventableShare(0.2, { enabled: true, measured: null }),
    ).toEqual({
      share: 0.2,
      link: {
        status: "unavailable",
        reason: BUSINESS_CASE_LINK_TEXT.noBacktest,
      },
    });
    expect(
      linkPreventableShare(0.2, {
        enabled: true,
        measured: { recall: null, method: "acute", dataMode: "your-data" },
      }),
    ).toEqual({
      share: 0.2,
      link: { status: "unavailable", reason: BUSINESS_CASE_LINK_TEXT.noRecall },
    });
  });

  it("scales linearly with recall below the cap and never exceeds it", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (share, recall) => {
          const { share: s } = linkPreventableShare(share, {
            enabled: true,
            measured: { recall, method: "acute", dataMode: "your-data" },
          });
          const expected = Math.min(
            BUSINESS_CASE_DEFAULTS.preventableShareCap,
            (share * recall) / BUSINESS_CASE_DEFAULTS.referenceRecall,
          );
          expect(s).toBeCloseTo(expected, 12);
          expect(s).toBeLessThanOrEqual(
            BUSINESS_CASE_DEFAULTS.preventableShareCap,
          );
        },
      ),
    );
  });

  it("rejects a recall outside [0, 1]", () => {
    expect(() =>
      linkPreventableShare(0.2, {
        enabled: true,
        measured: { recall: 1.2, method: "acute", dataMode: "your-data" },
      }),
    ).toThrow(RangeError);
  });
});

describe("businessCase", () => {
  it("prices internal team time into run and one-time costs (§13.3)", () => {
    const r = businessCase(
      exampleInput({
        costs: {
          buildInr: 3_000_000,
          buildTeamMonths: 2,
          cloudInr: 500_000,
          llmInr: 200_000,
          dataInr: 300_000,
          ongoingTeamMonthsPerYear: 1,
          loadedMonthlyCostInr: 1_000_000,
        },
      }),
    );
    expect(cr(r.oneTimeCostInr)).toBeCloseTo(0.5, 9);
    expect(cr(r.annualRunCostInr)).toBeCloseTo(0.2, 9);
    expect(r.roi3yr).toBeCloseTo(27.636364, 6);
  });

  it("adds green growth only when switched on", () => {
    const on = businessCase(
      exampleInput({
        levers: { ...BUSINESS_CASE_DEFAULTS.leversEnabled, greenGrowth: true },
        greenAumPipelineInr: 100_000_000,
        netMargin: 0.02,
      }),
    );
    expect(cr(on.levers.greenGrowth.inr)).toBeCloseTo(0.2, 9);
    expect(cr(on.annualBenefitInr)).toBeCloseTo(10.7, 9);
  });

  it("gives the cumulative net position for years 0 to 3", () => {
    const r = businessCase(exampleInput());
    expect(r.cumulativeInr.map(cr).map((v) => +v.toFixed(9))).toEqual([
      -0.5, 9.8, 20.1, 30.4,
    ]);
  });

  it("payback is n/a when the net annual benefit is exactly 0; ROI n/a with no cost", () => {
    const zero = businessCase(
      exampleInput({
        levers: {
          creditLossAvoided: false,
          lossRatioImprovement: false,
          provisioningPrecision: false,
          reportingEfficiency: true,
          greenGrowth: false,
        },
        consultantSavedInr: 1_000_000,
        teamDaysSaved: 0,
        costs: { ...exampleInput().costs, cloudInr: 1_000_000 },
      }),
    );
    expect(zero.netAnnualInr).toBe(0);
    expect(zero.paybackMonths).toBeNull();

    const free = businessCase(
      exampleInput({
        costs: { ...exampleInput().costs, buildInr: 0, cloudInr: 0 },
      }),
    );
    expect(free.roi3yr).toBeNull();
    expect(free.paybackMonths).toBe(0);
  });

  it("rejects negative or non-finite amounts, rates above 1 and unknown cases", () => {
    expect(() => businessCase(exampleInput({ exposedPremiumInr: -1 }))).toThrow(
      /exposedPremiumInr/,
    );
    expect(() =>
      businessCase(exampleInput({ climateCreditCostInr: Number.NaN })),
    ).toThrow(RangeError);
    expect(() => businessCase(exampleInput({ costOfCapital: 1.2 }))).toThrow(
      /costOfCapital/,
    );
    expect(() =>
      businessCase(
        exampleInput({
          costs: { ...exampleInput().costs, loadedMonthlyCostInr: -5 },
        }),
      ),
    ).toThrow(/loadedMonthlyCostInr/);
    expect(() =>
      businessCase(exampleInput({ case: "wild" as "base" })),
    ).toThrow(/unknown case/);
  });

  it("benefits scale with the case multiplier, costs do not; levers are never negative", () => {
    const amount = fc.double({ min: 0, max: 1e11, noNaN: true });
    const rate = fc.double({ min: 0, max: 1, noNaN: true });
    fc.assert(
      fc.property(
        amount,
        amount,
        amount,
        rate,
        rate,
        (dEcl, premium, buffer, share, lri) => {
          const input = exampleInput({
            climateCreditCostInr: dEcl,
            exposedPremiumInr: premium,
            currentBlanketBufferInr: buffer,
            preventableShare: share,
            lossRatioImprovement: lri,
          });
          const base = businessCase(input);
          for (const c of ["conservative", "optimistic"] as const) {
            const r = businessCase({ ...input, case: c });
            const m = BUSINESS_CASE_DEFAULTS.caseMultipliers[c];
            expect(r.annualBenefitInr).toBeCloseTo(
              m * base.annualBenefitInr,
              0,
            );
            expect(r.annualRunCostInr).toBe(base.annualRunCostInr);
            expect(r.oneTimeCostInr).toBe(base.oneTimeCostInr);
          }
          for (const l of BUSINESS_CASE_LEVERS) {
            expect(base.levers[l].inr).toBeGreaterThanOrEqual(0);
          }
        },
      ),
    );
  });
});
