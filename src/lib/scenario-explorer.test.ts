/** Scenario Explorer logic (PRD M6, ROADMAP 5.1, ADR-075). */
import { readFileSync } from "node:fs";
import path from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DATA_FILES, SCENARIO_EXPLORER } from "@/config";
import { loadHazardScores } from "@/data/loaders";
import type { DistrictHazard } from "@/data/schemas";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  runEngine,
  type EngineInput,
} from "@/engine";
import {
  BASELINE_POINT,
  biggestMovers,
  changeBin,
  binColour,
  changeColour,
  districtChanges,
  findSummary,
  heatInversion,
  matrixInputs,
  matrixPoints,
  perilDriver,
  samePoint,
  scenarioMatrix,
  summariseAll,
  type ScenarioSummary,
} from "@/lib/scenario-explorer";

const base = (over: Partial<EngineInput> = {}): EngineInput => ({
  hazard: [
    // Rises a lot: heat 50 → 90.
    districtHazard(
      "101",
      { heat: 50, rain: 30, cyclone: 0 },
      { heat: 90, rain: 35, cyclone: 0 },
    ),
    // Unchanged.
    districtHazard("102", { heat: 20, rain: 20, cyclone: 10 }),
    // No exposure here.
    districtHazard("103", { heat: 60, rain: 60, cyclone: 60 }),
  ],
  loans: [
    loan({ district_code: "101" }),
    loan({ loan_id: "L2", district_code: "102" }),
  ],
  policies: [policy({ district_code: "101" })],
  assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
  context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
  meta: { dataVersion: "v0.1", computedAt: "2026-12-19T00:00:00Z" },
  ...over,
});

const summaries = () =>
  summariseAll(matrixInputs(base()).map((input) => runEngine(input)));

describe("matrix runs", () => {
  it("are baseline, then 2030 and 2050 under each scenario: 7 chronic inputs", () => {
    const points = matrixPoints();
    expect(points).toHaveLength(7);
    expect(points[0].horizon).toBe("baseline");
    expect(points.slice(1)).toEqual([
      { horizon: "2030", scenario: "orderly" },
      { horizon: "2050", scenario: "orderly" },
      { horizon: "2030", scenario: "delayed" },
      { horizon: "2050", scenario: "delayed" },
      { horizon: "2030", scenario: "hothouse" },
      { horizon: "2050", scenario: "hothouse" },
    ]);
    const inputs = matrixInputs(base());
    expect(inputs.map((i) => i.context)).toEqual(
      points.map((p) => ({ mode: "chronic", ...p })),
    );
    // Portfolio and assumptions are the page's, by reference.
    for (const i of inputs) expect(i.loans).toBe(inputs[0].loans);
  });

  it("an event-mode page still gets chronic runs", () => {
    const event = base({
      context: {
        mode: "event",
        horizon: "2030",
        scenario: "orderly",
        event: { peril: "cyclone", intensity: 85, footprint: ["101"] },
      },
    });
    expect(matrixInputs(event).every((i) => i.context.mode === "chronic")).toBe(
      true,
    );
  });

  it("refuses outputs that do not match the 7 points", () => {
    expect(() => summariseAll([])).toThrow(/expected 7 runs, got 0/);
  });
});

