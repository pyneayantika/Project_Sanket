/**
 * Backtest engine (ROADMAP 4.5.3): METHODOLOGY.md §12 on small hand-checked fixtures.
 * The TESTING.md golden (B-01 to B-06) and leakage (L-01 to L-03) tests follow in 4.5.4;
 * the demo-data cross-check against the pipeline is in backtest.demo.test.ts.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BACKTEST, BACKTEST_PRESETS, BACKTEST_TEXT } from "@/config";
import type { SegmentCode } from "@/config";
import { districtHazard } from "@/engine/__tests__/fixtures";
import {
  acuteFlags,
  addMonths,
  backtestHeadline,
  backtestMetrics,
  chronicFlags,
  dayNumber,
  DEFAULT_STRESS_SETTINGS,
  evaluateBacktest,
  eventSeries,
  observationMonths,
  pointInTime,
  runBacktest,
  stressSegments,
} from "@/engine/backtest";
import type {
  BacktestInput,
  BacktestMetrics,
  DailySeries,
  DpdObservation,
} from "@/engine/backtest";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Consecutive days from `start`, one value per code per day. */
function series(
  codes: string[],
  start: string,
  values: (number | null)[][],
): DailySeries {
  const first = dayNumber(start);
  return {
    codes,
    days: values.map((v, i) => ({
      date: new Date((first + i) * 86_400_000).toISOString().slice(0, 10),
      values: v,
    })),
  };
}

const HEAT_RULE = { threshold: 42, minDays: 3, spanDays: 14 };

/** A 24-month DPD history for one district and segment: `rate(month)` gives the decimal rate. */
function history(
  code: string,
  segment: SegmentCode,
  rate: (month: string) => number,
  exposure = 1_000,
): DpdObservation[] {
  return Array.from({ length: 24 }, (_, i) => {
    const month = addMonths("2023-01", i);
    return {
      segment,
      district_code: code,
      month,
      exposure_inr: exposure,
      dpd30_rate: rate(month),
    };
  });
}

/** Flat at 2%, with `rise` pp extra in the listed 2024 months. */
const flatWithRise =
  (months: string[], risePp = 2) =>
  (month: string) =>
    0.02 + (months.includes(month) ? risePp / 100 : 0);

const metrics = (over: Partial<BacktestMetrics> = {}): BacktestMetrics => ({
  tp: 15,
  fp: 10,
  fn: 5,
  tn: 70,
  districts: 100,
  recall: 0.75,
  precision: 0.6,
  lift: 9,
  medianLeadWeeks: 4,
  exposureWeightedRecall: 0.8,
  ...over,
});

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

describe("dates", () => {
  it("counts days in UTC and rejects malformed or impossible dates", () => {
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(dayNumber("2024-03-01") - dayNumber("2024-02-28")).toBe(2);
    expect(() => dayNumber("2024-02-30")).toThrow(/not a calendar date/);
    expect(() => dayNumber("2024-2-3")).toThrow(/YYYY-MM-DD/);
  });

  it("shifts months across years", () => {
    expect(addMonths("2024-11", 3)).toBe("2025-02");
    expect(addMonths("2024-01", -12)).toBe("2023-01");
    expect(() => addMonths("2024-13", 1)).toThrow(/YYYY-MM/);
    expect(() => addMonths("24-01", 1)).toThrow(/YYYY-MM/);
  });

  it("§12.3: a flag on 9 May watches June, July and August", () => {
    expect(observationMonths("2024-05-09", 1, 3)).toEqual([
      "2024-06",
      "2024-07",
      "2024-08",
    ]);
    expect(observationMonths("2023-10-01", 1, 3)).toEqual([
      "2023-11",
      "2023-12",
      "2024-01",
    ]);
  });
});

// ---------------------------------------------------------------------------
// Point in time and flags (§12.1–12.2)
// ---------------------------------------------------------------------------

