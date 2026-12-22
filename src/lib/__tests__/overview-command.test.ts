/** Overview command view helpers (ADR-087). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAP, RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineInput } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { horizonInputs } from "@/lib/lending-charts";
import {
  districtExposure,
  exposureOpacity,
  groupLossByHorizon,
  GROUP_PREFIX,
  hotspotEntities,
  hotspotGroups,
  overviewNodes,
  type HotspotRow,
  type LatLng,
} from "@/lib/overview";

const D = MAP.overviewDark;
const cr = RUPEES_PER_CRORE;

function row(code: string, state: string, top = ["NBFC", "GI"]): HotspotRow {
  return {
    code,
    name: `D${code}`,
    state,
    score: 80,
    band: "red",
    exposure: 10 * cr,
    byEntity: (["NBFC", "HFC", "GI"] as const).map((entity) => ({
      entity,
      exposure: cr,
      topDecile: top.includes(entity),
    })),
  };
}

const ROWS = [row("1", "Odisha"), row("2", "Tamil Nadu"), row("3", "Odisha")];
const AT = new Map<string, LatLng>([
  ["1", [20, 85]],
  ["2", [13, 80]],
  ["3", [22, 87]],
]);

describe("exposureOpacity", () => {
  it("starts at the floor, reaches floor + span, and never falls as exposure rises", () => {
    expect(exposureOpacity(0, 100)).toBe(D.exposureOpacityMin);
    expect(exposureOpacity(100, 100)).toBeCloseTo(
      D.exposureOpacityMin + D.exposureOpacitySpan,
    );
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1e12, noNaN: true }),
        fc.double({ min: 0, max: 1e12, noNaN: true }),
        (a, b) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const largest = 1e12;
          const x = exposureOpacity(lo, largest);
          const y = exposureOpacity(hi, largest);
          return (
            x <= y &&
            x >= D.exposureOpacityMin &&
            y <= D.exposureOpacityMin + D.exposureOpacitySpan + 1e-12
          );
        },
      ),
    );
  });
});

describe("hotspot groups and nodes", () => {
  it("groups by state in register order", () => {
    expect(hotspotGroups(ROWS)).toEqual([
      { state: "Odisha", indices: [0, 2], codes: ["1", "3"] },
      { state: "Tamil Nadu", indices: [1], codes: ["2"] },
    ]);
  });

  it("names the entities whose top 10% the hotspot is in", () => {
    expect(hotspotEntities(ROWS[0]!)).toBe("NBFC + GI");
  });

  it("draws one circle per state at the mean centroid until a state is open", () => {
    const nodes = overviewNodes(ROWS, AT, null, null);
    expect(nodes.map((n) => [n.code, n.text, n.label, n.latLng])).toEqual([
      [`${GROUP_PREFIX}Odisha`, "2", "Odisha", [21, 86]],
      [`${GROUP_PREFIX}Tamil Nadu`, "1", "Tamil Nadu", [13, 80]],
    ]);
    expect(nodes[0]!.diameter).toBe(D.clusterDiameter);
  });

  it("then draws numbered pins that match the register, marking the selected one", () => {
    const pins = overviewNodes(ROWS, AT, "Odisha", "3");
    expect(pins.map((n) => [n.code, n.text, n.selected])).toEqual([
      ["1", "1", false],
      ["2", "2", false],
      ["3", "3", true],
    ]);
  });

  it("leaves out hotspots without a centroid", () => {
    const only = new Map<string, LatLng>([["2", [13, 80]]]);
    expect(overviewNodes(ROWS, only, null, null)).toHaveLength(1);
    expect(overviewNodes(ROWS, only, "Odisha", null)).toHaveLength(1);
  });
});

describe("engine read-outs", () => {
  const HAZARD = [
    districtHazard("101", { heat: 95, rain: 95, cyclone: 95 }),
    districtHazard("202", { heat: 10, rain: 10, cyclone: 0 }),
  ];
  const base: EngineInput = {
    hazard: HAZARD,
    loans: [
      loan({ ead_inr: 10 * cr }),
      loan({ loan_id: "L2", district_code: "202", ead_inr: 20 * cr }),
    ],
    policies: [policy({ sum_insured_inr: 5 * cr })],
    context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
    meta: { dataVersion: "v0.1", computedAt: "t" },
  };

  it("reads group exposure per district and the largest", () => {
    const { byCode, largest } = districtExposure(runEngine(base));
    expect(byCode.get("101")).toBe(15 * cr);
    expect(byCode.get("202")).toBe(20 * cr);
    expect(largest).toBe(20 * cr);
  });

  it("reads the group loss of each horizon run", () => {
    const outputs = horizonInputs(base, "delayed").map(runEngine);
    const losses = groupLossByHorizon(outputs);
    expect(losses.map((l) => l.horizon)).toEqual(["baseline", "2030", "2050"]);
    losses.forEach((l, i) => expect(l.loss).toBe(outputs[i]!.group.loss));
  });
});
