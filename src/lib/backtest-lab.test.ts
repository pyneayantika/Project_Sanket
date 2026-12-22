/** Backtest Lab view model (ROADMAP 4.5.5): inputs, texts, rows and map categories. */
import { describe, expect, it } from "vitest";
import {
  BACKTEST,
  BACKTEST_OUTCOME_DARK,
  BACKTEST_OUTCOME_STYLE,
  BACKTEST_PRESETS,
  BACKTEST_TEXT,
} from "@/config";
import { districtHazard } from "@/engine/__tests__/fixtures";
import { DEFAULT_STRESS_SETTINGS, runBacktest } from "@/engine/backtest";
import type { BacktestMetrics, BacktestResult } from "@/engine/backtest";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine/index";
import {
  acuteRule,
  backtestInputs,
  confusionCells,
  cutoffText,
  formatIsoDate,
  formatIsoMonth,
  metricRows,
  outcomeByDistrict,
  outcomeColour,
  outcomeDetail,
  outcomeFill,
  outcomeTiles,
  presetById,
  ruleText,
  segmentRows,
} from "@/lib/backtest-lab";
import type { BacktestData } from "@/store/app-store";
import { backtestFixture } from "@/lib/__tests__/backtest-fixture";

const m = (over: Partial<BacktestMetrics> = {}): BacktestMetrics => ({
  tp: 15,
  fp: 10,
  fn: 5,
  tn: 70,
  districts: 100,
  recall: 0.75,
  precision: 0.6,
  lift: 9,
  medianLeadWeeks: 4,
  exposureWeightedRecall: 0.5,
  ...over,
});

describe("inputs", () => {
  it("presets and acute rules come from config", () => {
    expect(presetById("heat_2024").peril).toBe("heat");
    expect(() => presetById("x" as never)).toThrow(/no backtest preset/);
    expect(acuteRule("heat")).toEqual({
      threshold: 42,
      minDays: BACKTEST.acuteMinDays.heat,
      spanDays: 14,
    });
    expect(acuteRule("rain")).toMatchObject({ threshold: 115.6, minDays: 1 });
  });

  it("one input per method with the preset, stress settings and assumption weights", () => {
    const { data, hazard } = backtestFixture();
    const stress = { ...DEFAULT_STRESS_SETTINGS, thresholdPp: 2 };
    const custom = {
      ...DEFAULT_ENGINE_ASSUMPTIONS,
      credit: {
        ...DEFAULT_ENGINE_ASSUMPTIONS.credit,
        beta: {
          ...DEFAULT_ENGINE_ASSUMPTIONS.credit.beta,
          NBFC_MSME: { heat: 1, rain: 0, cyclone: 0 },
        },
      },
    };
    const inputs = backtestInputs(data, hazard, custom, {
      presetId: "heat_2024",
      stress,
    });
    expect(inputs.chronic.method).toBe("chronic");
    expect(inputs.acute.method).toBe("acute");
    expect(inputs.acute).toMatchObject({
      seasonStart: "2024-04-01",
      stress,
      acuteRule: acuteRule("heat"),
      dpd: data.dpd,
    });
    expect(inputs.acute.series.codes).toEqual(data.events.district_codes);
    expect(inputs.chronic.weights!.beta.NBFC_MSME).toEqual({
      heat: 1,
      rain: 0,
      cyclone: 0,
    });
    const own = data.dpd.slice(0, 24);
    const mine = backtestInputs(
      data,
      hazard,
      DEFAULT_ENGINE_ASSUMPTIONS,
      { presetId: "heat_2024", stress },
      own,
    );
    expect(mine.chronic.dpd).toBe(own);
    expect(mine.acute.dpd).toBe(own);
    const rain = backtestInputs(data, hazard, DEFAULT_ENGINE_ASSUMPTIONS, {
      presetId: "chennai_floods_2023",
      stress,
    });
    expect(rain.acute.seasonStart).toBe(BACKTEST_PRESETS[1]!.seasonStart);
    expect(rain.acute.acuteRule.threshold).toBe(115.6);
  });
});