describe("pointInTime", () => {
  it("keeps records dated on or before as_of, in order", () => {
    const records = [
      { date: "2024-05-01", v: 1 },
      { date: "2024-05-02", v: 2 },
      { date: "2024-05-03", v: 3 },
    ];
    expect(pointInTime(records, "2024-05-02").map((r) => r.v)).toEqual([1, 2]);
    expect(pointInTime(records, "2024-04-30")).toEqual([]);
  });

  it("never returns a record dated after as_of (random dates)", () => {
    const day = fc.integer({ min: 19_000, max: 20_500 });
    const iso = (n: number) =>
      new Date(n * 86_400_000).toISOString().slice(0, 10);
    fc.assert(
      fc.property(fc.array(day, { maxLength: 40 }), day, (days, asOf) => {
        const out = pointInTime(
          days.map((n) => ({ date: iso(n) })),
          iso(asOf),
        );
        expect(out.every((r) => dayNumber(r.date) <= asOf)).toBe(true);
        expect(out).toHaveLength(days.filter((n) => n <= asOf).length);
      }),
    );
  });
});

describe("acuteFlags (§12.2)", () => {
  it("flags on the first day with ≥ 3 hot days in the trailing 14 days", () => {
    // District A: hot on days 0, 5, 9 → flagged on day 9. B: hot days 0 and 14 apart → never 3 in a window.
    const values = Array.from({ length: 20 }, (_, i) => [
      [0, 5, 9].includes(i) ? 43 : 30,
      [0, 14, 28].includes(i) ? 45 : 30,
    ]);
    const flags = acuteFlags(
      series(["1", "2"], "2024-05-01", values),
      HEAT_RULE,
    );
    expect(flags).toEqual({ "1": "2024-05-10" });
  });

  it("the window is calendar days: a hit 14 days earlier has dropped out", () => {
    // Hot on days 0, 13 → two hits on day 13; day 14 has only day 13 and 14 → still two.
    const values = Array.from({ length: 16 }, (_, i) => [
      [0, 13, 14].includes(i) ? 42 : 30,
    ]);
    expect(acuteFlags(series(["1"], "2024-05-01", values), HEAT_RULE)).toEqual(
      {},
    );
    // With a 15-day span, day 0 is still inside on day 14.
    expect(
      acuteFlags(series(["1"], "2024-05-01", values), {
        ...HEAT_RULE,
        spanDays: 15,
      }),
    ).toEqual({ "1": "2024-05-15" });
  });

  it("counts the threshold itself as a hit and missing values as no hit", () => {
    const rain = { threshold: 115.6, minDays: 1, spanDays: 14 };
    const s = series(["1", "2", "3"], "2023-11-30", [
      [115.6, null, 115.5],
      [0, 200, 0],
    ]);
    expect(acuteFlags(s, rain)).toEqual({
      "1": "2023-11-30",
      "2": "2023-12-01",
    });
  });

  it("rejects misaligned or unordered series and bad rules", () => {
    expect(() =>
      acuteFlags(series(["1", "2"], "2024-05-01", [[1]]), HEAT_RULE),
    ).toThrow(/1 values for 2 district codes/);
    const s = series(["1"], "2024-05-01", [[1], [2]]);
    expect(() =>
      acuteFlags({ ...s, days: [...s.days].reverse() }, HEAT_RULE),
    ).toThrow(/ascending/);
    expect(() => acuteFlags(s, { ...HEAT_RULE, minDays: 0 })).toThrow(
      /minDays/,
    );
    expect(() => acuteFlags(s, { ...HEAT_RULE, minDays: 15 })).toThrow(
      /cannot exceed/,
    );
    expect(() =>
      acuteFlags(s, { ...HEAT_RULE, threshold: Number.NaN }),
    ).toThrow(/threshold/);
  });

  it("a flag does not change when later days change (no look-ahead)", () => {
    const base = Array.from({ length: 30 }, (_, i) => [
      i >= 10 && i < 13 ? 44 : 30,
    ]);
    const before = acuteFlags(series(["1"], "2024-05-01", base), HEAT_RULE);
    const later = base.map((v, i) => (i > 12 ? [10] : v));
    expect(acuteFlags(series(["1"], "2024-05-01", later), HEAT_RULE)).toEqual(
      before,
    );
    expect(before).toEqual({ "1": "2024-05-13" });
  });
});

