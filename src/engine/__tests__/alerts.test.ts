/**
 * Suggested actions (ROADMAP 4.3, ADR-058): METHODOLOGY.md §8 rules on an event run.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EVENT_PRESETS, RAG, SUGGESTED_ACTIONS } from "@/config";
import type { EntityCode, SegmentCode } from "@/config";
import { SEGMENTS } from "@/config";
import { runEngine } from "@/engine";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { aggregate } from "@/engine/aggregate";
import type { ExposureResult, Hotspot } from "@/engine/aggregate";
import { redEventDistricts, suggestedActions } from "@/engine/alerts";
import type { EventSpec } from "@/engine/hazard";

const row = (
  segment: SegmentCode,
  district_code: string,
  over: Partial<ExposureResult> = {},
): ExposureResult => ({
  entity: SEGMENTS[segment].entity as EntityCode,
  segment,
  district_code,
  exposure: 100,
  crs: 50,
  eclBase: 0,
  eclClimate: 0,
  deltaEcl: 0,
  insuranceLoss: 0,
  partial: false,
  ...over,
});

const event = (over: Partial<EventSpec> = {}): EventSpec => ({
  peril: "cyclone",
  intensity: 85,
  footprint: ["D1", "D2"],
  ...over,
});

const ids = (a: ReturnType<typeof suggestedActions>) => a.map((x) => x.id);

describe("redEventDistricts (§8 in event mode)", () => {
  it("is the footprint when the event peril is Red", () => {
    expect([...redEventDistricts(event(), "cyclone")]).toEqual(["D1", "D2"]);
  });

  it("is empty for another peril", () => {
    expect(redEventDistricts(event(), "rain").size).toBe(0);
  });

  it("uses the Red cut-off: > 70 fires, 70 does not", () => {
    expect(
      redEventDistricts(event({ intensity: RAG.redAbove + 1 }), "cyclone").size,
    ).toBe(2);
    expect(
      redEventDistricts(event({ intensity: RAG.redAbove }), "cyclone").size,
    ).toBe(0);
  });
});

describe("suggestedActions (METHODOLOGY §8)", () => {
  it("has the four §8 rules in order", () => {
    expect(SUGGESTED_ACTIONS.map((r) => r.id)).toEqual([
      "heat_collections",
      "flood_home_loans",
      "flood_insurance",
      "group_hotspot",
    ]);
  });

  it("cyclone Red: home loans and insurance rules fire, heat rule does not", () => {
    const out = aggregate([
      row("HFC_HOME", "D1", { exposure: 80, deltaEcl: 3 }),
      row("GI_PROPERTY", "D1", { exposure: 50, insuranceLoss: 4 }),
      row("GI_MOTOR", "D2", { exposure: 20, insuranceLoss: 1 }),
      row("NBFC_MSME", "D1"),
    ]);
    const actions = suggestedActions(out, event());
    expect(ids(actions)).toEqual(["flood_home_loans", "flood_insurance"]);
    const home = actions[0]!;
    expect(home.exposure).toBe(80);
    expect(home.deltaEcl).toBe(3);
    expect(home.reserve).toBeNull();
    const gi = actions[1]!;
    expect(gi.districts.map((d) => d.district_code)).toEqual(["D1", "D2"]);
    expect(gi.exposure).toBe(70);
    expect(gi.claims).toBe(5);
    expect(gi.reserve).toBe(5);
  });

  it("heat Red fires only for MSME and two-wheeler loans", () => {
    const out = aggregate([
      row("NBFC_MSME", "D1", { exposure: 10 }),
      row("NBFC_2W", "D1", { exposure: 5 }),
      row("NBFC_CONSUMER", "D1", { exposure: 999 }),
      row("HFC_HOME", "D1"),
    ]);
    const actions = suggestedActions(out, event({ peril: "heat" }));
    expect(ids(actions)).toEqual(["heat_collections"]);
    expect(actions[0]!.exposure).toBe(15);
  });

  it("ignores districts outside the footprint", () => {
    const out = aggregate([row("HFC_HOME", "D9")]);
    expect(suggestedActions(out, event())).toEqual([]);
  });

  it("ignores segments with zero exposure in a footprint district", () => {
    const out = aggregate([row("HFC_HOME", "D1", { exposure: 0 })]);
    expect(suggestedActions(out, event())).toEqual([]);
  });

  it("no peril rule fires below Red", () => {
    const out = aggregate([row("HFC_HOME", "D1"), row("GI_MOTOR", "D1")]);
    expect(suggestedActions(out, event({ intensity: 70 }))).toEqual([]);
  });

  it("sorts districts by exposure, then by code", () => {
    const out = aggregate([
      row("HFC_HOME", "D2", { exposure: 100 }),
      row("HFC_HOME", "D1", { exposure: 100 }),
      row("HFC_HOME", "D3", { exposure: 300 }),
    ]);
    const [home] = suggestedActions(
      out,
      event({ footprint: ["D1", "D2", "D3"] }),
    );
    expect(home!.districts.map((d) => d.district_code)).toEqual([
      "D3",
      "D1",
      "D2",
    ]);
  });

  it("group hotspot fires for hotspots inside the footprint, at any intensity", () => {
    const out = aggregate([row("NBFC_MSME", "D1", { deltaEcl: 2 })]);
    const hotspot = (code: string): Hotspot => ({
      district_code: code,
      score: 80,
      entities: ["NBFC", "GI"],
      exposureByEntity: { NBFC: 60, GI: 40 },
      exposure: 100,
    });
    out.group.hotspots = [hotspot("D1"), hotspot("D9")];
    const actions = suggestedActions(out, event({ intensity: 10 }));
    expect(ids(actions)).toEqual(["group_hotspot"]);
    expect(actions[0]!.districts).toEqual([
      { district_code: "D1", exposure: 100, deltaEcl: 2, claims: 0 },
    ]);
    expect(actions[0]!.reserve).toBeNull();
  });

  it("a hotspot with no district roll-up reports zero loss", () => {
    const out = aggregate([]);
    out.group.hotspots = [
      {
        district_code: "D1",
        score: 90,
        entities: ["NBFC", "HFC"],
        exposureByEntity: {},
        exposure: 5,
      },
    ];
    const [a] = suggestedActions(out, event());
    expect(a!.districts[0]).toMatchObject({ deltaEcl: 0, claims: 0 });
  });

  it("property: a peril rule's exposure = its segments' exposure in the Red footprint", () => {
    const segs = Object.keys(SEGMENTS) as SegmentCode[];
    const districts = ["D1", "D2", "D3", "D4"];
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            segment: fc.constantFrom(...segs),
            district: fc.constantFrom(...districts),
            exposure: fc.integer({ min: 0, max: 1000 }),
          }),
          { maxLength: 30 },
        ),
        fc.constantFrom("heat", "rain", "cyclone" as const),
        fc.integer({ min: 0, max: 100 }),
        fc.subarray(districts),
        (rs, peril, intensity, footprint) => {
          const out = aggregate(
            rs.map((r) => row(r.segment, r.district, { exposure: r.exposure })),
          );
          const ev = event({ peril, intensity, footprint });
          const actions = suggestedActions(out, ev);
          for (const rule of SUGGESTED_ACTIONS) {
            if (rule.kind !== "peril") continue;
            const fires = rule.perils.includes(peril) && intensity > 70;
            const want = fires
              ? rs
                  .filter(
                    (r) =>
                      rule.segments.includes(r.segment) &&
                      footprint.includes(r.district),
                  )
                  .reduce((s, r) => s + r.exposure, 0)
              : 0;
            const got = actions.find((a) => a.id === rule.id)?.exposure ?? 0;
            expect(got).toBe(want);
          }
        },
      ),
    );
  });
});

describe("suggestedActions on the demo portfolio", () => {
  it(
    "the Odisha coast cyclone preset triggers the home-loan, insurance and no heat rule",
    { timeout: 30_000 },
    () => {
      const preset = EVENT_PRESETS.find(
        (p) => p.id === "odisha_coast_cyclone",
      )!;
      if (!("districtCodes" in preset.footprint))
        throw new Error("listed preset");
      const ev: EventSpec = {
        peril: preset.peril,
        intensity: preset.intensity,
        footprint: preset.footprint.districtCodes,
      };
      const out = runEngine({
        ...loadDemo(),
        context: {
          mode: "event",
          horizon: "baseline",
          scenario: "delayed",
          event: ev,
        },
        meta: { dataVersion: "test", computedAt: "2026-12-18T00:00:00Z" },
      });
      const actions = suggestedActions(out, ev);
      expect(ids(actions)).toContain("flood_insurance");
      expect(ids(actions)).not.toContain("heat_collections");
      const gi = actions.find((a) => a.id === "flood_insurance")!;
      const giClaims = out.bySegmentDistrict
        .filter((r) => r.segment.startsWith("GI_"))
        .reduce((s, r) => s + r.insuranceLoss, 0);
      expect(gi.reserve).toBeCloseTo(giClaims, 6);
    },
  );
});