describe("scenarioMatrix", () => {
  it("each future cell carries the engine's figures and the change from baseline", () => {
    const all = summaries();
    const m = scenarioMatrix(all);
    expect(m.baseline.horizon).toBe("baseline");
    expect(m.rows.map((r) => r.scenario)).toEqual([
      "orderly",
      "delayed",
      "hothouse",
    ]);
    const cell = m.rows[2].cells["2050"];
    const direct = runEngine({
      ...base(),
      context: { mode: "chronic", horizon: "2050", scenario: "hothouse" },
    }).group;
    expect(cell.loss).toBe(direct.loss);
    expect(cell.deltaEcl).toBe(direct.deltaEcl);
    expect(cell.insuranceLoss).toBe(direct.insuranceLoss);
    expect(cell.ewcrs).toBe(direct.ewcrs);
    expect(cell.lossChange).toBeCloseTo(direct.loss - m.baseline.loss, 6);
    expect(cell.ewcrsChange).toBeCloseTo(direct.ewcrs! - m.baseline.ewcrs!, 9);
    // Hazard rises in the fixture, so loss and score rise.
    expect(cell.lossChange).toBeGreaterThan(0);
    expect(cell.ewcrsChange!).toBeGreaterThan(0);
  });

  it("the EWCRS change is null when a run has no score", () => {
    const all = summaries().map((s) =>
      s.horizon === "baseline" ? { ...s, ewcrs: null } : s,
    );
    expect(scenarioMatrix(all).rows[0].cells["2030"].ewcrsChange).toBeNull();
  });

  it("finds runs by point; baseline ignores the scenario", () => {
    const all = summaries();
    expect(
      findSummary(all, { horizon: "baseline", scenario: "hothouse" }),
    ).toBe(all[0]);
    expect(
      samePoint(BASELINE_POINT, { horizon: "baseline", scenario: "orderly" }),
    ).toBe(true);
    expect(
      samePoint(
        { horizon: "2030", scenario: "orderly" },
        { horizon: "2030", scenario: "delayed" },
      ),
    ).toBe(false);
    expect(() =>
      findSummary(all.slice(0, 1), { horizon: "2050", scenario: "orderly" }),
    ).toThrow(/no run for 2050 orderly/);
  });
});

describe("district changes and the change layer", () => {
  it("compares the group district score where both runs have one", () => {
    const all = summaries();
    const b = findSummary(all, BASELINE_POINT);
    const s = findSummary(all, { horizon: "2050", scenario: "hothouse" });
    const changes = districtChanges(b, s);
    expect([...changes.keys()].sort()).toEqual(["101", "102"]); // 103: no exposure
    const c101 = changes.get("101")!;
    expect(c101.change).toBeCloseTo(c101.selected - c101.baseline, 12);
    expect(c101.change).toBeGreaterThan(0);
    expect(changes.get("102")!.change).toBeCloseTo(0, 12);
    expect(c101.exposure).toBe(s.districts.get("101")!.exposure);
  });

  it("leaves out districts unscored in either run", () => {
    const mk = (score: number | null): ScenarioSummary => ({
      ...BASELINE_POINT,
      loss: 0,
      deltaEcl: 0,
      insuranceLoss: 0,
      ewcrs: null,
      band: null,
      districts: new Map([["1", { score, exposure: 1 }]]),
    });
    expect(districtChanges(mk(null), mk(50)).size).toBe(0);
    expect(districtChanges(mk(50), mk(null)).size).toBe(0);
    expect(
      districtChanges({ ...mk(50), districts: new Map() }, mk(50)).size,
    ).toBe(0);
  });

  it("bins changes at the configured edges", () => {
    expect(changeBin(-1.01)).toBe("lower");
    expect(changeBin(-1)).toBe("flat");
    expect(changeBin(0.99)).toBe("flat");
    expect(changeBin(1)).toBe("up1");
    expect(changeBin(4.99)).toBe("up1");
    expect(changeBin(5)).toBe("up5");
    expect(changeBin(10)).toBe("up10");
    expect(changeBin(100)).toBe("up10");
  });

  it("a larger change never falls in a lower bin (property)", () => {
    const order = SCENARIO_EXPLORER.changeBins.map((b) => b.key);
    fc.assert(
      fc.property(
        fc.double({ min: -100, max: 100, noNaN: true }),
        fc.double({ min: -100, max: 100, noNaN: true }),
        (a, b) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          return order.indexOf(changeBin(lo)) <= order.indexOf(changeBin(hi));
        },
      ),
      { numRuns: 300 },
    );
  });

  it("colours a district by its bin, grey where the group has no score", () => {
    const changes = new Map([
      ["1", { code: "1", baseline: 50, selected: 62, change: 12, exposure: 1 }],
    ]);
    expect(changeColour(changes, "1")).toBe("#d55e00");
    expect(changeColour(changes, "2")).toBe(SCENARIO_EXPLORER.noExposureColour);
    expect(changeColour(changes, null)).toBe(
      SCENARIO_EXPLORER.noExposureColour,
    );
  });

  it("on the dark map, darkens only little change and no exposure (ADR-088)", () => {
    const changes = new Map([
      ["1", { code: "1", baseline: 50, selected: 62, change: 12, exposure: 1 }],
      [
        "3",
        { code: "3", baseline: 50, selected: 50.5, change: 0.5, exposure: 1 },
      ],
    ]);
    expect(changeColour(changes, "1", true)).toBe("#d55e00");
    expect(changeColour(changes, "3", true)).toBe(SCENARIO_EXPLORER.dark.flat);
    expect(changeColour(changes, "2", true)).toBe(
      SCENARIO_EXPLORER.dark.noExposure,
    );
    expect(binColour("flat")).toBe("#d9d9d9");
  });
});

