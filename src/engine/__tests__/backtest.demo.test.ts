// @vitest-environment node
/**
 * Backtest engine on the committed demo files (ROADMAP 4.5.3): the TypeScript engine must give
 * the same confusion matrix and metrics as the pipeline's reference implementation
 * (`pipeline/backtest_demo.py`, used to calibrate κ: `pipeline/qa/kappa_calibration.md`).
 * Expected values were produced by that script on these exact files (demo DPD seed 7).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  BACKTEST,
  BACKTEST_ACUTE_THRESHOLDS,
  BACKTEST_PRESETS,
  DATA_FILES,
} from "@/config";
import type { BacktestPreset } from "@/config";
import { dpdFromCsv } from "@/data/loaders";
import { HazardDailyEventsFileSchema } from "@/data/schemas";
import type {
  DistrictHazard,
  DpdRow,
  HazardDailyEventsFile,
} from "@/data/schemas";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { acuteFlags, eventSeries, runBacktest } from "@/engine/backtest";
import type { BacktestFlagMethod } from "@/config";

const publicDir = path.resolve(import.meta.dirname, "../../../public");
const read = (file: string) =>
  readFileSync(path.join(publicDir, file), "utf-8");

let events: HazardDailyEventsFile;
let dpd: DpdRow[];
let hazard: DistrictHazard[];

beforeAll(() => {
  events = HazardDailyEventsFileSchema.parse(
    JSON.parse(read(DATA_FILES.hazardDailyEvents)),
  );
  dpd = dpdFromCsv(read(DATA_FILES.demoDpd));
  hazard = loadDemo().hazard;
}, 60_000);

const preset = (id: BacktestPreset["id"]) =>
  BACKTEST_PRESETS.find((p) => p.id === id)!;

function run(id: BacktestPreset["id"], method: BacktestFlagMethod) {
  const p = preset(id);
  return runBacktest({
    method,
    seasonStart: p.seasonStart,
    series: eventSeries(events, id),
    acuteRule: {
      threshold: BACKTEST_ACUTE_THRESHOLDS[p.peril],
      minDays: BACKTEST.acuteMinDays[p.peril],
      spanDays: BACKTEST.acuteRollingWindowDays,
    },
    hazard,
    dpd,
  });
}

describe("demo backtest matches the pipeline reference", () => {
  it("each preset's window exists, with its season start as the chronic flag date", () => {
    for (const p of BACKTEST_PRESETS) {
      const s = eventSeries(events, p.id);
      expect(s.peril).toBe(p.peril);
      expect(s.chronicFlagDate).toBe(p.seasonStart);
    }
  });

  it("2024 heatwave, acute: TP 227, FP 151, FN 85, TN 314 (recall 72.8%, precision 60.1%, lift 2.82, lead 2.29 weeks)", () => {
    const r = run("heat_2024", "acute");
    expect(Object.keys(r.flags)).toHaveLength(378);
    expect(r.metrics).toMatchObject({
      tp: 227,
      fp: 151,
      fn: 85,
      tn: 314,
      districts: 777,
    });
    expect(r.metrics.recall).toBeCloseTo(0.7275641025641025, 12);
    expect(r.metrics.precision).toBeCloseTo(0.6005291005291006, 12);
    expect(r.metrics.lift).toBeCloseTo(2.8189542483660133, 12);
    expect(r.metrics.medianLeadWeeks).toBeCloseTo(2.2857142857142856, 12);
    expect(r.metrics.exposureWeightedRecall).toBeCloseTo(
      0.7861518419653062,
      12,
    );
    expect(r.headline).toBe(
      "Sanket would have flagged 73% of districts that later saw DPD stress, a median of 2.3 weeks ahead (precision 60%, lift 2.8×).",
    );
    expect(r.cutoff).toMatchObject({ method: "acute" });
    expect(r.noHazard).toEqual([]);
  });

  it("2024 heatwave, acute, per segment: recall and precision as in the calibration report", () => {
    const r = run("heat_2024", "acute");
    const pct = (v: number | null) => Math.round(v! * 1000) / 10;
    expect(
      Object.fromEntries(
        Object.entries(r.bySegment).map(([s, m]) => [
          s,
          [pct(m.recall), pct(m.precision)],
        ]),
      ),
    ).toEqual({
      HFC_HOME: [51.2, 12.3],
      NBFC_2W: [73, 56],
      NBFC_CONSUMER: [58.9, 18.1],
      NBFC_MSME: [74.6, 59.8],
    });
  });

  it("Chennai floods 2023, acute: TP 1, FP 25, FN 36, TN 715 (no planted rain effect)", () => {
    const r = run("chennai_floods_2023", "acute");
    // 27 districts cross the rain threshold; 601 (flagged 6 Dec) has no lending book, so it is
    // not evaluated and not in the result's flags.
    const all = acuteFlags(eventSeries(events, "chennai_floods_2023"), {
      threshold: BACKTEST_ACUTE_THRESHOLDS.rain,
      minDays: BACKTEST.acuteMinDays.rain,
      spanDays: BACKTEST.acuteRollingWindowDays,
    });
    expect(Object.keys(all)).toHaveLength(27);
    expect(all["601"]).toBe("2023-12-06");
    expect(Object.keys(r.flags)).toHaveLength(26);
    expect(r.flags["601"]).toBeUndefined();
    expect(r.metrics).toMatchObject({ tp: 1, fp: 25, fn: 36, tn: 715 });
    expect(r.metrics.medianLeadWeeks).toBeCloseTo(10.571428571428571, 12);
  });

  it("chronic runs on every preset: flags dated at the season start, cut-off is the climatology", () => {
    for (const p of BACKTEST_PRESETS) {
      const r = run(p.id, "chronic");
      expect(new Set(Object.values(r.flags))).toEqual(new Set([p.seasonStart]));
      expect(r.cutoff).toEqual({
        method: "chronic",
        asOf: p.seasonStart,
        climatology: "1991–2020",
      });
      expect(r.metrics.districts).toBe(777);
    }
  });
});
