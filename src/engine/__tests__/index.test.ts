/**
 * Engine entry point (ROADMAP 2.7): ARCHITECTURE.md §4 contract, METHODOLOGY §6.5 (A-26, v0.9).
 */
import { describe, expect, it } from "vitest";
import {
  BETA,
  DAMAGE_RATIOS,
  EVENT_PRESETS,
  METHODOLOGY_VERSION,
  RUPEES_PER_CRORE,
} from "@/config";
import type { EngineContext } from "@/data/schemas";
import { creditLoss } from "@/engine/credit";
import {
  compositeScore,
  districtPerilScores,
  eventPerilScores,
  segmentHazardWeights,
} from "@/engine/hazard";
import type { EventSpec } from "@/engine/hazard";
import {
  annualExpectedLoss,
  climateShiftedExposure,
  eventClaims,
} from "@/engine/insurance";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  hazardWeightInputs,
  isCustomAssumptions,
  runEngine,
  scoreExposures,
} from "@/engine/index";
import type { EngineAssumptions } from "@/engine/index";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";

const HAZARD = [
  districtHazard(
    "101",
    { heat: 50, rain: 80, cyclone: 20 },
    { heat: 70, rain: 90, cyclone: 30 },
  ),
  districtHazard("102", { heat: 30, rain: null, cyclone: 60 }),
];
const CHRONIC: EngineContext = {
  mode: "chronic",
  horizon: "2050",
  scenario: "hothouse",
};
const EVENT: EventSpec = {
  peril: "cyclone",
  intensity: 85,
  footprint: ["101"],
};

const clone = (a: EngineAssumptions): EngineAssumptions => structuredClone(a);

describe("assumptions", () => {
  it("defaults are not custom, and an equal copy is not custom", () => {
    expect(isCustomAssumptions(DEFAULT_ENGINE_ASSUMPTIONS)).toBe(false);
    expect(isCustomAssumptions(clone(DEFAULT_ENGINE_ASSUMPTIONS))).toBe(false);
  });

  it("any edited value is custom: β, γ, a cap, a damage ratio or a frequency", () => {
    const edits: ((a: EngineAssumptions) => void)[] = [
      (a) => {
        (a.credit.beta.NBFC_MSME as { heat: number }).heat = 0.81;
      },
      (a) => {
        (a.credit.gamma.HFC_HOME as { rain: number }).rain += 0.01;
      },
      (a) => {
        a.credit.caps.upliftMax = 2.5;
      },
      (a) => {
        (a.insurance.damageRatios.GI_MOTOR.rain as { red: number }).red = 0.03;
      },
      (a) => {
        (a.insurance.frequency as { cyclone: number }).cyclone = 0.06;
      },
    ];
    for (const edit of edits) {
      const a = clone(DEFAULT_ENGINE_ASSUMPTIONS);
      edit(a);
      expect(isCustomAssumptions(a)).toBe(true);
    }
  });

  it("an added or missing key is custom", () => {
    const extra = clone(DEFAULT_ENGINE_ASSUMPTIONS) as unknown as Record<
      string,
      unknown
    >;
    extra.other = 1;
    expect(isCustomAssumptions(extra as unknown as EngineAssumptions)).toBe(
      true,
    );
    const missing = clone(DEFAULT_ENGINE_ASSUMPTIONS);
    delete (missing.credit.gamma as Record<string, unknown>).HFC_HOME;
    expect(isCustomAssumptions(missing)).toBe(true);
  });

  it("composite weights come from β and the damage ratios", () => {
    expect(hazardWeightInputs(DEFAULT_ENGINE_ASSUMPTIONS)).toEqual({
      beta: BETA,
      damageRatios: DAMAGE_RATIOS,
    });
  });
});