describe("chronicFlags (§12.2)", () => {
  const segments = new Map<string, SegmentCode[]>([
    ["1", ["NBFC_MSME"]],
    ["2", ["NBFC_MSME"]],
    ["3", ["HFC_HOME", "NBFC_2W"]],
    ["4", ["NBFC_MSME"]],
  ]);

  it("flags a district when any of its segments' baseline composite is Amber or Red", () => {
    const hazard = [
      districtHazard("1", { heat: 40, rain: 40, cyclone: 40 }), // exactly Amber
      districtHazard("2", { heat: 39, rain: 39, cyclone: 39 }), // Green
      // HFC: (0.1×90 + 0.3×10 + 0.4×10)/0.8 = 20 (Green); 2W: (0.6×90 + 0.5×10 + 0.6×10)/1.7 ≈ 38.2 (Green)
      districtHazard("3", { heat: 90, rain: 10, cyclone: 10 }),
    ];
    expect(chronicFlags(hazard, segments, "2024-04-01")).toEqual({
      "1": "2024-04-01",
    });
    const hotter = [
      ...hazard.slice(0, 2),
      districtHazard("3", { heat: 100, rain: 20, cyclone: 20 }), // 2W ≈ 48.2 → Amber
    ];
    expect(chronicFlags(hotter, segments, "2024-04-01")).toEqual({
      "1": "2024-04-01",
      "3": "2024-04-01",
    });
  });

  it("reads baseline climatology only: future horizons do not move a flag", () => {
    const hazard = [
      districtHazard(
        "2",
        { heat: 30, rain: 30, cyclone: 30 },
        { heat: 95, rain: 95, cyclone: 95 },
      ),
    ];
    expect(chronicFlags(hazard, segments, "2024-04-01")).toEqual({});
  });

  it("uses custom weights and skips districts with no score", () => {
    const hazard = [
      districtHazard("2", { heat: 90, rain: 0, cyclone: 0 }),
      districtHazard("4", { heat: null, rain: null, cyclone: null }),
    ];
    const heatOnly = {
      beta: {
        NBFC_MSME: { heat: 1, rain: 0, cyclone: 0 },
        NBFC_2W: { heat: 1, rain: 0, cyclone: 0 },
        NBFC_CONSUMER: { heat: 1, rain: 0, cyclone: 0 },
        HFC_HOME: { heat: 1, rain: 0, cyclone: 0 },
      },
      damageRatios: {} as never,
    };
    expect(chronicFlags(hazard, segments, "2024-04-01")).toEqual({});
    expect(chronicFlags(hazard, segments, "2024-04-01", heatOnly)).toEqual({
      "2": "2024-04-01",
    });
  });
});

// ---------------------------------------------------------------------------
// Stress and metrics (§12.3–12.4)
// ---------------------------------------------------------------------------

describe("stressSegments", () => {
  it("keeps segments with ≥ 5% of the district's latest exposure and drops zero-exposure districts", () => {
    const rows = [
      ...history("10", "NBFC_MSME", () => 0.02, 950),
      ...history("10", "HFC_HOME", () => 0.01, 50), // exactly 5%
      ...history("2", "NBFC_2W", () => 0.02, 960),
      ...history("2", "NBFC_CONSUMER", () => 0.02, 40), // 4%
      ...history("3", "NBFC_2W", () => 0.02, 0),
    ];
    expect([...stressSegments(rows)]).toEqual([
      ["2", ["NBFC_2W"]],
      ["10", ["HFC_HOME", "NBFC_MSME"]],
    ]);
  });

  it("uses each pair's latest month, even when rows are out of order", () => {
    const rows = [
      ...history("1", "NBFC_MSME", () => 0.02, 100),
      ...history("1", "HFC_HOME", () => 0.02, 100),
    ].reverse();
    const i = rows.findIndex(
      (r) => r.segment === "HFC_HOME" && r.month === "2023-01",
    );
    rows[i] = { ...rows[i]!, exposure_inr: 1 }; // an old month: ignored
    expect(stressSegments(rows).get("1")).toEqual(["HFC_HOME", "NBFC_MSME"]);
    const j = rows.findIndex(
      (r) => r.segment === "HFC_HOME" && r.month === "2024-12",
    );
    rows[j] = { ...rows[j]!, exposure_inr: 1 }; // the latest month: HFC falls below 5%
    expect(stressSegments(rows).get("1")).toEqual(["NBFC_MSME"]);
  });
});

