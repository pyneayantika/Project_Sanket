import { describe, expect, it } from "vitest";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import { businessCase } from "@/engine/business-case";
import { exampleInput } from "@/engine/__tests__/business-case-fixture";
import {
  getGroupSummary,
  getTopDistricts,
  getDistrictDetail,
  findDistrictsByName,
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

  it("getDistrictDetail finds a district by name, any case (ADR-082)", () => {
    const d = getDistrictDetail(ctx, { district_name: "district 102" });
    expect(d.found).toBe(true);
    expect("district_code" in d && d.district_code).toBe("102");
  });

  it("getDistrictDetail lists candidates when a name is ambiguous or unknown", () => {
    const many = getDistrictDetail(ctx, { district_name: "District" });
    expect(many.found).toBe(false);
    expect(
      "candidates" in many &&
        many.candidates.map((c) => c.district_code).sort(),
    ).toEqual(["101", "102"]);
    const none = getDistrictDetail(ctx, { district_name: "Atlantis" });
    expect("candidates" in none && none.candidates).toEqual([]);
  });

  it("findDistrictsByName prefers an exact match over partial ones", () => {
    const hz = [
      districtHazard("1", { heat: 1, rain: 1, cyclone: 1 }),
      {
        ...districtHazard("2", { heat: 1, rain: 1, cyclone: 1 }),
        district_name: "District 1 North",
      },
    ];
    expect(
      findDistrictsByName(hz, " DISTRICT 1 ").map((h) => h.district_code),
    ).toEqual(["1"]);
    expect(
      findDistrictsByName(hz, "north").map((h) => h.district_code),
    ).toEqual(["2"]);
    expect(findDistrictsByName(hz, "  ")).toEqual([]);
  });

  it("seed summary ranks districts by score, with names and bands (ADR-082)", () => {
    const summary = getGroupSummary(ctx);
    const top = summary.top_districts_by_score;
    expect(top.length).toBeGreaterThan(0);
    expect(top.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < top.length; i++) {
      expect(top[i - 1]!.group_score!).toBeGreaterThanOrEqual(
        top[i]!.group_score!,
      );
    }
    expect(top[0]!.district_name).toBe(`District ${top[0]!.district_code}`);
    expect(top[0]!.state_name).toBe("Test State");
    expect(["green", "amber", "red"]).toContain(top[0]!.band);
    expect(top[0]!.district_code).toBe(
      getTopDistricts(ctx, { limit: 1 }).districts[0]!.district_code,
    );
  });

  it("seed summary says hotspots are not a risk ranking, and names them", () => {
    const summary = getGroupSummary(ctx);
    expect(summary.hotspot_definition).toMatch(/Not a ranking of highest risk/);
    for (const h of summary.hotspots) {
      expect(h.district_name).toBe(`District ${h.district_code}`);
    }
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
