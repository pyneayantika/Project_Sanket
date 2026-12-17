import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineOutput } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import {
  insuranceKpis,
  insuranceLossLabel,
  lineRows,
  siBubbles,
  topDistrictsByLoss,
} from "@/lib/insurance-scorecard";

const cr = RUPEES_PER_CRORE;
const same = (h: number) => ({ heat: h, rain: h, cyclone: h });
const ISLAND = {
  ...districtHazard("553", { heat: 40, rain: null, cyclone: 90 }),
  district_name: "Island",
  excluded_perils: { rain: "No reliable rain data." },
};
// Baseline 80 / 60 / 20; future (2030, 2050) 85 / 75 / 30.
const HAZARD = [
  districtHazard("D1", same(80), same(85)),
  districtHazard("D2", same(60), same(75)),
  { ...districtHazard("D3", same(20), same(30)), centroid: null },
  ISLAND,
];

function run(
  horizon: "baseline" | "2050" = "2050",
  mode = "chronic",
): EngineOutput {
  return runEngine({
    hazard: HAZARD,
    loans: [loan({ district_code: "D1" })],
    policies: [
      policy({
        policy_id: "P1",
        district_code: "D1",
        sum_insured_inr: 10 * cr,
      }),
      policy({
        policy_id: "P2",
        district_code: "D2",
        sum_insured_inr: 20 * cr,
      }),
      policy({
        policy_id: "P3",
        district_code: "D3",
        sum_insured_inr: 40 * cr,
      }),
      policy({
        policy_id: "M1",
        segment: "GI_MOTOR",
        district_code: "553",
        sum_insured_inr: 5 * cr,
      }),
    ],
    context:
      mode === "event"
        ? {
            mode: "event",
            horizon,
            scenario: "hothouse",
            event: { peril: "cyclone", intensity: 85, footprint: ["D1"] },
          }
        : { mode: "chronic", horizon, scenario: "hothouse" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
}

describe("insuranceKpis (PRD M3, M3b)", () => {
  it("gives SI, AAL, CI10 and SI in Red today vs the scenario (§6.6)", () => {
    const out = run();
    const k = insuranceKpis(out, "GI");
    const gi = out.byEntity.find((e) => e.entity === "GI")!;
    expect(k.si).toBe(75 * cr);
    expect(k.loss).toBe(gi.insuranceLoss);
    expect(k.ci10).toBe(gi.concentration.ci10);
    // Baseline Red: D1 (80) and the island (motor CRS 90); 2050 adds D2 (75).
    expect(k.shifted.redBaseline).toBe(15 * cr);
    expect(k.shifted.red).toBe(35 * cr);
    expect(k.shifted.delta).toBe(20 * cr);
    expect(k.shifted.deltaPct).toBeCloseTo(20 / 75, 12);
    expect(k.partialRows).toBe(1);
  });

  it("shows no shift at baseline and empty figures for an entity without policies", () => {
    expect(insuranceKpis(run("baseline"), "GI").shifted.delta).toBe(0);
    const none = insuranceKpis(run(), "HFC");
    expect(none.si).toBe(0);
    expect(none.shifted.deltaPct).toBeNull();
    expect(none.topDistricts).toEqual([]);
  });

  it("labels the loss AAL or event claims by mode", () => {
    expect(insuranceLossLabel(run())).toBe("AAL");
    expect(insuranceLossLabel(run("2050", "event"))).toBe("Event claims");
  });
});

describe("lineRows", () => {
  it("lists motor and property with their own SI in Red and CI10", () => {
    const rows = lineRows(run(), "GI");
    expect(rows.map((r) => r.segment)).toEqual(["GI_MOTOR", "GI_PROPERTY"]);
    const [motor, property] = rows;
    expect(motor!.si).toBe(5 * cr);
    expect(motor!.ci10).toBe(1);
    expect(property!.shifted.red).toBe(30 * cr);
    expect(property!.shifted.redBaseline).toBe(10 * cr);
    expect(lineRows(run(), "NBFC")).toEqual([]);
  });
});

describe("topDistrictsByLoss", () => {
  it("ranks districts by AAL with drivers, SI in Red both ways and partial flags", () => {
    const top = topDistrictsByLoss(run(), "GI", HAZARD);
    for (let i = 1; i < top.length; i++) {
      expect(top[i - 1]!.loss).toBeGreaterThanOrEqual(top[i]!.loss);
    }
    const d2 = top.find((t) => t.code === "D2")!;
    expect(d2.siRed).toBe(20 * cr);
    expect(d2.siRedBaseline).toBe(0);
    const sum = d2.drivers.reduce((s, d) => s + d.points, 0);
    expect(sum).toBeCloseTo(d2.score!, 9);
    const island = top.find((t) => t.code === "553")!;
    expect(island.partial).toBe(true);
    expect(island.missing).toEqual(["rain"]);
    expect(topDistrictsByLoss(run(), "GI", null, 2)).toHaveLength(2);
  });
});

describe("siBubbles", () => {
  it("sizes bubbles by area, skips districts without SI or centroid, largest first", () => {
    const bubbles = siBubbles(
      new Map([
        ["D1", 100],
        ["D2", 25],
        ["D3", 400],
        ["553", 0],
      ]),
      HAZARD,
      20,
    );
    expect(bubbles.map((b) => b.code)).toEqual(["D1", "D2"]);
    // D3 (no centroid) still sets the scale.
    expect(bubbles[0]!.radius).toBeCloseTo(20 * Math.sqrt(100 / 400), 12);
    expect(bubbles[1]!.radius).toBeCloseTo(20 * Math.sqrt(25 / 400), 12);
    expect(bubbles[0]!.latLng).toEqual([20, 80]);
    expect(siBubbles(new Map(), HAZARD)).toEqual([]);
  });
});