describe("evaluateBacktest", () => {
  const season = "2024-04-01";

  it("classifies TP, FP, FN, TN with the §12.3 windows and lead times", () => {
    const rows = [
      // 1: flagged 9 May, stressed in July → TP, lead = (1 Jul − 9 May) / 7 = 53 / 7 weeks.
      ...history("1", "NBFC_MSME", flatWithRise(["2024-07"])),
      // 2: flagged, stress in May only (before its window June–Aug) → FP.
      ...history("2", "NBFC_MSME", flatWithRise(["2024-05"])),
      // 3: not flagged, stressed in May (window May–July from 1 April) → FN.
      ...history("3", "NBFC_MSME", flatWithRise(["2024-05"])),
      // 4: not flagged, stressed only in September → TN.
      ...history("4", "NBFC_MSME", flatWithRise(["2024-09"])),
    ];
    const flags = { "1": "2024-05-09", "2": "2024-05-09", "99": "2024-05-01" };
    const r = evaluateBacktest(rows, flags, season);
    expect(r.outcomes.map((o) => [o.district_code, o.outcome])).toEqual([
      ["1", "TP"],
      ["2", "FP"],
      ["3", "FN"],
      ["4", "TN"],
    ]);
    expect(r.flags).toEqual({ "1": "2024-05-09", "2": "2024-05-09" });
    expect(r.outcomes[0]).toMatchObject({
      firstStressedMonth: "2024-07",
      exposure: 1_000,
      segments: ["NBFC_MSME"],
    });
    expect(r.outcomes[0]!.leadWeeks).toBeCloseTo(53 / 7, 12);
    expect(r.outcomes[2]!.leadWeeks).toBeNull();
    expect(r.metrics).toMatchObject({
      tp: 1,
      fp: 1,
      fn: 1,
      tn: 1,
      districts: 4,
    });
  });

  it("an exact τ rise counts; a rise just below does not; a missing year-earlier month is skipped", () => {
    const exact = history("1", "NBFC_MSME", (m) =>
      m === "2024-05" ? 0.025 : 0.01,
    );
    const below = history("2", "NBFC_MSME", (m) =>
      m === "2024-05" ? 0.02499 : 0.01,
    );
    const gap = history("3", "NBFC_MSME", (m) =>
      m === "2024-05" ? 0.05 : 0.01,
    ).filter((r) => r.month !== "2023-05");
    const r = evaluateBacktest([...exact, ...below, ...gap], {}, season);
    expect(r.outcomes.map((o) => o.outcome)).toEqual(["FN", "TN", "TN"]);
  });

  it("a district is stressed through any eligible segment, never an ineligible one", () => {
    const rows = [
      ...history("1", "NBFC_MSME", () => 0.02, 990),
      ...history("1", "HFC_HOME", flatWithRise(["2024-05"]), 10), // 1% share: ignored
      ...history("2", "NBFC_MSME", () => 0.02, 900),
      ...history("2", "NBFC_2W", flatWithRise(["2024-06"]), 100),
    ];
    const r = evaluateBacktest(rows, {}, season);
    expect(r.outcomes.map((o) => [o.district_code, o.outcome])).toEqual([
      ["1", "TN"],
      ["2", "FN"],
    ]);
    expect(r.outcomes[1]!.exposure).toBe(1_000);
  });

  it("the window starts the month after the flag: June stress after a 20 June flag is not a hit", () => {
    // Window starts at month 1 (≥ 1 is enforced), so a lead time is never negative here;
    // flooring at 0 is checked on backtestMetrics.
    const rows = history("1", "NBFC_MSME", flatWithRise(["2024-06"]));
    const r = evaluateBacktest(rows, { "1": "2024-06-20" }, season, {
      ...DEFAULT_STRESS_SETTINGS,
      windowStartMonth: 1,
      windowEndMonth: 1,
    });
    expect(r.outcomes[0]!.outcome).toBe("FP");
    expect(() =>
      evaluateBacktest(rows, { "1": "2024-06-20" }, season, {
        ...DEFAULT_STRESS_SETTINGS,
        windowStartMonth: 0,
      }),
    ).toThrow(/observation window/);
  });

  it("follows edited stress settings", () => {
    const rows = history("1", "NBFC_MSME", flatWithRise(["2024-05"], 1));
    expect(evaluateBacktest(rows, {}, season).metrics.fn).toBe(0);
    expect(
      evaluateBacktest(rows, {}, season, {
        ...DEFAULT_STRESS_SETTINGS,
        thresholdPp: 1,
      }).metrics.fn,
    ).toBe(1);
  });

  it("rejects bad settings and bad rows", () => {
    const rows = history("1", "NBFC_MSME", () => 0.02);
    const bad = (over: Partial<typeof DEFAULT_STRESS_SETTINGS>) => () =>
      evaluateBacktest(rows, {}, season, {
        ...DEFAULT_STRESS_SETTINGS,
        ...over,
      });
    expect(bad({ thresholdPp: 0 })).toThrow(/threshold/);
    expect(bad({ windowEndMonth: 0 })).toThrow(/observation window/);
    expect(bad({ windowStartMonth: 1.5 })).toThrow(/observation window/);
    expect(bad({ exposureShare: 2 })).toThrow(/exposure share/);
    expect(() => evaluateBacktest([...rows, rows[0]!], {}, season)).toThrow(
      /duplicate DPD row/,
    );
    expect(() =>
      evaluateBacktest([{ ...rows[0]!, dpd30_rate: 2 }], {}, season),
    ).toThrow(/dpd30_rate/);
    expect(() =>
      evaluateBacktest([{ ...rows[0]!, exposure_inr: -1 }], {}, season),
    ).toThrow(/exposure_inr/);
    expect(() => evaluateBacktest(rows, {}, "2024-04-31")).toThrow(/calendar/);
  });
});