describe("scoreExposures", () => {
  it("chronic: losses and score from the selected horizon and scenario", () => {
    const l = loan({ segment: "HFC_HOME", entity: "HFC", secured: true });
    const p = policy();
    const { rows } = scoreExposures({
      hazard: HAZARD,
      loans: [l],
      policies: [p],
      context: CHRONIC,
    });
    const scores = districtPerilScores(HAZARD[0]!, "2050", "hothouse");
    expect(scores).toEqual({ heat: 70, rain: 90, cyclone: 30 });
    expect(rows[0]!.deltaEcl).toBe(creditLoss(l, scores).deltaEcl);
    expect(rows[0]!.eclBase).toBe(creditLoss(l, scores).eclBase);
    expect(rows[0]!.crs).toBeCloseTo(
      compositeScore(scores, segmentHazardWeights("HFC_HOME")).score!,
      12,
    );
    expect(rows[1]!.insuranceLoss).toBe(annualExpectedLoss(p, scores).aal);
    expect(rows[1]).toMatchObject({
      entity: "GI",
      segment: "GI_PROPERTY",
      deltaEcl: 0,
      eclBase: 0,
    });
  });

  it("baseline uses the observed scores", () => {
    const l = loan();
    const { rows } = scoreExposures({
      hazard: HAZARD,
      loans: [l],
      policies: [],
      context: { ...CHRONIC, horizon: "baseline" },
    });
    expect(rows[0]!.deltaEcl).toBe(
      creditLoss(l, { heat: 50, rain: 80, cyclone: 20 }).deltaEcl,
    );
  });

  it("event: losses from the footprint, score stays chronic (A-26)", () => {
    const inside = loan();
    const outside = loan({ loan_id: "L2", district_code: "102" });
    const p = policy();
    const { rows } = scoreExposures({
      hazard: HAZARD,
      loans: [inside, outside],
      policies: [p],
      context: { ...CHRONIC, mode: "event", event: EVENT },
    });
    expect(rows[0]!.deltaEcl).toBe(
      creditLoss(inside, eventPerilScores("101", EVENT)).deltaEcl,
    );
    expect(rows[1]!.deltaEcl).toBe(0);
    expect(rows[1]!.crs).toBeGreaterThan(0);
    expect(rows[2]!.insuranceLoss).toBe(eventClaims(p, EVENT).claims);
    const chronic = scoreExposures({
      hazard: HAZARD,
      loans: [inside],
      policies: [],
      context: CHRONIC,
    });
    expect(rows[0]!.crs).toBe(chronic.rows[0]!.crs);
  });

  it("needs an event in event mode", () => {
    expect(() =>
      scoreExposures({
        hazard: HAZARD,
        loans: [],
        policies: [],
        context: { ...CHRONIC, mode: "event" },
      }),
    ).toThrow(RangeError);
  });

  it("excludes and counts rows whose district is not in the hazard file", () => {
    const { rows, explainRows, excluded } = scoreExposures({
      hazard: HAZARD,
      loans: [
        loan(),
        loan({ district_code: "999", ead_inr: 3e6 }),
        loan({ district_code: "998", ead_inr: 1e6 }),
      ],
      policies: [policy({ district_code: "999", sum_insured_inr: 2e6 })],
      context: CHRONIC,
    });
    expect(rows).toHaveLength(1);
    expect(explainRows).toHaveLength(1);
    expect(excluded).toEqual({
      rows: 3,
      exposure: 6e6,
      districts: ["998", "999"],
    });
  });

  it("flags rows in a partial district", () => {
    const { rows } = scoreExposures({
      hazard: HAZARD,
      loans: [loan({ district_code: "102" })],
      policies: [policy({ district_code: "102" })],
      context: CHRONIC,
    });
    expect(rows.map((r) => r.partial)).toEqual([true, true]);
  });

  it("uses the given assumptions", () => {
    const a = structuredClone(DEFAULT_ENGINE_ASSUMPTIONS);
    (a.credit.beta.NBFC_MSME as { rain: number }).rain = 0;
    const base = scoreExposures({
      hazard: HAZARD,
      loans: [loan()],
      policies: [],
      context: CHRONIC,
    });
    const edited = scoreExposures({
      hazard: HAZARD,
      loans: [loan()],
      policies: [],
      assumptions: a,
      context: CHRONIC,
    });
    expect(edited.rows[0]!.deltaEcl).toBeLessThan(base.rows[0]!.deltaEcl);
    expect(
      edited.explainRows[0]!.explanation.drivers.find(
        (d) => d.peril === "rain",
      )!.points,
    ).toBe(0);
  });

  it("explanation rows carry the row's exposure and drivers adding up to its score", () => {
    const { rows, explainRows } = scoreExposures({
      hazard: HAZARD,
      loans: [loan()],
      policies: [policy()],
      context: CHRONIC,
    });
    explainRows.forEach((e, i) => {
      expect(e.exposure).toBe(rows[i]!.exposure);
      const sum = e.explanation.drivers.reduce((s, d) => s + d.points, 0);
      expect(sum).toBeCloseTo(rows[i]!.crs!, 9);
    });
  });
});

