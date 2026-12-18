/** Event Simulator logic (ROADMAP 4.1): A-28 labels, presets, footprint editing, exposure. */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { EVENT_PRESETS, PERILS, RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { loan, policy } from "@/engine/__tests__/fixtures";
import {
  addToFootprint,
  footprintExposure,
  intensityLabel,
  presetFootprint,
  sameEvent,
  statesOf,
  toggleDistrict,
} from "@/lib/event";

const demo = loadDemo();
const preset = (id: string) => EVENT_PRESETS.find((p) => p.id === id)!;
const nameOf = new Map(demo.hazard.map((d) => [d.district_code, d]));

describe("intensityLabel (METHODOLOGY §6.4, A-28)", () => {
  it.each([
    [0, "green", "Depression or deep depression"],
    [39, "green", "Depression or deep depression"],
    [40, "amber", "Cyclonic storm"],
    [55, "amber", "Cyclonic storm"],
    [56, "amber", "Severe cyclonic storm"],
    [70, "amber", "Severe cyclonic storm"],
    [71, "red", "Very severe cyclonic storm"],
    [85, "red", "Very severe cyclonic storm"],
    [86, "red", "Extremely severe or super cyclonic storm"],
    [100, "red", "Extremely severe or super cyclonic storm"],
  ])("cyclone %i → %s, %s", (i, band, category) => {
    expect(intensityLabel("cyclone", i)).toEqual({ band, category });
  });

  it("rain and heat words", () => {
    expect(intensityLabel("rain", 80).category).toBe("Extremely heavy rain");
    expect(intensityLabel("rain", 50).category).toBe("Very heavy rain");
    expect(intensityLabel("heat", 20).category).toBe("Hot, below heatwave");
    expect(intensityLabel("heat", 60).category).toBe("Heatwave");
    expect(intensityLabel("heat", 71).category).toBe("Severe heatwave");
  });

  it("every intensity 0–100 has a label whose band is the loss band", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.constantFrom(...PERILS),
        (i, peril) => {
          const { band } = intensityLabel(peril, i);
          expect(band).toBe(i > 70 ? "red" : i >= 40 ? "amber" : "green");
        },
      ),
    );
  });

  it("refuses an intensity outside 0–100", () => {
    expect(() => intensityLabel("rain", 101)).toThrow(RangeError);
    expect(() => intensityLabel("rain", -1)).toThrow();
  });
});

describe("presets on the hazard file", () => {
  it("Odisha coast cyclone: the 7 coastal districts, cyclone 85", () => {
    const p = preset("odisha_coast_cyclone");
    const codes = presetFootprint(p, demo.hazard);
    expect(codes.map((c) => nameOf.get(c)!.district_name).sort()).toEqual([
      "Baleshwar",
      "Bhadrak",
      "Ganjam",
      "Jagatsinghapur",
      "Kendrapada",
      "Khordha",
      "Puri",
    ]);
    expect(codes.every((c) => nameOf.get(c)!.state_name === "Odisha")).toBe(
      true,
    );
    expect([p.peril, p.intensity]).toEqual(["cyclone", 85]);
  });

  it("Chennai urban flood: 4 Tamil Nadu districts, rain 80", () => {
    const p = preset("chennai_urban_flood");
    const codes = presetFootprint(p, demo.hazard);
    expect(codes.map((c) => nameOf.get(c)!.district_name).sort()).toEqual([
      "Chengalpattu",
      "Chennai",
      "Kancheepuram",
      "Thiruvallur",
    ]);
    expect([p.peril, p.intensity]).toEqual(["rain", 80]);
  });

  it("North India heatwave: only the five states, only baseline heat > 70", () => {
    const p = preset("north_india_heatwave");
    const codes = presetFootprint(p, demo.hazard);
    expect(codes.length).toBe(105);
    for (const c of codes) {
      const d = nameOf.get(c)!;
      expect([
        "Uttar Pradesh",
        "Rajasthan",
        "Haryana",
        "Delhi",
        "Punjab",
      ]).toContain(d.state_name);
      expect(d.scores.baseline.observed.heat!).toBeGreaterThan(70);
    }
    expect([p.peril, p.intensity]).toEqual(["heat", 80]);
  });

  it("every preset is non-empty, in range and fully inside the hazard file", () => {
    for (const p of EVENT_PRESETS) {
      const codes = presetFootprint(p, demo.hazard);
      expect(codes.length, p.id).toBeGreaterThan(0);
      if ("districtCodes" in p.footprint)
        expect(codes.length, p.id).toBe(p.footprint.districtCodes.length);
      expect(p.intensity).toBeGreaterThanOrEqual(0);
      expect(p.intensity).toBeLessThanOrEqual(100);
    }
  });

  it("the Odisha preset reproduces the worked example (METHODOLOGY §10): ₹4.865844 cr", () => {
    const p = preset("odisha_coast_cyclone");
    const cr = RUPEES_PER_CRORE;
    const puri = "369";
    const out = runEngine({
      hazard: demo.hazard,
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
        mode: "event",
        horizon: "baseline",
        scenario: "delayed",
        event: {
          peril: p.peril,
          intensity: p.intensity,
          footprint: presetFootprint(p, demo.hazard),
        },
      },
      meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
    });
    expect(out.group.loss / cr).toBeCloseTo(4.865844, 6);
  });
});

describe("footprint editing", () => {
  it("statesOf groups districts by state, sorted", () => {
    const states = statesOf(demo.hazard);
    expect(states.map((s) => s.state)).toEqual(
      [...states.map((s) => s.state)].sort((a, b) => a.localeCompare(b)),
    );
    expect(states.reduce((n, s) => n + s.codes.length, 0)).toBe(
      demo.hazard.length,
    );
    expect(states.find((s) => s.state === "Odisha")!.codes).toContain("369");
  });

  it("addToFootprint keeps order and never duplicates", () => {
    expect(addToFootprint(["1", "2"], ["2", "3", "3"])).toEqual([
      "1",
      "2",
      "3",
    ]);
  });

  it("toggleDistrict adds then removes", () => {
    expect(toggleDistrict(["1"], "2")).toEqual(["1", "2"]);
    expect(toggleDistrict(["1", "2"], "1")).toEqual(["2"]);
  });

  it("footprintExposure counts rows and sums EAD and SI inside only", () => {
    const e = footprintExposure(
      ["568"],
      [
        loan({ district_code: "568", ead_inr: 100 }),
        loan({ loan_id: "L2", district_code: "569", ead_inr: 900 }),
      ],
      [policy({ district_code: "568", sum_insured_inr: 40 })],
    );
    expect(e).toEqual({
      districts: 1,
      loans: 1,
      ead: 100,
      policies: 1,
      sumInsured: 40,
    });
  });

  it("sameEvent ignores footprint order and the name", () => {
    const a = { peril: "rain" as const, intensity: 80, footprint: ["1", "2"] };
    expect(sameEvent(a, { ...a, footprint: ["2", "1"] })).toBe(true);
    expect(sameEvent(a, { ...a, intensity: 81 })).toBe(false);
    expect(sameEvent(a, { ...a, footprint: ["1"] })).toBe(false);
    expect(sameEvent(a, { ...a, peril: "heat" })).toBe(false);
    expect(sameEvent(null, null)).toBe(true);
    expect(sameEvent(a, null)).toBe(false);
  });
});
