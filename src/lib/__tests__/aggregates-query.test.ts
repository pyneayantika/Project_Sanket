import { describe, expect, it } from "vitest";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import { businessCase } from "@/engine/business-case";
import { exampleInput } from "@/engine/__tests__/business-case-fixture";
import {
  getGroupSummary,
  getTopDistricts,
  getDistrictDetail,
  runAggregateTool,
} from "@/lib/aggregates-query";

const AT = "2026-01-01T00:00:00.000Z";

describe("aggregates query API (ROADMAP 6.1)", () => {
  const hazard = [
    districtHazard(
      "101",
      { heat: 80, rain: 20, cyclone: 0 },
      { heat: 90, rain: 25, cyclone: 0 },
    ),
    districtHazard(
      "102",
      { heat: 30, rain: 70, cyclone: 5 },
      { heat: 40, rain: 75, cyclone: 5 },
    ),
  ];
  const engine = runEngine({
    hazard,
    loans: [
      loan({ district_code: "101", segment: "NBFC_MSME", ead_inr: 1e8 }),
      loan({ district_code: "102", segment: "NBFC_MSME", ead_inr: 5e7 }),
    ],
    policies: [policy({ district_code: "101", sum_insured_inr: 2e8 })],
    context: { mode: "chronic", horizon: "2030", scenario: "hothouse" },
    meta: { dataVersion: "test", computedAt: AT },
  });

  const ctx = { engine, hazard };

  it("getGroupSummary returns crores and no row ids", () => {
    const summary = getGroupSummary(ctx);
    expect(summary.ewcrs).toBeTypeOf("number");
    expect(summary.exposure_crore).toBeGreaterThan(0);
    expect(JSON.stringify(summary)).not.toMatch(/loan_id|policy_id/);
  });

  it("getTopDistricts filters MSME districts with heat ≥ 70", () => {
    const top = getTopDistricts(ctx, {
      segment: "NBFC_MSME",
      peril: "heat",
      min_score: 70,
      limit: 5,
    });
    expect(top.districts).toHaveLength(1);
    expect(top.districts[0]!.district_code).toBe("101");
    expect(top.districts[0]!.peril_score).toBe(90);
  });

  it("getDistrictDetail includes drivers and segment rows", () => {
    const detail = getDistrictDetail(ctx, { district_code: "101" });
    expect(detail.district_name).toBe("District 101");
    expect(detail.segments.length).toBeGreaterThan(0);
    expect(detail.drivers.length).toBeGreaterThan(0);
  });

  it("runAggregateTool dispatches getBusinessCase", () => {
    const bc = businessCase(exampleInput());
    const out = runAggregateTool(
      "getBusinessCase",
      {},
      { engine, businessCase: bc },
    ) as { available: boolean; annual_benefit_crore: number };
    expect(out.available).toBe(true);
    expect(out.annual_benefit_crore).toBeGreaterThan(0);
  });
});
