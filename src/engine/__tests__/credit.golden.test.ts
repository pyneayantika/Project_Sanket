/**
 * Golden tests G-01, G-02, G-05 to G-08 (TESTING.md §2, METHODOLOGY.md §10). Must match to
 * 6 decimal places in ₹ crore. Never skip or loosen these.
 */
import { describe, expect, it } from "vitest";
import { LENDING_SEGMENTS, RUPEES_PER_CRORE } from "@/config";
import { creditLoss } from "@/engine/credit";
import type { CreditExposure } from "@/engine/credit";
import { eventPerilScores } from "@/engine/hazard";
import type { EventSpec } from "@/engine/hazard";

const DP = 6;
const crore = (inr: number) => inr / RUPEES_PER_CRORE;
const CYCLONE_85: EventSpec = {
  peril: "cyclone",
  intensity: 85,
  footprint: ["D1"],
};
const cycloneEvent = eventPerilScores("D1", CYCLONE_85);

const msme: CreditExposure = {
  segment: "NBFC_MSME",
  ead_inr: 50 * RUPEES_PER_CRORE,
  pd_base: 0.03,
  lgd_base: 0.6,
  secured: false,
  collateral_insured: false,
};

const home: CreditExposure = {
  segment: "HFC_HOME",
  ead_inr: 80 * RUPEES_PER_CRORE,
  pd_base: 0.01,
  lgd_base: 0.25,
  secured: true,
  collateral_insured: false,
};

describe("golden credit tests (TESTING.md §2)", () => {
  it("G-01 MSME, cyclone event H=85", () => {
    const r = creditLoss(msme, cycloneEvent);
    expect(r.pdClimate).toBeCloseTo(0.05295, DP);
    expect(crore(r.eclBase)).toBeCloseTo(0.9, DP);
    expect(crore(r.eclClimate)).toBeCloseTo(1.5885, DP);
    expect(crore(r.deltaEcl)).toBeCloseTo(0.6885, DP);
  });

  it("G-02 home loan, cyclone event H=85, collateral not insured", () => {
    const r = creditLoss(home, cycloneEvent);
    expect(r.pdClimate).toBeCloseTo(0.0134, DP);
    expect(r.lgdClimate).toBeCloseTo(0.352, DP);
    expect(crore(r.eclClimate)).toBeCloseTo(0.377344, DP);
    expect(crore(r.deltaEcl)).toBeCloseTo(0.177344, DP);
  });

  it("G-05 same as G-02 with collateral insured", () => {
    const r = creditLoss({ ...home, collateral_insured: true }, cycloneEvent);
    expect(r.lgdClimate).toBeCloseTo(0.301, DP);
    expect(crore(r.deltaEcl)).toBeCloseTo(0.122672, DP);
  });

  it("G-06 MSME chronic, all perils H=100: U capped at 3.0, PD 0.09", () => {
    const r = creditLoss(msme, { heat: 100, rain: 100, cyclone: 100 });
    expect(r.uplift).toBe(3);
    expect(r.upliftCapped).toBe(true);
    expect(r.pdClimate).toBeCloseTo(0.09, DP);
  });

  it("G-07 PD_base 0.5 with U = 3.0: PD capped at 0.99", () => {
    const r = creditLoss(
      { ...msme, pd_base: 0.5 },
      { heat: 100, rain: 100, cyclone: 100 },
    );
    expect(r.uplift).toBe(3);
    expect(r.pdClimate).toBe(0.99);
    expect(r.pdCapped).toBe(true);
  });

  it.each(LENDING_SEGMENTS)(
    "G-08 %s, all H = 0: PD unchanged, ΔECL = 0",
    (segment) => {
      const r = creditLoss(
        { ...home, segment, secured: true },
        { heat: 0, rain: 0, cyclone: 0 },
      );
      expect(r.pdClimate).toBe(0.01);
      expect(r.lgdClimate).toBe(0.25);
      expect(r.deltaEcl).toBe(0);
    },
  );
});
