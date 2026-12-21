/** Hazard map helpers (PRD M1, ROADMAP 3.2). */
import { describe, expect, it } from "vitest";
import { MAP } from "@/config";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import {
  bandFillOpacity,
  districtView,
  districtViews,
  exposureByDistrict,
  fillColour,
  greyPerils,
  MAP_PERILS,
  noDataLabels,
  tooltipHtml,
  tooltipLines,
} from "@/lib/hazard-map";

const BASE = { heat: 30, rain: 55, cyclone: 80 };
const FUTURE = { heat: 72, rain: 60, cyclone: 80 };
const D = districtHazard("101", BASE, FUTURE);
const NO_RAIN = {
  ...districtHazard(
    "553",
    { heat: 20, rain: null, cyclone: 35 },
    { heat: 25, rain: null, cyclone: 35 },
  ),
  excluded_perils: { rain: "No reliable rain data: no IMD cell." },
};

describe("districtView", () => {
  it("single peril: the peril's score and band, for the horizon and scenario", () => {
    expect(districtView(D, "baseline", "hothouse", "heat")).toMatchObject({
      score: 30,
      band: "green",
      missing: [],
    });
    expect(districtView(D, "2050", "hothouse", "heat")).toMatchObject({
      score: 72,
      band: "red",
    });
    expect(districtView(D, "baseline", "orderly", "rain").band).toBe("amber");
  });

  it("all perils: the maximum over perils with data", () => {
    expect(districtView(D, "baseline", "delayed", "all").score).toBe(80);
    const v = districtView(NO_RAIN, "baseline", "delayed", "all");
    expect(v.score).toBe(35);
    expect(v.missing).toEqual(["rain"]);
  });

  it("an excluded peril is null and grey, never 0 or green", () => {
    const v = districtView(NO_RAIN, "2050", "delayed", "rain");
    expect(v.score).toBeNull();
    expect(v.band).toBeNull();
    expect(v.perils.rain).toBeNull();
    expect(v.missing).toEqual(["rain"]);
    expect(fillColour(v)).toBe(MAP.colours.noData);
    expect(fillColour(v)).not.toBe(MAP.colours.green);
  });

  it("band edges follow RAG: 40 amber, 70 amber, above 70 red", () => {
    const at = (s: number) =>
      districtView(
        districtHazard("1", { heat: s, rain: 0, cyclone: 0 }),
        "baseline",
        "delayed",
        "heat",
      ).band;
    expect([at(39.99), at(40), at(70), at(70.01)]).toEqual([
      "green",
      "amber",
      "amber",
      "red",
    ]);
  });

  it("fill colours: band colour, and a pale grey for shapes outside the analysis", () => {
    expect(fillColour(districtView(D, "2050", "delayed", "heat"))).toBe(
      MAP.colours.red,
    );
    expect(fillColour(undefined)).toBe(MAP.colours.notAnalysed);
  });

  it("districtViews keys every district by code", () => {
    const views = districtViews([D, NO_RAIN], "baseline", "delayed", "all");
    expect([...views.keys()]).toEqual(["101", "553"]);
    expect(MAP_PERILS).toEqual(["all", "heat", "rain", "cyclone"]);
  });
});

describe("greyPerils (legend)", () => {
  it("lists a peril only where it leaves a district grey", () => {
    const hazard = [D, NO_RAIN];
    const all = districtViews(hazard, "baseline", "delayed", "all");
    expect(greyPerils(all.values())).toEqual([]);
    const rain = districtViews(hazard, "baseline", "delayed", "rain");
    expect(greyPerils(rain.values())).toEqual(["rain"]);
  });
});

describe("labels and tooltip", () => {
  it("names the peril with no data", () => {
    expect(noDataLabels(["cyclone", "rain"])).toEqual([
      "No reliable rain data",
      "No reliable cyclone data",
    ]);
  });

  it("lists district, state, each peril with its raw metric and unit, and confidence", () => {
    const lines = tooltipLines(
      districtView(NO_RAIN, "baseline", "delayed", "all"),
    );
    expect(lines).toEqual([
      "District 553, Test State",
      "Heat: 20 (1 days/year, baseline)",
      "Rain: No reliable rain data",
      "Cyclone: 35 (0.1 tracks/year, baseline)",
      "Confidence: high",
    ]);
  });

  it("says when values come from a parent district", () => {
    const child = { ...D, inherited_from: ["7", "9"] };
    expect(
      tooltipLines(districtView(child, "baseline", "delayed", "all")).at(-1),
    ).toBe("Values from parent district 7, 9");
  });

  it("escapes names in the HTML tooltip", () => {
    const evil = { ...D, district_name: '<img src=x onerror="x">' };
    const html = tooltipHtml(districtView(evil, "baseline", "delayed", "all"));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;x&quot;&gt;");
    expect(html.startsWith("<strong>")).toBe(true);
  });
});

describe("exposureByDistrict", () => {
  it("sums EAD and SI by district, entity and segment, largest segment first", () => {
    const out = exposureByDistrict(
      [
        loan({ loan_id: "a", district_code: "101", ead_inr: 100 }),
        loan({
          loan_id: "b",
          district_code: "101",
          entity: "HFC",
          segment: "HFC_HOME",
          ead_inr: 300,
        }),
        loan({ loan_id: "c", district_code: "202", ead_inr: 5 }),
      ],
      [
        policy({
          district_code: "101",
          segment: "GI_PROPERTY",
          sum_insured_inr: 200,
        }),
      ],
    );
    expect(out.get("101")).toEqual({
      total: 600,
      byEntity: { NBFC: 100, HFC: 300, GI: 200 },
      segments: [
        { segment: "HFC_HOME", exposure: 300 },
        { segment: "GI_PROPERTY", exposure: 200 },
        { segment: "NBFC_MSME", exposure: 100 },
      ],
    });
    expect(out.get("202")!.total).toBe(5);
    expect(out.has("303")).toBe(false);
  });
});

describe("bandFillOpacity (ADR-084)", () => {
  const at = (heat: number | null) =>
    bandFillOpacity(
      districtView(
        districtHazard("1", { heat, rain: 0, cyclone: 0 }),
        "baseline",
        "delayed",
        "heat",
      ),
    );
  const { min, max } = MAP.bandOpacity;

  it("runs from min to max inside each band and starts again in the next", () => {
    expect(at(0)).toBeCloseTo(min);
    expect(at(40)).toBeCloseTo(min);
    expect(at(55)).toBeCloseTo((min + max) / 2);
    expect(at(70)).toBeCloseTo(max);
    expect(at(100)).toBeCloseTo(max);
    expect(at(85)).toBeCloseTo((min + max) / 2);
  });

  it("uses the lowest opacity when there is no score", () => {
    expect(at(null)).toBe(min);
    expect(bandFillOpacity(undefined)).toBe(min);
  });
});
