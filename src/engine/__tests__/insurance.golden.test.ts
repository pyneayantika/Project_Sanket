/**
 * Golden tests G-03, G-09, G-10 (TESTING.md §2, METHODOLOGY.md §10) and I-04 (§2.0).
 * Must match to 6 decimal places in ₹ crore. Never skip or loosen these.
 */
import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { eventClaims } from "@/engine/insurance";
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
