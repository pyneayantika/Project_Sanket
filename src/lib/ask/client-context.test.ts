// @vitest-environment node
import { gunzipSync } from "node:zlib";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  getDistrictDetail,
  getEntitySummary,
  getGroupSummary,
  getTopDistricts,
} from "@/lib/aggregates-query";
import { MAX_ASK_BODY_BYTES, MAX_ASK_WIRE_BYTES } from "@/lib/llm/guard";
import {
  ASK_NUMBER_SIGNIFICANT_DIGITS,
  slimAskContext,
} from "./client-context";
import { gzipJson } from "./compress";
import {
  DEMO_SCALE_DISTRICTS,
  demoScaleAskContext,
} from "./ask-transport.fixture";

/** Compare tool outputs after rounding to the precision the slim context keeps. */
function approx<T>(v: T): T {
  return JSON.parse(
    JSON.stringify(v, (_k, x: unknown) =>
      typeof x === "number" && !Number.isInteger(x)
        ? Number(x.toPrecision(ASK_NUMBER_SIGNIFICANT_DIGITS - 2))
        : x,
    ),
  ) as T;
}

describe("Ask context transport (ADR-081)", () => {
  const full = demoScaleAskContext("2030", "hothouse");
  const slim = slimAskContext(full);

  it("demo-scale context fits the wire and unzipped limits with headroom", async () => {
    expect(full.engine.bySegmentDistrict.length).toBe(DEMO_SCALE_DISTRICTS * 6);
    const payload = { question: "q", context: slim, dataMode: "demo" };
    const wire = await gzipJson(payload);
    expect(wire.byteLength).toBeLessThan(MAX_ASK_WIRE_BYTES / 2);
    const json = gunzipSync(wire).toString("utf8");
    // Worst case (every segment in every district) is ~4 MB; the cap is 8 MB.
    expect(Buffer.byteLength(json)).toBeLessThan(MAX_ASK_BODY_BYTES * 0.6);
    expect(JSON.parse(json)).toEqual(JSON.parse(JSON.stringify(payload)));
  });

  it("the slim context is smaller than the full one", () => {
    expect(JSON.stringify(slim).length).toBeLessThan(
      JSON.stringify(full).length * 0.8,
    );
  });

  it("every Ask tool gives the same answer on the slim context", () => {
    const codes = ["1", "17", "400", String(DEMO_SCALE_DISTRICTS)];
    expect(approx(getGroupSummary(slim))).toEqual(
      approx(getGroupSummary(full)),
    );
    for (const entity of ["NBFC", "HFC", "GI"] as const) {
      expect(approx(getEntitySummary(slim, { entity }))).toEqual(
        approx(getEntitySummary(full, { entity })),
      );
    }
    for (const args of [
      {},
      { peril: "heat" as const, min_score: 40, limit: 50 },
      { segment: "HFC_HOME" as const, peril: "rain" as const, limit: 20 },
      { entity: "GI" as const, peril: "cyclone" as const },
    ]) {
      expect(approx(getTopDistricts(slim, args))).toEqual(
        approx(getTopDistricts(full, args)),
      );
    }
    for (const district_code of codes) {
      const s = getDistrictDetail(slim, { district_code });
      const f = getDistrictDetail(full, { district_code });
      // Scores for horizons the run did not use are dropped on purpose.
      expect(approx({ ...s, hazard_scores: null })).toEqual(
        approx({ ...f, hazard_scores: null }),
      );
    }
  });

  it("keeps baseline and the run's horizon / scenario only, and no map centroids", () => {
    const h = slim.hazard![0]! as unknown as Record<string, unknown>;
    expect(Object.keys(h.scores as object).sort()).toEqual([
      "2030",
      "baseline",
    ]);
    expect(Object.keys((h.scores as Record<string, object>)["2030"]!)).toEqual([
      "hothouse",
    ]);
    expect(h.centroid).toBeUndefined();
    expect(slim.engine.explainByEntity).toEqual({});
  });

  it("baseline runs keep baseline scores only", () => {
    const b = slimAskContext(demoScaleAskContext("baseline", "hothouse"));
    expect(Object.keys(b.hazard![0]!.scores)).toEqual(["baseline"]);
  });

  it("sends no row identifiers", async () => {
    const json = JSON.stringify(slim);
    expect(json).not.toMatch(/loan_id|policy_id|"L0-0"|"P0-0"/);
  });

  it("rounding keeps relative error within the kept precision (property)", () => {
    fc.assert(
      fc.property(
        fc.double({
          min: -1e12,
          max: 1e12,
          noNaN: true,
          noDefaultInfinity: true,
        }),
        (x) => {
          const ctx = {
            engine: { meta: full.engine.meta, group: { loss: x } },
            hazard: [],
          } as unknown as typeof full;
          const y = slimAskContext(ctx).engine.group.loss;
          const tol = Math.abs(x) * 10 ** (1 - ASK_NUMBER_SIGNIFICANT_DIGITS);
          expect(Math.abs(y - x)).toBeLessThanOrEqual(tol);
        },
      ),
      { numRuns: 200 },
    );
  });
});
