/** Event comparison (ROADMAP 4.4): summaries and side-by-side rows. */
import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import type { EventSpec } from "@/engine/hazard";
import { compareRows, eventSummary } from "@/lib/event-compare";
import { eventResults } from "@/lib/event-results";

const cr = RUPEES_PER_CRORE;
const hazard = ["101", "102"].map((c) =>
  districtHazard(c, { heat: 50, rain: 50, cyclone: 50 }),
);
const loans = [
  loan({
    district_code: "101",
    ead_inr: 50 * cr,
    pd_base: 0.03,
    lgd_base: 0.6,
  }),
  loan({
    loan_id: "L2",
    entity: "HFC",
    segment: "HFC_HOME",
    district_code: "102",
    ead_inr: 80 * cr,
    pd_base: 0.01,
    lgd_base: 0.25,
    secured: true,
  }),
];
const policies = [policy({ district_code: "101", sum_insured_inr: 50 * cr })];

const run = (event: EventSpec) =>
  runEngine({
    hazard,
    loans,
    policies,
    context: { mode: "event", horizon: "baseline", scenario: "delayed", event },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
  });

const cyclone = {
  name: "Cyclone",
  peril: "cyclone" as const,
  intensity: 85,
  footprint: ["101", "102", "101"],
};
const heat = {
  name: "Heat",
  peril: "heat" as const,
  intensity: 60,
  footprint: ["102"],
};

describe("eventSummary", () => {
  it("matches the results panel figures and counts distinct districts", () => {
    const out = run(cyclone);
    const s = eventSummary(out, cyclone);
    const r = eventResults(out, cyclone.footprint, new Map());
    expect(s).toMatchObject({
      name: "Cyclone",
      definition: "Cyclone, 85 (Red)",
      districts: 2,
      groupLoss: r.groupLoss,
      deltaEcl: r.deltaEcl,
      claims: r.claims,
      baseEcl: r.baseEcl,
      totalWithBase: r.totalWithBase,
      footprintExposure: r.footprintExposure,
    });
    expect(s.lossByEntity.GI).toBeCloseTo(4 * cr, 2);
    expect(
      s.lossByEntity.NBFC + s.lossByEntity.HFC + s.lossByEntity.GI,
    ).toBeCloseTo(s.groupLoss, 2);
    expect(s.actions).toEqual(["flood_home_loans", "flood_insurance"]);
  });

  it("an entity with no rows has zero loss; Amber heat fires no action", () => {
    const s = eventSummary(run(heat), heat);
    expect(s.definition).toBe("Heat, 60 (Amber)");
    expect(s.lossByEntity.GI).toBe(0);
    expect(s.claims).toBe(0);
    expect(s.actions).toEqual([]);
  });
});

describe("compareRows", () => {
  it("one value per event, in order, with the largest marked", () => {
    const a = eventSummary(run(cyclone), cyclone);
    const b = eventSummary(run(heat), heat);
    const rows = compareRows([b, a]);
    const row = (k: string) => rows.find((r) => r.key === k)!;
    expect(row("definition").values).toEqual([
      "Heat, 60 (Amber)",
      "Cyclone, 85 (Red)",
    ]);
    expect(row("districts").values).toEqual([1, 2]);
    expect(row("groupLoss").values).toEqual([b.groupLoss, a.groupLoss]);
    expect(row("groupLoss").largest).toBe(1);
    expect(row("claims").largest).toBe(1);
    expect(row("entity-GI").label).toBe("Event loss: General insurance");
    expect(row("actions").values).toEqual([0, 2]);
    expect(row("definition").largest).toBeNull();
  });

  it("no largest when every value is 0; ties go to the first", () => {
    const b = eventSummary(run(heat), heat);
    const rows = compareRows([b, b]);
    expect(rows.find((r) => r.key === "claims")!.largest).toBeNull();
    expect(rows.find((r) => r.key === "groupLoss")!.largest).toBe(0);
  });

  it("is empty-safe", () => {
    expect(compareRows([]).every((r) => r.values.length === 0)).toBe(true);
  });
});
