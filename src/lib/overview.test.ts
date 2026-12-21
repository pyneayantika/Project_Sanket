import { describe, expect, it } from "vitest";
import { MAP } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import { aggregate, type ExposureResult } from "@/engine/aggregate";
import {
  entityBandBars,
  hotspotFill,
  hotspotRows,
  overviewHeadline,
  overviewKpis,
  redExposureInsight,
  topDistrictsByScore,
} from "@/lib/overview";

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

function output(
  rows: ExposureResult[],
  mode: "chronic" | "event" = "chronic",
): EngineOutput {
  return {
    ...aggregate(rows),
    explain: {},
    explainByEntity: {},
    excluded: { rows: 0, exposure: 0, districts: [] },
    meta: {
      methodologyVersion: "0.9",
      dataVersion: "v0.1",
      customAssumptions: false,
      computedAt: "2026-12-17T00:00:00Z",
      mode,
      horizon: "baseline",
      scenario: "delayed",
      illustrativeClaims: true,
    },
  };
}

const ROWS = [
  row({ exposure: 100, crs: 80, deltaEcl: 3 }),
  row({
    entity: "HFC",
    segment: "HFC_HOME",
    exposure: 300,
    crs: 20,
    deltaEcl: 2,
  }),
  row({
    entity: "GI",
    segment: "GI_PROPERTY",
    exposure: 200,
    crs: 60,
    insuranceLoss: 5,
  }),
  row({ entity: "GI", segment: "GI_MOTOR", exposure: 50, crs: null }),
];

describe("overviewKpis (PRD M4)", () => {
  it("reads group exposure, EWCRS, CI10 and loss from the engine", () => {
    const out = output(ROWS);
    const k = overviewKpis(out);
    expect(k.exposure).toBe(650);
    expect(k.lendingExposure).toBe(400);
    expect(k.insuranceExposure).toBe(250);
    expect(k.ewcrs).toBe(out.group.ewcrs);
    expect(k.band).toBe(out.group.band);
    expect(k.ci10).toBe(out.group.concentration.ci10);
    expect(k.loss).toBe(10);
    expect(k.deltaEcl).toBe(5);
    expect(k.insuranceLoss).toBe(5);
    expect(k.unscoredExposure).toBe(50);
  });

  it("labels the insurance loss AAL in chronic mode and event claims in event mode", () => {
    expect(overviewKpis(output(ROWS)).lossLabel).toBe("ΔECL + AAL");
    const ev = overviewKpis(output(ROWS, "event"));
    expect(ev.insuranceLossLabel).toBe("event claims");
    expect(ev.lossLabel).toBe("ΔECL + event claims");
  });
});

describe("entityBandBars (PRD M4)", () => {
  it("lists every entity in order with band parts that add up to its exposure", () => {
    const bars = entityBandBars(output(ROWS));
    expect(bars.map((b) => b.entity)).toEqual(["NBFC", "HFC", "GI"]);
    const gi = bars[2]!;
    expect(gi.label).toBe("General insurance");
    expect(gi.parts).toEqual({ red: 0, amber: 200, green: 0, noData: 50 });
    expect(gi.shares.amber).toBeCloseTo(0.8, 12);
    expect(gi.shares.noData).toBeCloseTo(0.2, 12);
    expect(bars[0]!.parts.red).toBe(100);
    expect(bars[1]!.parts.green).toBe(300);
  });

  it("shows an entity with no exposure as an empty bar, not a division by zero", () => {
    const bars = entityBandBars(output([row({})]));
    const gi = bars.find((b) => b.entity === "GI")!;
    expect(gi.exposure).toBe(0);
    expect(Object.values(gi.shares)).toEqual([0, 0, 0, 0]);
  });
});

describe("hotspotRows (§6.5)", () => {
  const hazard = [
    { district_code: "D1", district_name: "Alpha", state_name: "State A" },
  ] as unknown as DistrictHazard[];

  it("names each hotspot and lists every entity's exposure and top-decile flag", () => {
    const rows = hotspotRows(
      [
        {
          district_code: "D1",
          score: 82,
          entities: ["NBFC", "GI"],
          exposureByEntity: { NBFC: 10, GI: 5 },
          exposure: 15,
        },
      ],
      hazard,
    );
    expect(rows).toEqual([
      {
        code: "D1",
        name: "Alpha",
        state: "State A",
        score: 82,
        band: "red",
        exposure: 15,
        byEntity: [
          { entity: "NBFC", exposure: 10, topDecile: true },
          { entity: "HFC", exposure: 0, topDecile: false },
          { entity: "GI", exposure: 5, topDecile: true },
        ],
      },
    ]);
  });

  it("falls back to the code when the district is not in the hazard file", () => {
    const [r] = hotspotRows(
      [
        {
          district_code: "X9",
          score: 75,
          entities: ["NBFC", "HFC"],
          exposureByEntity: { NBFC: 1, HFC: 1 },
          exposure: 2,
        },
      ],
      null,
    );
    expect(r!.name).toBe("X9");
    expect(r!.state).toBe("");
  });
});