describe("backtestMetrics (§12.4)", () => {
  /** 100 districts: 25 flagged (15 stressed), 75 unflagged (5 stressed). */
  const fixture = () => [
    ...[0, 2, 4, 4, 4, 4, 4, 4, 6, 8, 8, -3, 1, 9, 10].map((lead) => ({
      flagged: true,
      stressed: true,
      leadWeeks: lead,
      exposure: 10,
    })),
    ...Array.from({ length: 10 }, () => ({
      flagged: true,
      stressed: false,
      leadWeeks: null,
      exposure: 10,
    })),
    ...Array.from({ length: 5 }, () => ({
      flagged: false,
      stressed: true,
      leadWeeks: null,
      exposure: 30,
    })),
    ...Array.from({ length: 70 }, () => ({
      flagged: false,
      stressed: false,
      leadWeeks: null,
      exposure: 10,
    })),
  ];

  it("confusion matrix, recall, precision, lift, median lead and exposure-weighted recall", () => {
    const m = backtestMetrics(fixture());
    expect(m).toMatchObject({ tp: 15, fp: 10, fn: 5, tn: 70, districts: 100 });
    expect(m.recall).toBeCloseTo(0.75, 12);
    expect(m.precision).toBeCloseTo(0.6, 12);
    expect(m.lift).toBeCloseTo(0.6 / (5 / 75), 12);
    expect(m.medianLeadWeeks).toBe(4);
    expect(m.exposureWeightedRecall).toBeCloseTo(150 / 300, 12);
  });

  it("median of an even count is the mean of the middle two; negatives floor at 0", () => {
    const tp = (lead: number) => ({
      flagged: true,
      stressed: true,
      leadWeeks: lead,
      exposure: 1,
    });
    expect(
      backtestMetrics([tp(-5), tp(-1), tp(2), tp(6)]).medianLeadWeeks,
    ).toBe(1);
  });

  it("lift is n/a with no unflagged district or no unflagged stress; empty input gives nulls", () => {
    const flaggedOnly = fixture().filter((o) => o.flagged);
    expect(backtestMetrics(flaggedOnly).lift).toBeNull();
    const noUnflaggedStress = fixture().filter((o) => o.flagged || !o.stressed);
    expect(backtestMetrics(noUnflaggedStress).lift).toBeNull();
    expect(backtestMetrics([])).toEqual({
      tp: 0,
      fp: 0,
      fn: 0,
      tn: 0,
      districts: 0,
      recall: null,
      precision: null,
      lift: null,
      medianLeadWeeks: null,
      exposureWeightedRecall: null,
    });
  });
});

