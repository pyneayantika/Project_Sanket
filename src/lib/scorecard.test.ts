import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineOutput } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import {
  driverText,
  LENDING_ENTITIES,
  lendingKpis,
  segmentRows,
  sortSegments,
  topDistrictsByDeltaEcl,
} from "@/lib/scorecard";

const cr = RUPEES_PER_CRORE;
const ISLAND = {
  ...districtHazard("553", { heat: 40, rain: null, cyclone: 90 }),
  district_name: "Island",
  excluded_perils: { rain: "No reliable rain data." },
};
const HAZARD = [
  districtHazard("101", { heat: 80, rain: 90, cyclone: 60 }),
  districtHazard("102", { heat: 20, rain: 30, cyclone: 0 }),
  ISLAND,
];

function run(): EngineOutput {
  return runEngine({
    hazard: HAZARD,
    loans: [
      loan({ ead_inr: 10 * cr, pd_base: 0.04 }),
      loan({ loan_id: "L2", district_code: "102", ead_inr: 30 * cr }),
      loan({ loan_id: "L3", district_code: "553", ead_inr: 5 * cr }),
      loan({
        loan_id: "L4",
        segment: "NBFC_2W",
        ead_inr: 2 * cr,
        pd_base: 0.03,
        lgd_base: 0.5,
        secured: true,
      }),
      loan({
        loan_id: "H1",
        entity: "HFC",
        segment: "HFC_HOME",
        ead_inr: 50 * cr,
        pd_base: 0.01,
        lgd_base: 0.25,
        secured: true,
      }),
    ],
    policies: [policy()],
    context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
}

describe("LENDING_ENTITIES", () => {
  it("lists the entities with a lending book", () => {
    expect(LENDING_ENTITIES).toEqual(["NBFC", "HFC"]);
  });
});

describe("lendingKpis (PRD M3)", () => {
  it("reads EAD, ECL, ΔECL and its share of EAD, and the EAD-weighted average PD", () => {
    const out = run();
    const k = lendingKpis(out, "NBFC");
    const e = out.byEntity.find((x) => x.entity === "NBFC")!;
    expect(k.ead).toBe(47 * cr);
    expect(k.deltaEcl).toBe(e.deltaEcl);
    expect(k.eclClimate - k.eclBase).toBeCloseTo(k.deltaEcl, 6);
    expect(k.deltaEclPct).toBeCloseTo(e.deltaEcl / (47 * cr), 12);
    expect(k.avgPdBase).toBeCloseTo(e.avgPdBase!, 12);
    expect(k.avgPdClimate!).toBeGreaterThan(k.avgPdBase!);
    expect(k.partialRows).toBe(1);
  });

  it("gives empty figures for an entity with no loans", () => {
    const k = lendingKpis(run(), "GI");
    expect(k.ead).toBe(0);
    expect(k.deltaEclPct).toBeNull();
    expect(k.avgPdBase).toBeNull();
  });
});

describe("segmentRows and sortSegments", () => {
  it("lists every lending segment of the entity, with zeros where it has no loans", () => {
    const rows = segmentRows(run(), "NBFC");
    expect(rows.map((r) => r.segment)).toEqual([
      "NBFC_MSME",
      "NBFC_2W",
      "NBFC_CONSUMER",
    ]);
    expect(rows[0]!.ead).toBe(45 * cr);
    expect(rows[2]!.ead).toBe(0);
    expect(rows[2]!.avgPdBase).toBeNull();
    expect(segmentRows(run(), "HFC").map((r) => r.label)).toEqual([
      "Home loans",
    ]);
  });

  it("sorts either way, with missing values last", () => {
    const rows = segmentRows(run(), "NBFC");
    expect(sortSegments(rows, "ead", "desc").map((r) => r.segment)).toEqual([
      "NBFC_MSME",
      "NBFC_2W",
      "NBFC_CONSUMER",
    ]);
    expect(sortSegments(rows, "ead", "asc").map((r) => r.segment)).toEqual([
      "NBFC_CONSUMER",
      "NBFC_2W",
      "NBFC_MSME",
    ]);
    expect(
      sortSegments(rows, "avgPdBase", "asc").map((r) => r.segment),
    ).toEqual(["NBFC_2W", "NBFC_MSME", "NBFC_CONSUMER"]);
    expect(sortSegments(rows, "label", "asc")[0]!.segment).toBe(
      "NBFC_CONSUMER",
    );
  });
});

describe("topDistrictsByDeltaEcl (PRD M3)", () => {
  it("ranks the entity's districts by ΔECL, with drivers that add up to its score", () => {
    const out = run();
    const top = topDistrictsByDeltaEcl(out, "NBFC", HAZARD);
    expect(top.map((t) => t.code)).toEqual(["101", "102", "553"]);
    for (let i = 1; i < top.length; i++) {
      expect(top[i - 1]!.deltaEcl).toBeGreaterThanOrEqual(top[i]!.deltaEcl);
    }
    const first = top[0]!;
    expect(first.ead).toBe(12 * cr);
    const sum = first.drivers.reduce((s, d) => s + d.points, 0);
    expect(sum).toBeCloseTo(first.score!, 9);
    expect(first.partial).toBe(false);
  });

  it("flags a district with a missing peril and names the peril", () => {
    const island = topDistrictsByDeltaEcl(run(), "NBFC", HAZARD).find(
      (t) => t.code === "553",
    )!;
    expect(island.partial).toBe(true);
    expect(island.missing).toEqual(["rain"]);
    expect(island.name).toBe("Island");
    expect(island.drivers.map((d) => d.peril)).not.toContain("rain");
  });

  it("keeps to the count and to the entity", () => {
    const out = run();
    expect(topDistrictsByDeltaEcl(out, "NBFC", HAZARD, 1)).toHaveLength(1);
    expect(
      topDistrictsByDeltaEcl(out, "HFC", null).map((t) => [t.code, t.name]),
    ).toEqual([["101", "101"]]);
    expect(topDistrictsByDeltaEcl(out, "GI", HAZARD)).toEqual([]);
  });
});

describe("driverText", () => {
  it("writes points and share, never rupees", () => {
    expect(
      driverText([
        { peril: "rain", points: 42.06, share: 0.553 },
        { peril: "heat", points: 34, share: 0.447 },
      ]),
    ).toEqual(["Rain 42.1 pts (55%)", "Heat 34.0 pts (45%)"]);
  });
});
