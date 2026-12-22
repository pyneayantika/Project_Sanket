/** Entities charts (ADR-086): band split, PD histogram, ΔECL by horizon. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { HORIZONS, LENDING_CHARTS, RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineInput } from "@/engine";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import {
  bandSlices,
  deltaEclByHorizon,
  horizonInputs,
  pdHistogram,
} from "@/lib/lending-charts";

const cr = RUPEES_PER_CRORE;
const hazard = [
  districtHazard("101", { heat: 80, rain: 90, cyclone: 60 }),
  districtHazard("102", { heat: 20, rain: 30, cyclone: 0 }),
  districtHazard("103", { heat: 50, rain: 50, cyclone: 50 }),
];

const input: EngineInput = {
  hazard,
  loans: [
    loan({ district_code: "101", ead_inr: 10 * cr, pd_base: 0.03 }),
    loan({
      loan_id: "L2",
      district_code: "102",
      ead_inr: 30 * cr,
      pd_base: 0.015,
    }),
    loan({
      loan_id: "L3",
      district_code: "103",
      ead_inr: 20 * cr,
      pd_base: 0.2,
    }),
    loan({
      loan_id: "H1",
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "101",
      ead_inr: 50 * cr,
      pd_base: 0.01,
      lgd_base: 0.25,
      secured: true,
    }),
  ],
  policies: [],
  context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
  meta: { dataVersion: "v0.1", computedAt: "2026-12-22T00:00:00Z" },
};
const output = runEngine(input);

describe("bandSlices", () => {
  it("splits the entity's EAD by band, Red first, shares adding to 1", () => {
    const s = bandSlices(output, "NBFC");
    expect(s.map((x) => x.key)).toEqual(["red", "amber", "green", "noData"]);
    const total = s.reduce((a, x) => a + x.exposure, 0);
    expect(total).toBeCloseTo(60 * cr);
    expect(s.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1);
  });

  it("is all zero for an entity without loans", () => {
    expect(bandSlices(output, "GI").every((x) => x.share === 0)).toBe(true);
  });
});

describe("pdHistogram", () => {
  it("counts each district once on base PD and once with climate", () => {
    const bins = pdHistogram(output, "NBFC");
    expect(bins).toHaveLength(LENDING_CHARTS.pdBins);
    expect(bins.reduce((a, b) => a + b.base, 0)).toBe(3);
    expect(bins.reduce((a, b) => a + b.climate, 0)).toBe(3);
    // 1.5 % → bin 1, 3 % → bin 3 (not 2), 20 % → the open last bin.
    expect(bins[1]!.base).toBe(1);
    expect(bins[3]!.base).toBe(1);
    expect(bins.at(-1)).toMatchObject({ to: null, base: 1 });
  });

  it("puts every PD in exactly one bin", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.99, noNaN: true }), (pd) => {
        const one = runEngine({
          ...input,
          loans: [loan({ district_code: "102", ead_inr: cr, pd_base: pd })],
        });
        const bins = pdHistogram(one, "NBFC");
        expect(bins.reduce((a, b) => a + b.base, 0)).toBe(1);
        const i = bins.findIndex((b) => b.base === 1);
        const b = bins[i]!;
        expect(pd).toBeGreaterThanOrEqual(b.from - 1e-9);
        if (b.to !== null) expect(pd).toBeLessThan(b.to + 1e-9);
      }),
      { numRuns: 50 },
    );
  });
});

describe("ΔECL by horizon", () => {
  it("builds one chronic run per horizon on the header's scenario", () => {
    const runs = horizonInputs(
      {
        ...input,
        context: {
          mode: "event",
          horizon: "2030",
          scenario: "orderly",
          event: { peril: "rain", intensity: 90, footprint: ["101"] },
        },
      },
      "hothouse",
    );
    expect(runs.map((r) => r.context)).toEqual(
      HORIZONS.map((horizon) => ({
        mode: "chronic",
        horizon,
        scenario: "hothouse",
      })),
    );
  });

  it("reads each lending entity's ΔECL from each run, in horizon order", () => {
    const outputs = horizonInputs(input, "hothouse").map(runEngine);
    const m = deltaEclByHorizon(outputs, ["NBFC", "HFC"]);
    const nbfc = m.get("NBFC")!;
    expect(nbfc.map((x) => x.horizon)).toEqual([...HORIZONS]);
    expect(nbfc[0]!.deltaEcl).toBeCloseTo(
      output.byEntity.find((e) => e.entity === "NBFC")!.deltaEcl,
    );
    expect(m.get("HFC")).toHaveLength(HORIZONS.length);
  });
});
