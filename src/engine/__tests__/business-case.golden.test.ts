/**
 * Business-case golden tests R-01 to R-07 (TESTING.md §2, METHODOLOGY §13.4 worked example).
 * Rupees in the engine; the expected values are the crore figures of §13.4.
 */
import { describe, expect, it } from "vitest";
import {
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_EXAMPLE,
  BUSINESS_CASE_LINK_TEXT,
  RUPEES_PER_CRORE,
} from "@/config";
import { businessCase } from "@/engine/business-case";
import { exampleInput } from "./business-case-fixture";

const cr = (inr: number) => inr / RUPEES_PER_CRORE;
const E = BUSINESS_CASE_EXAMPLE;

describe("business case golden tests (METHODOLOGY §13.4)", () => {
  it("R-01: Base case: benefit 10.5, net 10.3, payback 0.582524 months, ROI 27.636364", () => {
    const r = businessCase(exampleInput());
    expect(cr(r.levers.creditLossAvoided.inr)).toBeCloseTo(4.0, 9);
    expect(cr(r.levers.lossRatioImprovement.inr)).toBeCloseTo(2.5, 9);
    expect(cr(r.capitalFreedInr)).toBeCloseTo(30, 9);
    expect(cr(r.levers.provisioningPrecision.inr)).toBeCloseTo(3.6, 9);
    expect(cr(r.levers.reportingEfficiency.inr)).toBeCloseTo(0.4, 9);
    expect(r.levers.greenGrowth).toEqual({ enabled: false, inr: 0 });
    expect(cr(r.annualBenefitInr)).toBeCloseTo(10.5, 9);
    expect(cr(r.netAnnualInr)).toBeCloseTo(10.3, 9);
    expect(r.paybackMonths).toBeCloseTo(0.582524, 6);
    expect(r.roi3yr).toBeCloseTo(27.636364, 6);
  });

  it("R-02: Conservative: benefit 5.25, ROI (15.75 − 1.1) / 1.1 = 13.318182", () => {
    const r = businessCase(exampleInput({ case: "conservative" }));
    expect(r.multiplier).toBe(0.5);
    expect(cr(r.annualBenefitInr)).toBeCloseTo(5.25, 9);
    expect(r.roi3yr).toBeCloseTo(13.318182, 6);
    // Costs are not scaled by the case.
    expect(cr(r.annualRunCostInr)).toBeCloseTo(0.2, 9);
    expect(cr(r.oneTimeCostInr)).toBeCloseTo(0.5, 9);
  });

  it("R-03: Optimistic: benefit 15.75", () => {
    const r = businessCase(exampleInput({ case: "optimistic" }));
    expect(cr(r.annualBenefitInr)).toBeCloseTo(15.75, 9);
  });

  it("R-04: all levers off: benefit 0, payback n/a", () => {
    const off = {
      creditLossAvoided: false,
      lossRatioImprovement: false,
      provisioningPrecision: false,
      reportingEfficiency: false,
      greenGrowth: false,
    };
    const r = businessCase(exampleInput({ levers: off }));
    expect(r.annualBenefitInr).toBe(0);
    expect(r.paybackMonths).toBeNull();
    expect(cr(r.netAnnualInr)).toBeCloseTo(-0.2, 9);
  });

  it("R-05: blanket buffer below ΔECL: B3 = 0, never negative", () => {
    const r = businessCase(
      exampleInput({ currentBlanketBufferInr: E.climateCreditCostInr / 2 }),
    );
    expect(r.capitalFreedInr).toBe(0);
    expect(r.levers.provisioningPrecision.inr).toBe(0);
    expect(cr(r.annualBenefitInr)).toBeCloseTo(6.9, 9);
  });

  it("R-06: backtest link on: recall 0.75 keeps 0.20; recall 1.0 → 0.266667; capped at 0.50", () => {
    const own = (recall: number) =>
      exampleInput({
        backtestLink: {
          enabled: true,
          measured: { recall, method: "acute", dataMode: "your-data" },
        },
      });
    const same = businessCase(own(0.75));
    expect(same.link).toEqual({ status: "applied", recall: 0.75 });
    expect(same.preventableShare).toBeCloseTo(0.2, 12);
    expect(businessCase(own(1)).preventableShare).toBeCloseTo(0.266667, 6);
    const capped = businessCase({ ...own(1), preventableShare: 0.45 });
    expect(capped.preventableShare).toBe(
      BUSINESS_CASE_DEFAULTS.preventableShareCap,
    );
    expect(cr(capped.levers.creditLossAvoided.inr)).toBeCloseTo(10, 9);
  });

  it("R-07: demo-data or chronic-method recall: link unavailable, share stays 0.20, B1 = ΔECL × 0.20 (A-30)", () => {
    const cases = [
      {
        measured: { recall: 1, method: "acute", dataMode: "demo" },
        reason: BUSINESS_CASE_LINK_TEXT.demoData,
      },
      {
        measured: { recall: 1, method: "chronic", dataMode: "your-data" },
        reason: BUSINESS_CASE_LINK_TEXT.chronicMethod,
      },
      {
        measured: { recall: 1, method: "chronic", dataMode: "demo" },
        reason: BUSINESS_CASE_LINK_TEXT.demoData,
      },
    ] as const;
    for (const { measured, reason } of cases) {
      const r = businessCase(
        exampleInput({ backtestLink: { enabled: true, measured } }),
      );
      expect(r.link).toEqual({ status: "unavailable", reason });
      expect(r.preventableShare).toBe(0.2);
      expect(r.levers.creditLossAvoided.inr).toBeCloseTo(
        E.climateCreditCostInr * 0.2,
        6,
      );
    }
  });
});
