/** Event results (ROADMAP 4.2): waterfall and splits (METHODOLOGY §6.5). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineInput } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { eventResults } from "@/lib/event-results";

const cr = RUPEES_PER_CRORE;
const hazard = ["101", "102", "103"].map((c) =>
  districtHazard(c, { heat: 50, rain: 50, cyclone: 50 }),
);
const names = new Map([
  ["101", { district_name: "Alpha", state_name: "S1" }],
  ["102", { district_name: "Beta", state_name: "S1" }],
]);
const run = (
  loans: EngineInput["loans"],
  policies: EngineInput["policies"],
  footprint: string[],
  intensity = 85,
) =>
  runEngine({
    hazard,
    loans,
    policies,
    context: {
      mode: "event",
      horizon: "baseline",
      scenario: "delayed",
      event: { peril: "cyclone", intensity, footprint },
    },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
  });

// The worked example (G-01 to G-04) in district 101, plus a loan outside the footprint.
const G04 = {
  loans: [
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
      district_code: "101",
      ead_inr: 80 * cr,
      pd_base: 0.01,
      lgd_base: 0.25,
      secured: true,
    }),
    loan({
      loan_id: "L3",
      district_code: "103",
      ead_inr: 40 * cr,
      pd_base: 0.05,
      lgd_base: 0.5,
    }),
  ],
  policies: [policy({ district_code: "101", sum_insured_inr: 50 * cr })],
};

describe("eventResults", () => {
  const r = eventResults(
    run(G04.loans, G04.policies, ["101", "102"]),
    ["101", "102"],
    names,
  );

  it("group event loss is the worked example; base ECL counts footprint loans only", () => {
    expect(r.groupLoss / cr).toBeCloseTo(4.865844, 6);
    expect(r.deltaEcl / cr).toBeCloseTo(0.6885 + 0.177344, 6);
    expect(r.claims / cr).toBeCloseTo(4.0, 6);
    // 50 × 0.03 × 0.6 + 80 × 0.01 × 0.25 = 0.9 + 0.2; L3 (outside, ECL 1.0) left out.
    expect(r.baseEcl / cr).toBeCloseTo(1.1, 6);
    expect(r.totalWithBase / cr).toBeCloseTo(5.965844, 6);
    expect(r.footprintExposure / cr).toBeCloseTo(180, 6);
  });

  it("the waterfall steps join up and end at base + event loss", () => {
    const [base, d, c, total] = r.waterfall;
    expect(base!.from).toBe(0);
    expect(d!.from).toBe(base!.to);
    expect(c!.from).toBe(d!.to);
    expect(c!.to).toBeCloseTo(total!.to, 6);
    expect(total!.value).toBeCloseTo(r.totalWithBase, 6);
    expect(r.waterfall.map((s) => s.key)).toEqual([
      "base",
      "deltaEcl",
      "claims",
      "total",
    ]);
  });

  it("splits: entity, segment and district losses add up to the group, largest first", () => {
    for (const rows of [r.byEntity, r.bySegment, r.byDistrict]) {
      expect(rows.reduce((s, x) => s + x.loss, 0) / cr).toBeCloseTo(
        4.865844,
        6,
      );
      expect(rows.reduce((s, x) => s + (x.share ?? 0), 0)).toBeCloseTo(1, 9);
      expect(rows.map((x) => x.loss)).toEqual(
        [...rows.map((x) => x.loss)].sort((a, b) => b - a),
      );
    }
    expect(r.byEntity.map((e) => [e.key, e.label])).toEqual([
      ["GI", "General insurance"],
      ["NBFC", "NBFC lending"],
      ["HFC", "Housing finance"],
    ]);
    expect(r.byEntity.find((e) => e.key === "NBFC")!.exposure! / cr).toBe(50);
    expect(r.bySegment[0]).toMatchObject({
      key: "GI_PROPERTY",
      label: "Property",
      exposure: null,
    });
  });

  it("districts: only footprint districts with exposure, named; the rest counted", () => {
    expect(r.byDistrict.map((d) => [d.key, d.label])).toEqual([
      ["101", "Alpha, S1"],
    ]);
    expect(r.districtsWithoutExposure).toBe(1);
  });

  it("an event below Amber with no lending in the footprint: zero loss, shares null", () => {
    const z = eventResults(run([], G04.policies, ["101"], 30), ["101"], names);
    expect(z.groupLoss).toBe(0);
    expect(z.byDistrict[0]!.share).toBeNull();
  });

  it("property: district losses always add up to the group event loss", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            d: fc.constantFrom("101", "102", "103"),
            ead: fc.integer({ min: 0, max: 10 ** 9 }),
            pd: fc.double({ min: 0, max: 0.5, noNaN: true }),
          }),
          { maxLength: 20 },
        ),
        fc.subarray(["101", "102", "103"], { minLength: 1 }),
        fc.integer({ min: 0, max: 100 }),
        (rows, footprint, intensity) => {
          const loans = rows.map((x, i) =>
            loan({
              loan_id: `P${i}`,
              district_code: x.d,
              ead_inr: x.ead,
              pd_base: x.pd,
            }),
          );
          const out = eventResults(
            run(loans, [], footprint, intensity),
            footprint,
            names,
          );
          const sum = out.byDistrict.reduce((s, d) => s + d.loss, 0);
          expect(sum).toBeCloseTo(out.groupLoss, 2);
        },
      ),
      { numRuns: 60 },
    );
  });
});
