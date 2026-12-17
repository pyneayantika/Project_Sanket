/**
 * Aggregation (ROADMAP 2.5): METHODOLOGY.md §6.5, A-23 and A-24 (v0.7).
 */
import { describe, expect, it } from "vitest";
import { districtScores, totals } from "@/engine/aggregate";
import type { ExposureResult } from "@/engine/aggregate";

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
