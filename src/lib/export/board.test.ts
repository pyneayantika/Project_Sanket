/** Board summary content (ROADMAP 4.5). */
import { describe, expect, it } from "vitest";
import { EXPORTS, RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import type { EventSpec } from "@/engine/hazard";
import { boardData } from "@/lib/export/board";
import { overviewKpis } from "@/lib/overview";

const cr = RUPEES_PER_CRORE;
const codes = Array.from({ length: 8 }, (_, i) => String(201 + i));
const hazard = codes.map((c, i) => ({
  ...districtHazard(c, { heat: 90, rain: 90, cyclone: 90 }),
  district_name: `D${i + 1}`,
  state_name: "S",
}));
const loans = codes.flatMap((c, i) => [
  loan({ loan_id: `N${i}`, district_code: c, ead_inr: (10 + i) * cr }),
  loan({
    loan_id: `H${i}`,
    entity: "HFC",
    segment: "HFC_HOME",
    district_code: c,
    ead_inr: (10 + i) * cr,
    secured: true,
  }),
]);
const policies = codes.map((c, i) =>
  policy({ policy_id: `P${i}`, district_code: c, sum_insured_inr: 5 * cr }),
);
const run = (event?: EventSpec) =>
  runEngine({
    hazard,
    loans,
    policies,
    context: event
      ? { mode: "event", horizon: "baseline", scenario: "delayed", event }
      : { mode: "chronic", horizon: "baseline", scenario: "delayed" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
  });

describe("boardData", () => {
  it("page 1: chronic KPIs, every entity, hotspots with names", () => {
    const chronic = run();
    const d = boardData(chronic, hazard, null);
    expect(d.kpis).toEqual(overviewKpis(chronic));
    expect(d.entities.map((e) => e.label)).toEqual([
      "NBFC lending",
      "Housing finance",
      "General insurance",
    ]);
    expect(d.entities[0]!.redShare).toBe(1);
    expect(d.hotspotCount).toBe(chronic.group.hotspots.length);
    expect(d.hotspots.length).toBeLessThanOrEqual(EXPORTS.boardHotspots);
    if (d.hotspots.length) expect(d.hotspots[0]!.name).toMatch(/^D\d$/);
    expect(d.event).toBeNull();
  });

  it("an entity without exposure shows no Red share", () => {
    const d = boardData(
      runEngine({
        hazard,
        loans: loans.slice(0, 1),
        policies: [],
        context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
        meta: { dataVersion: "v0.1", computedAt: "x" },
      }),
      hazard,
      null,
    );
    expect(d.entities[2]).toMatchObject({
      exposure: 0,
      redShare: null,
      ewcrs: null,
    });
  });

  it("page 2: the event with results, top districts and actions", () => {
    const spec = {
      name: "Big cyclone",
      peril: "cyclone" as const,
      intensity: 85,
      footprint: codes,
    };
    const d = boardData(run(), hazard, { output: run(spec), spec });
    const ev = d.event!;
    expect(ev.name).toBe("Big cyclone");
    expect(ev.definition).toBe(
      "Cyclone, intensity 85 (Red: Very severe cyclonic storm), 8 districts",
    );
    expect(ev.topDistricts).toHaveLength(EXPORTS.boardEventDistricts);
    expect(ev.topDistricts[0]!.label).toBe("D8, S");
    expect(ev.actions.map((a) => a.id)).toContain("flood_home_loans");
    expect(ev.actionDistricts[0]!.length).toBeLessThanOrEqual(
      EXPORTS.boardEventDistricts,
    );
    expect(ev.actionDistricts[0]![0]).toMatch(/^D\d$/);
  });

  it("an unnamed one-district event", () => {
    const spec = { peril: "heat" as const, intensity: 50, footprint: ["201"] };
    const ev = boardData(run(), hazard, { output: run(spec), spec }).event!;
    expect(ev.name).toBe("Custom event");
    expect(ev.definition).toMatch(/1 district$/);
  });
});
