// @vitest-environment node
/**
 * runEngine on the committed hazard file and synthetic demo portfolio (ROADMAP 2.7).
 * Checks P-04 (sums agree), P-05 (deterministic), P-08 (event footprint), A-25 and A-26
 * on real-sized data. Reads committed files only; no network.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  HazardScoresFileSchema,
  LoanRowSchema,
  PolicyRowSchema,
} from "@/data/schemas";
import type { DistrictHazard, Loan, Policy } from "@/data/schemas";
import { ragBand } from "@/engine/hazard";
import type { EventSpec } from "@/engine/hazard";
import { runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";

const dir = path.resolve(import.meta.dirname, "../../../public/data");
const csv = (name: string) => {
  const [header, ...lines] = readFileSync(
    path.join(dir, "synthetic", name),
    "utf-8",
  )
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .split("\n");
  const columns = header!.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  });
};
/** Synthetic rows always carry an LGD code; drop the name columns the engine does not use. */
const resolved = <
  T extends {
    district_code?: string;
    district_name?: string;
    state_name?: string;
  },
>(
  r: T,
): Omit<T, "district_code" | "district_name" | "state_name"> & {
  district_code: string;
} => {
  if (!r.district_code) throw new Error("synthetic row without district code");
  const out: Record<string, unknown> = { ...r };
  delete out.district_name;
  delete out.state_name;
  return out as Omit<T, "district_code" | "district_name" | "state_name"> & {
    district_code: string;
  };
};

let hazard: DistrictHazard[];
let loans: Loan[];
let policies: Policy[];
const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };

beforeAll(() => {
  hazard = HazardScoresFileSchema.parse(
    JSON.parse(
      readFileSync(path.join(dir, "hazard_scores.v0.1.json"), "utf-8"),
    ),
  ).districts;
  loans = csv("loans.v0.1.csv").map((r) => resolved(LoanRowSchema.parse(r)));
  policies = csv("policies.v0.1.csv").map((r) =>
    resolved(PolicyRowSchema.parse(r)),
  );
}, 60_000);

const run = (context: EngineInput["context"]) =>
  runEngine({ hazard, loans, policies, context, meta: META });

const KEYS = [
  "exposure",
  "eclBase",
  "eclClimate",
  "deltaEcl",
  "insuranceLoss",
  "loss",
] as const;
const sums = (out: EngineOutput) => {
  for (const list of [out.byDistrict, out.bySegment, out.byEntity]) {
    for (const key of KEYS) {
      const total = list.reduce((s, x) => s + x[key], 0);
      expect(Math.abs(total - out.group[key])).toBeLessThanOrEqual(
        1e-9 * Math.max(1, out.group[key]),
      );
    }
  }
};

describe("runEngine on the demo portfolio", () => {
  it("chronic 2050 hothouse: every row scored, sums agree, drivers add up, hotspots Red", () => {
    const out = run({ mode: "chronic", horizon: "2050", scenario: "hothouse" });
    expect(out.excluded.rows).toBe(0);
    expect(out.group.rows).toBe(loans.length + policies.length);
    sums(out);
    expect(out.group.deltaEcl).toBeGreaterThan(0);
    expect(out.group.insuranceLoss).toBeGreaterThan(0);
    expect(out.group.ewcrs).not.toBeNull();
    for (const d of out.byDistrict) {
      if (d.ewcrs === null) continue;
      const points = out.explain[d.district_code]!.reduce(
        (s, x) => s + x.points,
        0,
      );
      expect(points).toBeCloseTo(d.ewcrs, 6);
    }
    for (const h of out.group.hotspots) {
      expect(ragBand(h.score)).toBe("red");
      expect(h.entities.length).toBeGreaterThanOrEqual(2);
    }
    expect(out.group.concentration.topDistricts).toHaveLength(10);
  }, 60_000);

  it("is deterministic (P-05)", () => {
    const context = {
      mode: "chronic",
      horizon: "baseline",
      scenario: "orderly",
    } as const;
    expect(run(context)).toEqual(run(context));
  }, 60_000);

  it("event: loss only in the footprint, scores as chronic (P-08, A-26)", () => {
    const footprint = [...hazard]
      .sort(
        (a, b) =>
          (b.scores.baseline.observed.cyclone ?? 0) -
            (a.scores.baseline.observed.cyclone ?? 0) ||
          a.district_code.localeCompare(b.district_code),
      )
      .slice(0, 8)
      .map((d) => d.district_code);
    const event: EventSpec = { peril: "cyclone", intensity: 85, footprint };
    const context = {
      mode: "chronic",
      horizon: "baseline",
      scenario: "orderly",
    } as const;
    const out = run({ ...context, mode: "event", event });
    const chronic = run(context);
    sums(out);
    const inside = new Set(footprint);
    for (const d of out.byDistrict) {
      if (!inside.has(d.district_code)) {
        expect(d.deltaEcl).toBe(0);
        expect(d.insuranceLoss).toBe(0);
      }
    }
    expect(out.group.loss).toBeGreaterThan(0);
    expect(out.group.ewcrs).toBe(chronic.group.ewcrs);
    expect(out.group.hotspots).toEqual(chronic.group.hotspots);
    expect(out.explain).toEqual(chronic.explain);
    expect(out.meta.mode).toBe("event");
  }, 60_000);
});