const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };

describe("runEngine", () => {
  it("G-04 end to end: group event loss = 4.865844 cr (TESTING.md §2)", () => {
    const cr = RUPEES_PER_CRORE;
    const out = runEngine({
      hazard: HAZARD,
      loans: [
        loan({ ead_inr: 50 * cr, pd_base: 0.03, lgd_base: 0.6 }),
        loan({
          loan_id: "L2",
          entity: "HFC",
          segment: "HFC_HOME",
          ead_inr: 80 * cr,
          pd_base: 0.01,
          lgd_base: 0.25,
          secured: true,
        }),
      ],
      policies: [policy({ sum_insured_inr: 50 * cr })],
      context: { ...CHRONIC, mode: "event", event: EVENT },
      meta: META,
    });
    expect(out.group.loss / cr).toBeCloseTo(4.865844, 6);
    expect(out.group.deltaEcl / cr).toBeCloseTo(0.6885 + 0.177344, 6);
    expect(out.group.insuranceLoss / cr).toBeCloseTo(4.0, 6);
  });

  it("G-11 the Odisha coast cyclone preset on the real hazard file = 4.865844 cr (TESTING.md §2)", () => {
    const cr = RUPEES_PER_CRORE;
    const preset = EVENT_PRESETS.find((p) => p.id === "odisha_coast_cyclone")!;
    if (!("districtCodes" in preset.footprint))
      throw new Error("listed preset");
    const puri = "369";
    expect(preset.footprint.districtCodes).toContain(puri);
    const out = runEngine({
      hazard: loadDemo().hazard,
      loans: [
        loan({
          district_code: puri,
          ead_inr: 50 * cr,
          pd_base: 0.03,
          lgd_base: 0.6,
        }),
        loan({
          loan_id: "L2",
          entity: "HFC",
          segment: "HFC_HOME",
          district_code: puri,
          ead_inr: 80 * cr,
          pd_base: 0.01,
          lgd_base: 0.25,
          secured: true,
        }),
      ],
      policies: [policy({ district_code: puri, sum_insured_inr: 50 * cr })],
      context: {
        ...CHRONIC,
        mode: "event",
        event: {
          peril: preset.peril,
          intensity: preset.intensity,
          footprint: preset.footprint.districtCodes,
        },
      },
      meta: META,
    });
    expect(out.group.loss / cr).toBeCloseTo(4.865844, 6);
  });

  it("rolls up rows, explains districts and stamps meta", () => {
    const input = {
      hazard: HAZARD,
      loans: [
        loan(),
        loan({ loan_id: "L2", district_code: "102" }),
        loan({ district_code: "999" }),
      ],
      policies: [policy()],
      context: CHRONIC,
      meta: META,
    };
    const out = runEngine(input);
    const { rows } = scoreExposures(input);
    expect(out.group.rows).toBe(3);
    expect(out.group.deltaEcl).toBeCloseTo(
      rows.reduce((s, r) => s + r.deltaEcl, 0),
      6,
    );
    expect(out.byDistrict.map((d) => d.district_code)).toEqual(["101", "102"]);
    expect(Object.keys(out.explain)).toEqual(["101", "102"]);
    for (const d of out.byDistrict) {
      const sum = out.explain[d.district_code]!.reduce(
        (s, x) => s + x.points,
        0,
      );
      expect(sum).toBeCloseTo(d.ewcrs!, 9);
    }
    expect(out.excluded).toEqual({
      rows: 1,
      exposure: 1e7,
      districts: ["999"],
    });
    expect(out.meta).toEqual({
      methodologyVersion: METHODOLOGY_VERSION,
      dataVersion: "v0.1",
      customAssumptions: false,
      computedAt: "2026-12-17T00:00:00Z",
      mode: "chronic",
      horizon: "2050",
      scenario: "hothouse",
      illustrativeClaims: true,
    });
  });

  it("carries each loan's PD and LGD into the averages and explains each entity's districts", () => {
    const input = {
      hazard: HAZARD,
      loans: [
        loan({ ead_inr: 1e7, pd_base: 0.04 }),
        loan({
          loan_id: "L2",
          entity: "HFC" as const,
          segment: "HFC_HOME" as const,
          ead_inr: 3e7,
          pd_base: 0.01,
          lgd_base: 0.25,
          secured: true,
        }),
      ],
      policies: [policy()],
      context: CHRONIC,
      meta: META,
    };
    const out = runEngine(input);
    const { rows } = scoreExposures(input);
    const [msme, home] = rows;
    expect(msme!.credit).toMatchObject({ pdBase: 0.04, lgdBase: 0.45 });
    expect(home!.credit!.lgdClimate).toBeGreaterThan(0.25);
    expect(rows[2]!.credit).toBeUndefined();
    expect(out.group.avgPdBase).toBeCloseTo(
      (1e7 * 0.04 + 3e7 * 0.01) / 4e7,
      12,
    );
    expect(out.group.avgPdClimate).toBeCloseTo(
      (1e7 * msme!.credit!.pdClimate + 3e7 * home!.credit!.pdClimate) / 4e7,
      12,
    );
    expect(Object.keys(out.explainByEntity)).toEqual(["GI", "HFC", "NBFC"]);
    for (const r of out.byEntityDistrict) {
      const drivers = out.explainByEntity[r.entity]![r.district_code]!;
      const sum = drivers.reduce((s, d) => s + d.points, 0);
      expect(sum).toBeCloseTo(r.ewcrs!, 9);
    }
    // In one district, entities with different segments get different drivers.
    expect(out.explainByEntity.HFC!["101"]).not.toEqual(
      out.explainByEntity.NBFC!["101"],
    );
  });

  it("scores each row at baseline too when the run is not at baseline (§6.6)", () => {
    const input = {
      hazard: HAZARD,
      loans: [loan()],
      policies: [policy()],
      context: CHRONIC,
      meta: META,
    };
    const { rows } = scoreExposures(input);
    for (const r of rows) {
      expect(r.crsBaseline).toBeCloseTo(
        compositeScore(
          districtPerilScores(HAZARD[0]!, "baseline", "hothouse"),
          segmentHazardWeights(
            r.segment,
            hazardWeightInputs(DEFAULT_ENGINE_ASSUMPTIONS),
          ),
        ).score!,
        12,
      );
      expect(r.crs).not.toBe(r.crsBaseline);
    }
    const atBaseline = scoreExposures({
      ...input,
      context: { ...CHRONIC, horizon: "baseline" },
    });
    expect(atBaseline.rows.every((r) => r.crsBaseline === undefined)).toBe(
      true,
    );
    const gi = runEngine({
      ...input,
      context: { ...CHRONIC, horizon: "baseline" },
    }).byEntity.find((e) => e.entity === "GI")!;
    expect(climateShiftedExposure(gi).delta).toBe(0);
  });

  it("stamps custom assumptions", () => {
    const a = structuredClone(DEFAULT_ENGINE_ASSUMPTIONS);
    a.credit.caps.upliftMax = 2;
    const out = runEngine({
      hazard: HAZARD,
      loans: [],
      policies: [],
      assumptions: a,
      context: CHRONIC,
      meta: META,
    });
    expect(out.meta.customAssumptions).toBe(true);
  });

  it("returns empty roll-ups for an empty portfolio", () => {
    const out = runEngine({
      hazard: HAZARD,
      loans: [],
      policies: [],
      context: CHRONIC,
      meta: META,
    });
    expect(out.byDistrict).toEqual([]);
    expect(out.group).toMatchObject({
      exposure: 0,
      loss: 0,
      ewcrs: null,
      hotspots: [],
    });
    expect(out.group.concentration.ci10).toBe(0);
    expect(out.explain).toEqual({});
  });
});