describe("text", () => {
  it("formats ISO dates and months without a locale", () => {
    expect(formatIsoDate("2024-04-01")).toBe("1 Apr 2024");
    expect(formatIsoDate("2023-12-31")).toBe("31 Dec 2023");
    expect(formatIsoMonth("2024-07")).toBe("Jul 2024");
  });

  it("states each method's flagging rule with the configured values", () => {
    expect(ruleText("chronic", "heat")).toBe(
      BACKTEST_TEXT.definitions.rule.chronic,
    );
    expect(ruleText("acute", "heat")).toBe(
      "Flagged on the first day the district has 3 or more days at or above 42 °C within 14 days, using only data up to that day.",
    );
    expect(ruleText("acute", "rain")).toContain(
      "1 or more days at or above 115.6 mm of rain within 14 days",
    );
  });

  it("states the cut-off", () => {
    expect(
      cutoffText({
        method: "chronic",
        asOf: "2024-04-01",
        climatology: "1991–2020",
      }),
    ).toBe(
      "Flags dated 1 Apr 2024, from 1991–2020 climatology only. No observation from the event is used.",
    );
    expect(
      cutoffText({
        method: "acute",
        firstFlag: "2024-04-17",
        lastFlag: "2024-06-10",
      }),
    ).toBe(
      "Each flag uses only data dated up to its own flag date (first 17 Apr 2024, last 10 Jun 2024).",
    );
    expect(
      cutoffText({ method: "acute", firstFlag: null, lastFlag: null }),
    ).toMatch(/No district met the rule/);
  });
});

describe("rows", () => {
  const result = (metrics: BacktestMetrics, bySegment = {}): BacktestResult =>
    ({ metrics, bySegment }) as BacktestResult;

  it("metric rows put both methods side by side with definitions; missing values read n/a", () => {
    const rows = metricRows({
      chronic: result(
        m({
          recall: 0.399,
          precision: 0.424,
          lift: 0.94,
          medianLeadWeeks: 30 / 7,
        }),
      ),
      acute: result(
        m({ lift: null, medianLeadWeeks: 1, exposureWeightedRecall: null }),
      ),
    });
    expect(rows.map((r) => [r.label, r.chronic, r.acute])).toEqual([
      ["Hit rate (recall)", "39.9%", "75.0%"],
      ["Precision", "42.4%", "60.0%"],
      ["Lift", "0.9×", "n/a"],
      ["Median lead time", "4.3 weeks", "1.0 week"],
      ["Exposure-weighted hit rate", "50.0%", "n/a"],
      ["Flagged districts", "25", "25"],
      ["Districts counted", "100", "100"],
    ]);
    expect(rows[2]!.definition).toBe(BACKTEST_TEXT.definitions.lift);
    expect(rows[0]!.definition).toBe(BACKTEST_TEXT.definitions.recall);
  });

  it("confusion cells in TP, FP, FN, TN order with outcome labels", () => {
    expect(confusionCells(m()).map((c) => [c.code, c.count, c.label])).toEqual([
      ["TP", 15, BACKTEST_OUTCOME_STYLE.TP.label],
      ["FP", 10, BACKTEST_OUTCOME_STYLE.FP.label],
      ["FN", 5, BACKTEST_OUTCOME_STYLE.FN.label],
      ["TN", 70, BACKTEST_OUTCOME_STYLE.TN.label],
    ]);
  });

  it("segment rows cover segments of either method, sorted; a missing segment reads n/a", () => {
    const rows = segmentRows({
      chronic: result(m(), { NBFC_MSME: m({ recall: 0.5 }) }),
      acute: result(m(), { HFC_HOME: m({ precision: null }), NBFC_MSME: m() }),
    });
    expect(rows.map((r) => r.segment)).toEqual(["HFC_HOME", "NBFC_MSME"]);
    expect(rows[0]!.values.chronic).toEqual({
      recall: "n/a",
      precision: "n/a",
      lift: "n/a",
    });
    expect(rows[0]!.values.acute.precision).toBe("n/a");
    expect(rows[1]!.values.chronic.recall).toBe("50.0%");
  });
});