describe("backtestHeadline (§12.4)", () => {
  it("renders the sentence with whole percentages, weeks and lift", () => {
    expect(backtestHeadline(metrics())).toBe(
      "Sanket would have flagged 75% of districts that later saw DPD stress, a median of 4 weeks ahead (precision 60%, lift 9.0×).",
    );
    expect(
      backtestHeadline(
        metrics({
          recall: 0.7276,
          precision: 0.6005,
          lift: 2.819,
          medianLeadWeeks: 16 / 7,
        }),
      ),
    ).toBe(
      "Sanket would have flagged 73% of districts that later saw DPD stress, a median of 2.3 weeks ahead (precision 60%, lift 2.8×).",
    );
  });

  it("singular week, lift n/a, no stress and no hits", () => {
    expect(
      backtestHeadline(metrics({ medianLeadWeeks: 1, lift: null })),
    ).toContain("a median of 1 week ahead (precision 60%, lift n/a)");
    expect(
      backtestHeadline(
        metrics({ tp: 0, fn: 0, recall: null, medianLeadWeeks: null }),
      ),
    ).toBe(BACKTEST_TEXT.noStress);
    expect(
      backtestHeadline(
        metrics({
          tp: 0,
          fn: 7,
          recall: 0,
          precision: 0,
          lift: 0,
          medianLeadWeeks: null,
        }),
      ),
    ).toBe(
      "Sanket flagged none of the 7 districts that later saw DPD stress (precision 0%, lift 0.0×).",
    );
    expect(
      backtestHeadline(
        metrics({
          tp: 0,
          fp: 0,
          fn: 7,
          recall: 0,
          precision: null,
          lift: null,
          medianLeadWeeks: null,
        }),
      ),
    ).toBe(
      "Sanket flagged none of the 7 districts that later saw DPD stress (precision n/a, lift n/a).",
    );
  });
});

// ---------------------------------------------------------------------------
// runBacktest
// ---------------------------------------------------------------------------

