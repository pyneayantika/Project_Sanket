/**
 * Aggregation (ROADMAP 2.5): METHODOLOGY.md §6.5, A-23 and A-24 (v0.7).
 * Golden G-04; properties P-04 (sums agree), P-05 (deterministic), P-09 (loan vs aggregated).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RUPEES_PER_CRORE } from "@/config";
import type { EntityCode, SegmentCode } from "@/config";
import {
  aggregate,
  concentrationIndex,
  districtScores,
  groupHotspots,
  topDecileDistricts,
  totals,
} from "@/engine/aggregate";
import type { ExposureResult } from "@/engine/aggregate";
import { creditLoss } from "@/engine/credit";
import type { CreditExposure } from "@/engine/credit";
import { eventPerilScores } from "@/engine/hazard";
import { eventClaims } from "@/engine/insurance";

const crore = (inr: number) => inr / RUPEES_PER_CRORE;

const row = (over: Partial<ExposureResult>): ExposureResult => ({
  entity: "NBFC",
  segment: "NBFC_MSME",
  district_code: "D1",
  exposure: 100,
  crs: 50,
  eclBase: 0,
  eclClimate: 0,
  deltaEcl: 0,
  insuranceLoss: 0,
  partial: false,
  ...over,
});

describe("golden G-04 (TESTING.md §2)", () => {
  it("group event loss = G-01 + G-02 + G-03 = 4.865844 cr", () => {
    const event = {
      peril: "cyclone" as const,
      intensity: 85,
      footprint: ["D1"],
    };
    const scores = eventPerilScores("D1", event);
    const msme = creditLoss(
      {
        segment: "NBFC_MSME",
        ead_inr: 50 * RUPEES_PER_CRORE,
        pd_base: 0.03,
        lgd_base: 0.6,
        secured: false,
        collateral_insured: false,
      },
      scores,
    );
    const home = creditLoss(
      {
        segment: "HFC_HOME",
        ead_inr: 80 * RUPEES_PER_CRORE,
        pd_base: 0.01,
        lgd_base: 0.25,
        secured: true,
        collateral_insured: false,
      },
      scores,
    );
    const property = eventClaims(
      {
        segment: "GI_PROPERTY",
        district_code: "D1",
        sum_insured_inr: 50 * RUPEES_PER_CRORE,
      },
      event,
    );
    const rows = [
      row({
        entity: "NBFC",
        segment: "NBFC_MSME",
        exposure: 50 * RUPEES_PER_CRORE,
        ...msme,
      }),
      row({
        entity: "HFC",
        segment: "HFC_HOME",
        exposure: 80 * RUPEES_PER_CRORE,
        ...home,
      }),
      row({
        entity: "GI",
        segment: "GI_PROPERTY",
        exposure: 50 * RUPEES_PER_CRORE,
        insuranceLoss: property.claims,
      }),
    ];
    expect(crore(aggregate(rows).group.loss)).toBeCloseTo(4.865844, 6);
  });
});

describe("totals (§6.5)", () => {
  it("sums money and weights EWCRS by exposure", () => {
    const t = totals([
      row({ exposure: 100, crs: 80, deltaEcl: 5, eclBase: 10, eclClimate: 15 }),
      row({ exposure: 300, crs: 40, insuranceLoss: 7, partial: true }),
    ]);
    expect(t).toMatchObject({
      exposure: 400,
      deltaEcl: 5,
      insuranceLoss: 7,
      loss: 12,
      eclBase: 10,
      eclClimate: 15,
      rows: 2,
      partialRows: 1,
      unscoredExposure: 0,
    });
    expect(t.ewcrs).toBeCloseTo((100 * 80 + 300 * 40) / 400, 12);
    expect(t.band).toBe("amber");
  });

  it("leaves unscored exposure out of EWCRS and reports it", () => {
    const t = totals([
      row({ exposure: 100, crs: 90 }),
      row({ exposure: 50, crs: null }),
    ]);
    expect(t.ewcrs).toBe(90);
    expect(t.unscoredExposure).toBe(50);
  });

  it("splits exposure by the RAG band of each row's own CRS (§6.6)", () => {
    const t = totals([
      row({ exposure: 10, crs: 39.99 }),
      row({ exposure: 20, crs: 40 }),
      row({ exposure: 30, crs: 70 }),
      row({ exposure: 40, crs: 70.01 }),
      row({ exposure: 5, crs: null }),
    ]);
    expect(t.exposureByBand).toEqual({ green: 10, amber: 50, red: 40 });
    expect(t.unscoredExposure).toBe(5);
  });

  it("bands by row, not by the district's blended score", () => {
    // Same district: a Red segment and a Green one. The district EWCRS is Amber, but the
    // Red row's exposure stays Red (SI in Red, §6.6).
    const t = totals([
      row({ district_code: "D", exposure: 100, crs: 90 }),
      row({ district_code: "D", exposure: 100, crs: 10 }),
    ]);
    expect(t.band).toBe("amber");
    expect(t.exposureByBand).toEqual({ green: 100, amber: 0, red: 100 });
  });

  it("averages PD and LGD weighted by EAD over lending rows only (§6.3, A-27)", () => {
    const t = totals([
      row({
        exposure: 100,
        credit: {
          pdBase: 0.02,
          pdClimate: 0.03,
          lgdBase: 0.4,
          lgdClimate: 0.5,
        },
      }),
      row({
        exposure: 300,
        credit: {
          pdBase: 0.06,
          pdClimate: 0.09,
          lgdBase: 0.2,
          lgdClimate: 0.2,
        },
      }),
      row({ entity: "GI", segment: "GI_MOTOR", exposure: 1000 }),
    ]);
    expect(t.lendingExposure).toBe(400);
    expect(t.avgPdBase).toBeCloseTo((100 * 0.02 + 300 * 0.06) / 400, 12);
    expect(t.avgPdClimate).toBeCloseTo((100 * 0.03 + 300 * 0.09) / 400, 12);
    expect(t.avgLgdBase).toBeCloseTo((100 * 0.4 + 300 * 0.2) / 400, 12);
    expect(t.avgLgdClimate).toBeCloseTo((100 * 0.5 + 300 * 0.2) / 400, 12);
  });

  it("leaves the averages undefined without lending EAD", () => {
    const t = totals([row({ entity: "GI", segment: "GI_MOTOR" })]);
    expect(t.lendingExposure).toBe(0);
    expect(t.avgPdBase).toBeNull();
    expect(t.avgLgdClimate).toBeNull();
  });

  it("rejects a rate outside [0, 1]", () => {
    expect(() =>
      totals([
        row({
          credit: {
            pdBase: 1.2,
            pdClimate: 1.2,
            lgdBase: 0.4,
            lgdClimate: 0.4,
          },
        }),
      ]),
    ).toThrow(/pdBase must be between 0 and 1/);
  });

  it("bands the baseline score too, falling back to crs when there is none (§6.6)", () => {
    const t = totals([
      row({ exposure: 10, crs: 85, crsBaseline: 80 }),
      row({ exposure: 20, crs: 75, crsBaseline: 60 }),
      row({ exposure: 40, crs: 30, crsBaseline: null }),
      row({ exposure: 5, crs: 90 }),
    ]);
    expect(t.exposureByBand).toEqual({ green: 40, amber: 0, red: 35 });
    expect(t.exposureByBandBaseline).toEqual({ green: 0, amber: 20, red: 15 });
  });

  it("rejects a baseline score outside 0–100", () => {
    expect(() => totals([row({ crsBaseline: 101 })])).toThrow(
      /crs must be between 0 and 100/,
    );
  });

  it("gives zero bands for no rows", () => {
    expect(totals([]).exposureByBand).toEqual({ green: 0, amber: 0, red: 0 });
  });

  it("keeps a small scored row next to a large unscored one", () => {
    // Scored exposure is summed, not taken as exposure − unscored (1e9 + 1e-8 − 1e9 = 0).
    const t = totals([
      row({ exposure: 1e9, crs: null }),
      row({ exposure: 1e-8, crs: 75 }),
    ]);
    expect(t.ewcrs).toBe(75);
    expect(t.band).toBe("red");
  });

  it("returns a null EWCRS for no rows, zero exposure or nothing scored", () => {
    expect(totals([]).ewcrs).toBeNull();
    expect(totals([row({ exposure: 0 })]).ewcrs).toBeNull();
    expect(totals([row({ crs: null })]).band).toBeNull();
  });

  it("keeps EWCRS on a band edge when every score sits on it", () => {
    const rows = [0.1, 0.2, 0.7].map((e) => row({ exposure: e, crs: 40 }));
    expect(totals(rows).band).toBe("amber");
  });

  it("rejects negative exposure and out-of-range scores", () => {
    expect(() => totals([row({ exposure: -1 })])).toThrow(RangeError);
    expect(() => totals([row({ crs: 101 })])).toThrow(RangeError);
    expect(() => totals([row({ crs: Number.NaN })])).toThrow(RangeError);
  });
});

describe("districtScores (A-23)", () => {
  it("is the exposure-weighted CRS of the segments in each district", () => {
    const scores = districtScores([
      row({
        district_code: "D1",
        exposure: 300,
        crs: 80,
        segment: "NBFC_MSME",
      }),
      row({
        district_code: "D1",
        exposure: 100,
        crs: 20,
        segment: "GI_MOTOR",
        entity: "GI",
      }),
      row({ district_code: "D2", exposure: 0, crs: 90 }),
    ]);
    expect(scores.get("D1")).toBeCloseTo(65, 12);
    expect(scores.has("D2")).toBe(false);
  });
});

describe("concentrationIndex (CI10, §6.5)", () => {
  it("is the share of exposure in the N districts with the highest group score", () => {
    const rows = [
      row({ district_code: "A", crs: 90, exposure: 10 }),
      row({ district_code: "B", crs: 80, exposure: 30 }),
      row({ district_code: "C", crs: 10, exposure: 60 }),
    ];
    expect(concentrationIndex(rows, 2)).toEqual({
      ci10: 0.4,
      topDistricts: ["A", "B"],
    });
  });

  it("breaks score ties by district code", () => {
    const rows = ["C", "A", "B"].map((d) => row({ district_code: d, crs: 50 }));
    expect(concentrationIndex(rows, 2).topDistricts).toEqual(["A", "B"]);
  });

  it("takes every district when there are 10 or fewer, and 0 for no exposure", () => {
    expect(
      concentrationIndex([row({}), row({ district_code: "D2" })]).ci10,
    ).toBe(1);
    expect(concentrationIndex([]).ci10).toBe(0);
  });
});

describe("topDecileDistricts (A-24)", () => {
  const book = (exposures: number[]) =>
    exposures.map((e, i) => row({ district_code: `D${i + 1}`, exposure: e }));

  it("keeps ceil(10%) of the exposed districts", () => {
    // 11 exposed districts → ceil(1.1) = 2.
    const rows = book([110, 100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
    expect([...topDecileDistricts(rows)].sort()).toEqual(["D1", "D2"]);
  });

  it("ignores districts with no exposure and includes ties at the cut-off", () => {
    const rows = book([50, 50, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // 3 exposed → keep 1, but D1 and D2 tie.
    expect([...topDecileDistricts(rows)].sort()).toEqual(["D1", "D2"]);
  });

  it("sums an entity's rows per district before ranking", () => {
    const rows = [
      row({ district_code: "A", exposure: 30 }),
      row({ district_code: "A", exposure: 30, segment: "NBFC_2W" }),
      row({ district_code: "B", exposure: 50 }),
    ];
    expect([...topDecileDistricts(rows)]).toEqual(["A"]);
  });

  it("is empty when nothing is exposed", () => {
    expect(topDecileDistricts([row({ exposure: 0 })]).size).toBe(0);
  });
});

describe("groupHotspots (§6.5)", () => {
  // Each entity's book: one big district (top decile) plus 9 small ones.
  const entityBook = (
    entity: EntityCode,
    segment: SegmentCode,
    big: string,
    crs = 80,
  ) => [
    row({ entity, segment, district_code: big, exposure: 1000, crs }),
    ...Array.from({ length: 9 }, (_, i) =>
      row({
        entity,
        segment,
        district_code: `${entity}-${i}`,
        exposure: 10,
        crs: 20,
      }),
    ),
  ];

  it("flags a Red district in the top decile of 2 entities", () => {
    const rows = [
      ...entityBook("NBFC", "NBFC_MSME", "X"),
      ...entityBook("HFC", "HFC_HOME", "X"),
      ...entityBook("GI", "GI_PROPERTY", "Y"),
    ];
    const hotspots = groupHotspots(rows);
    expect(hotspots).toHaveLength(1);
    expect(hotspots[0]).toMatchObject({
      district_code: "X",
      entities: ["HFC", "NBFC"],
      exposureByEntity: { NBFC: 1000, HFC: 1000 },
      exposure: 2000,
    });
    expect(hotspots[0]!.score).toBe(80);
  });

  it("needs Red: a district at exactly 70 is not a hotspot", () => {
    const rows = [
      ...entityBook("NBFC", "NBFC_MSME", "X", 70),
      ...entityBook("HFC", "HFC_HOME", "X", 70),
    ];
    expect(groupHotspots(rows)).toEqual([]);
  });

  it("needs 2 entities: top decile for one entity only is not a hotspot", () => {
    const rows = [
      ...entityBook("NBFC", "NBFC_MSME", "X"),
      ...entityBook("HFC", "HFC_HOME", "Z"),
    ];
    expect(groupHotspots(rows)).toEqual([]);
  });

  it("uses the group score, so low-hazard exposure can pull a district out of Red (A-23)", () => {
    const rows = [
      ...entityBook("NBFC", "NBFC_MSME", "X", 90),
      ...entityBook("HFC", "HFC_HOME", "X", 40),
    ];
    // (1000 × 90 + 1000 × 40) / 2000 = 65: Amber.
    expect(groupHotspots(rows)).toEqual([]);
  });

  it("sorts hotspots by exposure, largest first", () => {
    const two = (d: string, e: number) => [
      row({ entity: "NBFC", district_code: d, exposure: e, crs: 90 }),
      row({
        entity: "HFC",
        segment: "HFC_HOME",
        district_code: d,
        exposure: e,
        crs: 90,
      }),
    ];
    // With 2 districts per entity, ceil(0.2) = 1 per entity; ties keep both.
    const hotspots = groupHotspots([...two("A", 5), ...two("B", 5)]);
    expect(hotspots.map((h) => h.district_code)).toEqual(["A", "B"]);
  });
});

describe("aggregate", () => {
  it("returns roll-ups ordered by key", () => {
    const rows = [
      row({ district_code: "D2", segment: "HFC_HOME", entity: "HFC" }),
      row({ district_code: "D1" }),
    ];
    const out = aggregate(rows);
    expect(out.byDistrict.map((d) => d.district_code)).toEqual(["D1", "D2"]);
    expect(out.bySegment.map((s) => s.segment)).toEqual([
      "HFC_HOME",
      "NBFC_MSME",
    ]);
    expect(out.byEntity.map((e) => e.entity)).toEqual(["HFC", "NBFC"]);
  });

  it("rolls up each segment by district", () => {
    const rows = [
      row({ district_code: "D2", exposure: 5 }),
      row({ district_code: "D1", exposure: 7, deltaEcl: 2 }),
      row({ district_code: "D1", exposure: 3, deltaEcl: 1 }),
      row({ district_code: "D1", segment: "NBFC_2W", exposure: 4 }),
    ];
    const out = aggregate(rows);
    expect(
      out.bySegmentDistrict.map((r) => [
        r.segment,
        r.district_code,
        r.exposure,
        r.deltaEcl,
      ]),
    ).toEqual([
      ["NBFC_2W", "D1", 4, 0],
      ["NBFC_MSME", "D1", 10, 3],
      ["NBFC_MSME", "D2", 5, 0],
    ]);
  });

  it("rolls up each entity by district", () => {
    const rows = [
      row({ district_code: "D2", exposure: 5 }),
      row({ district_code: "D1", exposure: 7, deltaEcl: 2 }),
      row({ district_code: "D1", exposure: 3, segment: "NBFC_2W" }),
      row({ district_code: "D1", entity: "GI", segment: "GI_MOTOR" }),
    ];
    const out = aggregate(rows);
    expect(
      out.byEntityDistrict.map((r) => [r.entity, r.district_code, r.exposure]),
    ).toEqual([
      ["GI", "D1", 100],
      ["NBFC", "D1", 10],
      ["NBFC", "D2", 5],
    ]);
    expect(out.byEntityDistrict[1]!.deltaEcl).toBe(2);
  });

  it("gives each segment and entity its own CI10", () => {
    const rows = [
      row({ district_code: "D1", exposure: 30, crs: 90 }),
      row({ district_code: "D2", exposure: 70, crs: 10 }),
      row({
        district_code: "D2",
        entity: "GI",
        segment: "GI_MOTOR",
        exposure: 50,
        crs: 80,
      }),
    ];
    const out = aggregate(rows);
    const msme = out.bySegment.find((s) => s.segment === "NBFC_MSME")!;
    expect(msme.concentration).toEqual(concentrationIndex(rows.slice(0, 2)));
    const gi = out.byEntity.find((e) => e.entity === "GI")!;
    expect(gi.concentration).toEqual({ ci10: 1, topDistricts: ["D2"] });
  });
});

// Properties
const ENTITY_SEGMENTS: [EntityCode, SegmentCode][] = [
  ["NBFC", "NBFC_MSME"],
  ["NBFC", "NBFC_2W"],
  ["HFC", "HFC_HOME"],
  ["GI", "GI_MOTOR"],
  ["GI", "GI_PROPERTY"],
];
const money = fc.double({ min: 0, max: 1e9, noNaN: true });
const rowArb: fc.Arbitrary<ExposureResult> = fc
  .record({
    es: fc.constantFrom(...ENTITY_SEGMENTS),
    district_code: fc.constantFrom("D1", "D2", "D3", "D4", "D5"),
    exposure: money,
    crs: fc.option(fc.double({ min: 0, max: 100, noNaN: true }), { nil: null }),
    eclBase: money,
    deltaEcl: money,
    insuranceLoss: money,
    partial: fc.boolean(),
    pd: fc.double({ min: 0, max: 1, noNaN: true }),
    pdUp: fc.double({ min: 0, max: 1, noNaN: true }),
    lgd: fc.double({ min: 0, max: 1, noNaN: true }),
    lgdUp: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map(({ es, pd, pdUp, lgd, lgdUp, ...r }) => ({
    ...r,
    entity: es[0],
    segment: es[1],
    eclClimate: r.eclBase + r.deltaEcl,
    ...(es[0] === "GI"
      ? {}
      : {
          credit: {
            pdBase: pd,
            pdClimate: pd + (1 - pd) * pdUp,
            lgdBase: lgd,
            lgdClimate: lgd + (1 - lgd) * lgdUp,
          },
        }),
  }));

describe("aggregate properties (TESTING.md §3)", () => {
  it("P-04 district, segment and entity sums equal the group total", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 40 }), (rows) => {
        const out = aggregate(rows);
        for (const key of [
          "exposure",
          "eclBase",
          "eclClimate",
          "deltaEcl",
          "insuranceLoss",
          "loss",
        ] as const) {
          const g = out.group[key];
          const tol = 1e-6 * Math.max(1, g);
          for (const level of [out.byDistrict, out.bySegment, out.byEntity]) {
            const sum = level.reduce((s, x) => s + x[key], 0);
            expect(Math.abs(sum - g)).toBeLessThanOrEqual(tol);
          }
        }
      }),
    );
  });

  it("EWCRS stays within 0–100 and hotspots are always Red", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 40 }), (rows) => {
        const out = aggregate(rows);
        for (const t of [out.group, ...out.byDistrict]) {
          if (t.ewcrs !== null) {
            expect(t.ewcrs).toBeGreaterThanOrEqual(0);
            expect(t.ewcrs).toBeLessThanOrEqual(100);
          }
        }
        for (const h of out.group.hotspots) {
          expect(h.score).toBeGreaterThan(70);
          expect(h.entities.length).toBeGreaterThanOrEqual(2);
        }
        expect(out.group.concentration.ci10).toBeGreaterThanOrEqual(0);
        expect(out.group.concentration.ci10).toBeLessThanOrEqual(1 + 1e-12);
      }),
    );
  });

  it("bands plus unscored exposure add up to exposure, at every level", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 40 }), (rows) => {
        const out = aggregate(rows);
        for (const t of [
          out.group,
          ...out.byDistrict,
          ...out.bySegment,
          ...out.byEntity,
        ]) {
          const { green, amber, red } = t.exposureByBand;
          const sum = green + amber + red + t.unscoredExposure;
          expect(Math.abs(sum - t.exposure)).toBeLessThanOrEqual(
            1e-9 * Math.max(1, t.exposure),
          );
          for (const v of [green, amber, red]) {
            expect(v).toBeGreaterThanOrEqual(0);
          }
        }
      }),
    );
  });

  it("entity-by-district totals add up to each entity's totals", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 40 }), (rows) => {
        const out = aggregate(rows);
        for (const e of out.byEntity) {
          const parts = out.byEntityDistrict.filter(
            (r) => r.entity === e.entity,
          );
          const sum = (k: "exposure" | "deltaEcl" | "insuranceLoss") =>
            parts.reduce((s, r) => s + r[k], 0);
          for (const k of ["exposure", "deltaEcl", "insuranceLoss"] as const) {
            expect(Math.abs(sum(k) - e[k])).toBeLessThanOrEqual(
              1e-9 * Math.max(1, e[k]),
            );
          }
        }
      }),
    );
  });

  it("average climate PD and LGD stay in [0, 1] and never below base (A-22, A-27)", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 40 }), (rows) => {
        const out = aggregate(rows);
        for (const t of [out.group, ...out.byEntity, ...out.byEntityDistrict]) {
          if (t.avgPdBase === null) {
            expect(t.lendingExposure).toBe(0);
            continue;
          }
          for (const v of [
            t.avgPdBase,
            t.avgPdClimate!,
            t.avgLgdBase!,
            t.avgLgdClimate!,
          ]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1 + 1e-12);
          }
          expect(t.avgPdClimate!).toBeGreaterThanOrEqual(t.avgPdBase - 1e-12);
          expect(t.avgLgdClimate!).toBeGreaterThanOrEqual(
            t.avgLgdBase! - 1e-12,
          );
        }
      }),
    );
  });

  it("P-05 deterministic", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 30 }), (rows) => {
        expect(aggregate(rows)).toEqual(aggregate(rows));
      }),
    );
  });

  it("P-09 loans and their aggregated row give the same district totals", () => {
    // An aggregated row carries EAD-weighted PD (DATA §3.4). ECL is linear in PD × EAD, so
    // the totals match when the loans share LGD and collateral flags and no cap binds.
    const loanArb = fc.record({
      ead_inr: fc.double({ min: 1, max: 1e8, noNaN: true }),
      pd_base: fc.double({ min: 0, max: 0.3, noNaN: true }),
    });
    fc.assert(
      fc.property(
        fc.array(loanArb, { minLength: 1, maxLength: 20 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.record({
          heat: fc.double({ min: 0, max: 100, noNaN: true }),
          rain: fc.double({ min: 0, max: 100, noNaN: true }),
          cyclone: fc.double({ min: 0, max: 100, noNaN: true }),
        }),
        (loans, lgd, scores) => {
          const base = {
            segment: "HFC_HOME" as const,
            lgd_base: lgd,
            secured: true,
            collateral_insured: false,
          };
          const toRow = (e: CreditExposure): ExposureResult => {
            const r = creditLoss(e, scores);
            return row({
              entity: "HFC",
              segment: "HFC_HOME",
              exposure: e.ead_inr,
              ...r,
            });
          };
          const loanRows = loans.map((l) => toRow({ ...base, ...l }));
          const ead = loans.reduce((s, l) => s + l.ead_inr, 0);
          const pd = loans.reduce((s, l) => s + l.pd_base * l.ead_inr, 0) / ead;
          const aggRow = toRow({
            ...base,
            ead_inr: ead,
            pd_base: Math.min(1, pd),
          });
          const a = aggregate(loanRows).byDistrict[0]!;
          const b = aggregate([aggRow]).byDistrict[0]!;
          for (const key of [
            "exposure",
            "eclBase",
            "eclClimate",
            "deltaEcl",
          ] as const) {
            expect(Math.abs(a[key] - b[key])).toBeLessThanOrEqual(
              1e-6 * Math.max(1, a[key]),
            );
          }
        },
      ),
    );
  });
});