describe("map", () => {
  it("colours districts by outcome and describes each one", () => {
    const { data, hazard } = backtestFixture();
    const inputs = backtestInputs(data, hazard, DEFAULT_ENGINE_ASSUMPTIONS, {
      presetId: "heat_2024",
      stress: DEFAULT_STRESS_SETTINGS,
    });
    const r = runBacktest(inputs.acute);
    const outcomes = outcomeByDistrict(r);
    expect([...outcomes]).toEqual([
      ["1", "TP"],
      ["2", "FP"],
      ["3", "FN"],
      ["4", "TN"],
    ]);
    expect(outcomeColour(outcomes, "1")).toBe(BACKTEST_OUTCOME_STYLE.TP.colour);
    expect(outcomeColour(outcomes, "99")).toBe(
      BACKTEST_OUTCOME_STYLE.none.colour,
    );
    expect(outcomeColour(outcomes, null)).toBe(
      BACKTEST_OUTCOME_STYLE.none.colour,
    );
    expect(outcomeDetail(r, "1")).toBe(
      "Hit (flagged, then stressed) · flagged 3 May 2024 · stress from Jun 2024 · lead 4.1 weeks",
    );
    expect(outcomeDetail(r, "3")).toBe(
      "Miss (stressed, not flagged) · stress from Jun 2024",
    );
    expect(outcomeDetail(r, "99")).toBe(BACKTEST_OUTCOME_STYLE.none.label);
  });

  it("the fixture's hazard covers every DPD district", () => {
    const {
      data,
      hazard,
    }: { data: BacktestData; hazard: ReturnType<typeof districtHazard>[] } =
      backtestFixture();
    const codes = new Set(hazard.map((h) => h.district_code));
    expect(data.dpd.every((r) => codes.has(r.district_code))).toBe(true);
  });
});

describe("command view helpers (ADR-089)", () => {
  const metrics = {
    tp: 3,
    fp: 1,
    fn: 2,
    tn: 4,
    districts: 10,
    recall: 0.6,
    precision: 0.75,
    lift: 2,
    medianLeadWeeks: 3,
    exposureWeightedRecall: 0.5,
  };

  it("gives hits, misses, false alarms and all clear with their shares", () => {
    expect(
      outcomeTiles(metrics).map((t) => [t.key, t.label, t.count, t.share]),
    ).toEqual([
      ["TP", "Hits", 3, 0.3],
      ["FN", "Misses", 2, 0.2],
      ["FP", "False alarms", 1, 0.1],
      ["TN", "All clear", 4, 0.4],
    ]);
    expect(
      outcomeTiles({
        ...metrics,
        tp: 0,
        fp: 0,
        fn: 0,
        tn: 0,
        districts: 0,
      }).map((t) => t.share),
    ).toEqual([0, 0, 0, 0]);
  });

  it("darkens only all clear and not evaluated on the dark map", () => {
    expect(outcomeFill("TP", true)).toBe(BACKTEST_OUTCOME_STYLE.TP.colour);
    expect(outcomeFill("TN", true)).toBe(BACKTEST_OUTCOME_DARK.colour.TN);
    expect(outcomeFill("TN")).toBe(BACKTEST_OUTCOME_STYLE.TN.colour);
    const outcomes = new Map([["1", "FN" as const]]);
    expect(outcomeColour(outcomes, "2", true)).toBe(
      BACKTEST_OUTCOME_DARK.colour.none,
    );
    expect(outcomeColour(outcomes, "1", true)).toBe(
      BACKTEST_OUTCOME_STYLE.FN.colour,
    );
  });
});