describe("biggest movers", () => {
  const hazard: DistrictHazard[] = [
    districtHazard(
      "1",
      { heat: 40, rain: 40, cyclone: 0 },
      { heat: 60, rain: 45, cyclone: 0 },
    ),
    districtHazard(
      "2",
      { heat: 40, rain: 40, cyclone: 0 },
      { heat: 41, rain: 70, cyclone: 0 },
    ),
    districtHazard("3", { heat: null, rain: null, cyclone: null }),
  ];
  const ch = (code: string, change: number) => ({
    code,
    baseline: 40,
    selected: 40 + change,
    change,
    exposure: 1,
  });
  const point = { horizon: "2050", scenario: "hothouse" } as const;

  it("largest rise first, ties by code, at most n; names from the hazard file", () => {
    const changes = new Map([
      ["2", ch("2", 5)],
      ["1", ch("1", 5)],
      ["9", ch("9", 9)],
      ["3", ch("3", -2)],
    ]);
    const movers = biggestMovers(changes, hazard, point, 3);
    expect(movers.map((m) => m.code)).toEqual(["9", "1", "2"]);
    expect(movers[0]).toMatchObject({ name: "9", state: "", driver: null });
    expect(movers[1]).toMatchObject({
      name: "District 1",
      state: "Test State",
      driver: { peril: "heat", change: 20 },
    });
    expect(movers[2].driver).toEqual({ peril: "rain", change: 30 });
    expect(biggestMovers(changes, hazard, point)).toHaveLength(4);
  });

  it("no driver where no peril has data", () => {
    expect(perilDriver(hazard[2], point)).toBeNull();
  });
});

describe("heatInversion (A-20)", () => {
  it("counts districts with lower 2050 heat under hothouse than orderly, by state", () => {
    const d = (
      code: string,
      state: string,
      orderly: number,
      hothouse: number,
    ) => {
      const h = districtHazard(code, { heat: 50, rain: 0, cyclone: 0 });
      h.state_name = state;
      h.scores["2050"].orderly = { heat: orderly, rain: 0, cyclone: 0 };
      h.scores["2050"].hothouse = { heat: hothouse, rain: 0, cyclone: 0 };
      return h;
    };
    const result = heatInversion([
      d("1", "B", 70, 60),
      d("2", "A", 70, 66),
      d("3", "B", 70, 69),
      d("4", "C", 60, 70), // hothouse higher: not counted
      d("5", "C", 60, 60), // equal: not counted
    ]);
    expect(result.count).toBe(3);
    expect(result.maxPoints).toBe(10);
    expect(result.states).toEqual([
      { state: "B", count: 2 },
      { state: "A", count: 1 },
    ]);
  });

  it("on the committed hazard file: mainly Uttar Pradesh, Bihar, West Bengal, Jharkhand (PRD M6)", async () => {
    const publicDir = path.resolve(import.meta.dirname, "../../public");
    const hazard = await loadHazardScores(
      async (url) => new Response(readFileSync(path.join(publicDir, url))),
    );
    expect(DATA_FILES.hazardScores).toContain("hazard_scores");
    const r = heatInversion(hazard);
    expect(r.count).toBeGreaterThan(0);
    expect(r.states.slice(0, 4).map((s) => s.state)).toEqual([
      "Uttar Pradesh",
      "Bihar",
      "West Bengal",
      "Jharkhand",
    ]);
  });
});