describe("runBacktest", () => {
  // Districts 1–3 in the daily series; 4 has DPD rows but no series or hazard record.
  const daily = series(
    ["1", "2", "3"],
    "2024-05-01",
    Array.from({ length: 10 }, (_, i) => [
      i < 3 ? 45 : 30, // flagged 3 May
      i >= 5 && i < 8 ? 43 : 30, // flagged 8 May
      30, // never
    ]),
  );
  const dpd = [
    ...history("1", "NBFC_MSME", flatWithRise(["2024-06"]), 900),
    ...history("1", "HFC_HOME", () => 0.01, 100),
    ...history("2", "NBFC_MSME", () => 0.02),
    ...history("3", "NBFC_2W", flatWithRise(["2024-06"])),
    ...history("4", "NBFC_MSME", () => 0.02),
  ];
  const hazard = [
    districtHazard("1", { heat: 80, rain: 50, cyclone: 50 }),
    districtHazard("2", { heat: 10, rain: 10, cyclone: 10 }),
    districtHazard("3", { heat: 60, rain: 60, cyclone: 60 }),
  ];
  const input: BacktestInput = {
    method: "acute",
    seasonStart: "2024-04-01",
    series: daily,
    acuteRule: HEAT_RULE,
    hazard,
    dpd,
  };

  it("acute: flags from the series, metrics, segment breakdown and the per-flag cut-off", () => {
    const r = runBacktest(input);
    expect(r.flags).toEqual({ "1": "2024-05-03", "2": "2024-05-08" });
    expect(r.outcomes.map((o) => [o.district_code, o.outcome])).toEqual([
      ["1", "TP"],
      ["2", "FP"],
      ["3", "FN"],
      ["4", "TN"],
    ]);
    expect(r.cutoff).toEqual({
      method: "acute",
      firstFlag: "2024-05-03",
      lastFlag: "2024-05-08",
    });
    expect(r.noHazard).toEqual(["4"]);
    expect(Object.keys(r.bySegment)).toEqual([
      "HFC_HOME",
      "NBFC_2W",
      "NBFC_MSME",
    ]);
    expect(r.bySegment.NBFC_MSME).toMatchObject({ tp: 1, fp: 1, fn: 0, tn: 1 });
    expect(r.bySegment.HFC_HOME).toMatchObject({ tp: 0, fp: 1, fn: 0, tn: 0 });
    expect(r.headline).toBe(backtestHeadline(r.metrics));
    expect(r.method).toBe("acute");
  });

  it("chronic: flags at the season start from baseline climatology, per segment in the breakdown", () => {
    const r = runBacktest({ ...input, method: "chronic" });
    // 1: MSME (0.8×80 + 0.6×50 + 0.9×50)/2.3 ≈ 60.4 → Amber. 3: 2W 60 → Amber. 2: Green. 4: no record.
    expect(r.flags).toEqual({ "1": "2024-04-01", "3": "2024-04-01" });
    expect(r.cutoff).toEqual({
      method: "chronic",
      asOf: "2024-04-01",
      climatology: "1991–2020",
    });
    expect(r.outcomes.map((o) => o.outcome)).toEqual(["TP", "TN", "TP", "TN"]);
    // HFC_HOME alone in district 1: (0.1×80 + 0.3×50 + 0.4×50)/0.8 ≈ 53.8 → Amber, not stressed → FP.
    expect(r.bySegment.HFC_HOME).toMatchObject({ fp: 1 });
    expect(r.noHazard).toEqual(["4"]);
    expect(r.outcomes[0]!.leadWeeks).toBeCloseTo(61 / 7, 12);
  });

  it("is deterministic and rejects bad stress settings", () => {
    expect(runBacktest(input)).toEqual(runBacktest(input));
    expect(() =>
      runBacktest({
        ...input,
        stress: { ...DEFAULT_STRESS_SETTINGS, thresholdPp: -1 },
      }),
    ).toThrow(/threshold/);
  });

  it("with no DPD rows: nothing to evaluate", () => {
    const r = runBacktest({ ...input, dpd: [] });
    expect(r.metrics.districts).toBe(0);
    expect(r.headline).toBe(BACKTEST_TEXT.noStress);
    expect(r.cutoff).toEqual({
      method: "acute",
      firstFlag: null,
      lastFlag: null,
    });
  });
});

describe("presets and event windows", () => {
  it("season starts come from BACKTEST", () => {
    expect(BACKTEST_PRESETS.map((p) => [p.id, p.peril, p.seasonStart])).toEqual(
      [
        ["heat_2024", "heat", `2024-${BACKTEST.heatSeasonStart}`],
        [
          "chennai_floods_2023",
          "rain",
          `2023-${BACKTEST.northeastMonsoonSeasonStart}`,
        ],
      ],
    );
  });

  it("eventSeries picks a window by id", () => {
    const file = {
      district_codes: ["1"],
      windows: [
        {
          id: "w",
          label: "W",
          peril: "heat" as const,
          variable: "tmax" as const,
          unit: "degC" as const,
          start: "2024-05-01",
          end: "2024-05-01",
          chronic_flag_date: "2024-04-01",
          nearest_cell_fills: {},
          days: [{ date: "2024-05-01", values: [44] }],
        },
      ],
    };
    expect(eventSeries(file, "w")).toMatchObject({
      codes: ["1"],
      peril: "heat",
      chronicFlagDate: "2024-04-01",
    });
    expect(() => eventSeries(file, "x")).toThrow(/no event window/);
  });
});
