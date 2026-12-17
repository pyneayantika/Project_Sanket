/**
 * Golden tests G-03, G-09, G-10 (TESTING.md §2, METHODOLOGY.md §10) and I-01 to I-04 (§2.0).
 * Must match to 6 decimal places in ₹ crore. Never skip or loosen these.
 */
import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard } from "@/engine/__tests__/fixtures";
import { climateShiftedExposure, eventClaims } from "@/engine/insurance";
import type { InsuranceExposure } from "@/engine/insurance";

const DP = 6;
const crore = (inr: number) => inr / RUPEES_PER_CRORE;
const policy = (
  segment: InsuranceExposure["segment"],
  siCrore: number,
): InsuranceExposure => ({
  segment,
  district_code: "D1",
  sum_insured_inr: siCrore * RUPEES_PER_CRORE,
});

describe("golden insurance tests (TESTING.md §2)", () => {
  it("G-03 property, cyclone event H=85 (Red), SI 50 cr → 4.0 cr", () => {
    const r = eventClaims(policy("GI_PROPERTY", 50), {
      peril: "cyclone",
      intensity: 85,
      footprint: ["D1"],
    });
    expect(crore(r.claims)).toBeCloseTo(4.0, DP);
  });

  it("G-09 property, rain event H=55 (Amber), SI 10 cr → 0.10 cr", () => {
    const r = eventClaims(policy("GI_PROPERTY", 10), {
      peril: "rain",
      intensity: 55,
      footprint: ["D1"],
    });
    expect(crore(r.claims)).toBeCloseTo(0.1, DP);
  });

  it("G-10 motor, cyclone event H=35 (below Amber) → 0", () => {
    const r = eventClaims(policy("GI_MOTOR", 100), {
      peril: "cyclone",
      intensity: 35,
      footprint: ["D1"],
    });
    expect(r.claims).toBe(0);
  });

  it("I-04 claims carry illustrative: true", () => {
    const r = eventClaims(policy("GI_MOTOR", 1), {
      peril: "rain",
      intensity: 80,
      footprint: ["D1"],
    });
    expect(r.illustrative).toBe(true);
  });
});

/**
 * §2.0 fixture: 4 districts with property SI 10, 20, 30, 40 cr; baseline CRS 80, 60, 50, 20;
 * 2050 hothouse CRS 85, 75, 72, 30. Every peril of a district gets the same score, so the
 * property CRS (weights rain 3/11, cyclone 8/11, heat 0) equals it.
 */
describe("golden insurance exposure tests (TESTING.md §2.0, METHODOLOGY §6.6)", () => {
  const same = (h: number) => ({ heat: h, rain: h, cyclone: h });
  const fixture = [
    ["D1", 10, 80, 85],
    ["D2", 20, 60, 75],
    ["D3", 30, 50, 72],
    ["D4", 40, 20, 30],
  ] as const;
  const out = runEngine({
    hazard: fixture.map(([code, , base, future]) =>
      districtHazard(code, same(base), same(future)),
    ),
    loans: [],
    policies: fixture.map(([code, si], i) => ({
      policy_id: `P${i}`,
      entity: "GI" as const,
      segment: "GI_PROPERTY" as const,
      district_code: code,
      sum_insured_inr: si * RUPEES_PER_CRORE,
    })),
    context: { mode: "chronic", horizon: "2050", scenario: "hothouse" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
  const property = out.bySegment.find((s) => s.segment === "GI_PROPERTY")!;
  const shifted = climateShiftedExposure(property);

  it("I-01 SI_Red(baseline) = 10 cr", () => {
    expect(crore(shifted.redBaseline)).toBeCloseTo(10, DP);
  });

  it("I-02 SI_Red(2050 hothouse) = 10 + 20 + 30 = 60 cr", () => {
    expect(crore(shifted.red)).toBeCloseTo(60, DP);
  });

  it("I-03 ΔSI_Red = 50 cr; ΔSI_Red_pct = 0.5", () => {
    expect(crore(shifted.delta)).toBeCloseTo(50, DP);
    expect(shifted.deltaPct).toBeCloseTo(0.5, DP);
    // The insurance book (here only property) gives the same.
    const gi = out.byEntity.find((e) => e.entity === "GI")!;
    expect(climateShiftedExposure(gi).deltaPct).toBeCloseTo(0.5, DP);
  });

  it("I-04 chronic AAL output is stamped illustrative", () => {
    expect(out.meta.illustrativeClaims).toBe(true);
    expect(property.insuranceLoss).toBeGreaterThan(0);
  });
});