describe("hotspotFill", () => {
  it("colours hotspots Red and every other district pale", () => {
    const set = new Set(["D1"]);
    expect(hotspotFill("D1", set)).toBe(MAP.colours.red);
    expect(hotspotFill("D2", set)).toBe(MAP.colours.notAnalysed);
    expect(hotspotFill(null, set)).toBe(MAP.colours.notAnalysed);
  });
});

describe("Overview headline (ADR-083)", () => {
  const cr = 1e7;
  const rows = [
    row({
      entity: "GI",
      segment: "GI_PROPERTY",
      district_code: "D1",
      exposure: 60 * cr,
      crs: 90,
    }),
    row({
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "D1",
      exposure: 30 * cr,
      crs: 80,
    }),
    row({
      entity: "NBFC",
      segment: "NBFC_MSME",
      district_code: "D2",
      exposure: 10 * cr,
      crs: 75,
    }),
    row({
      entity: "NBFC",
      segment: "NBFC_MSME",
      district_code: "D3",
      exposure: 100 * cr,
      crs: 20,
    }),
  ];

  it("totals Red exposure and ranks the entities that carry it", () => {
    const insight = redExposureInsight(output(rows));
    expect(insight.red).toBe(100 * cr);
    expect(insight.share).toBeCloseTo(0.5);
    expect(insight.entities.map((e) => e.entity)).toEqual([
      "GI",
      "HFC",
      "NBFC",
    ]);
    expect(insight.entities[0]!.shareOfRed).toBeCloseTo(0.6);
  });

  it("says where the Red exposure sits, who carries it, and the largest hotspot", () => {
    const { headline, detail } = overviewHeadline(
      redExposureInsight(output(rows)),
      "Chennai",
    );
    expect(headline).toBe(
      "₹100.00 cr, 50.0% of group exposure, sits in Red districts.",
    );
    expect(detail).toBe(
      "General insurance and housing finance carry 90% of it. Chennai is the largest group hotspot, where losses in more than one entity are likely to coincide.",
    );
  });

  it("handles one or two carriers, no hotspot, and no Red at all", () => {
    const two = overviewHeadline(
      redExposureInsight(output(rows.slice(0, 2))),
      null,
    );
    expect(two.detail).toBe(
      "General insurance and housing finance carry all of it. No district is a group hotspot.",
    );
    const one = overviewHeadline(
      redExposureInsight(output(rows.slice(2, 4))),
      null,
    );
    expect(one.detail).toMatch(/^NBFC lending carries all of it\./);
    const none = redExposureInsight(output(rows.slice(3)));
    expect(none).toEqual({ red: 0, share: 0, entities: [] });
    expect(overviewHeadline(none, null)).toEqual({
      headline: "No group exposure sits in Red districts.",
      detail: "No district is a group hotspot.",
    });
    expect(overviewHeadline(none, "Pune").detail).toBe(
      "Pune is the largest group hotspot.",
    );
    expect(redExposureInsight(output([])).share).toBe(0);
  });

  it("lists the highest group scores with names, ties by code", () => {
    const hazard = [
      {
        district_code: "D1",
        district_name: "Chennai",
        state_name: "Tamil Nadu",
      },
      { district_code: "D2", district_name: "Puri", state_name: "Odisha" },
    ] as unknown as DistrictHazard[];
    const top = topDistrictsByScore(output(rows), hazard, 2);
    expect(top.map((d) => d.name)).toEqual(["Chennai", "Puri"]);
    expect(top[0]).toMatchObject({ state: "Tamil Nadu", band: "red" });
    const tied = topDistrictsByScore(
      output([
        row({ district_code: "B", crs: 50 }),
        row({ district_code: "A", crs: 50 }),
      ]),
      null,
      5,
    );
    expect(tied.map((d) => [d.code, d.name, d.state])).toEqual([
      ["A", "A", ""],
      ["B", "B", ""],
    ]);
    expect(topDistrictsByScore(output(rows), null, 0)).toEqual([]);
  });
});
