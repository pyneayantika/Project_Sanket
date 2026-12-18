/**
 * Backtest golden tests B-01 to B-06 (TESTING.md §2.1, METHODOLOGY §12.3–12.4, ROADMAP 4.5.4).
 *
 * Fixture: 100 districts, one NBFC_MSME book each, 24 months of DPD history (Jan 2023 – Dec 2024)
 * flat at 2%. Season start 1 April 2024 (unflagged window: May–July).
 * - 15 TP: flagged in April–June, DPD30 +2 pp in July 2024. Flag date = 1 July − 7 × lead days,
 *   so each lead is a whole number of weeks; leads 1, 2, 3, 3, 4 ×7, 5, 6, 8, 12 → median 4.
 * - 10 FP: flagged 3 June, no rise.
 * - 5 FN: not flagged, +2 pp in July (inside May–July).
 * - 70 TN: not flagged, no rise.
 * Results go through the real path: DPD rows → evaluateBacktest → metrics → headline.
 */
import { describe, expect, it } from "vitest";
import {
  addMonths,
  backtestHeadline,
  backtestMetrics,
  dayNumber,
  evaluateBacktest,
} from "@/engine/backtest";
import type { DpdObservation, Flags } from "@/engine/backtest";

const SEASON = "2024-04-01";
const STRESS_MONTH = "2024-07";
const TP_LEADS = [1, 2, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 6, 8, 12];

const isoFromDay = (n: number) =>
  new Date(n * 86_400_000).toISOString().slice(0, 10);

function book(code: string, stressed: boolean): DpdObservation[] {
  return Array.from({ length: 24 }, (_, i) => {
    const month = addMonths("2023-01", i);
    return {
      segment: "NBFC_MSME" as const,
      district_code: code,
      month,
      exposure_inr: 1_000_000,
      dpd30_rate: stressed && month === STRESS_MONTH ? 0.04 : 0.02,
    };
  });
}

/** Districts 1–100: 1–15 TP, 16–25 FP, 26–30 FN, 31–100 TN. */
function fixture(): { rows: DpdObservation[]; flags: Flags } {
  const rows: DpdObservation[] = [];
  const flags: Record<string, string> = {};
  const july1 = dayNumber(`${STRESS_MONTH}-01`);
  for (let d = 1; d <= 100; d++) {
    const code = String(d);
    if (d <= 15) {
      flags[code] = isoFromDay(july1 - 7 * TP_LEADS[d - 1]!);
      rows.push(...book(code, true));
    } else if (d <= 25) {
      flags[code] = "2024-06-03";
      rows.push(...book(code, false));
    } else {
      rows.push(...book(code, d <= 30));
    }
  }
  return { rows, flags };
}

describe("backtest golden tests (TESTING.md §2.1)", () => {
  const { rows, flags } = fixture();
  const result = evaluateBacktest(rows, flags, SEASON);
  const m = result.metrics;

  it("fixture: 100 districts, 20 stressed, 25 flagged of which 15 stressed", () => {
    expect(m.districts).toBe(100);
    expect(result.outcomes.filter((o) => o.firstStressedMonth).length).toBe(20);
    expect(Object.keys(result.flags)).toHaveLength(25);
  });

  it("B-01 confusion matrix: TP 15, FP 10, FN 5, TN 70", () => {
    expect([m.tp, m.fp, m.fn, m.tn]).toEqual([15, 10, 5, 70]);
    const byOutcome = (o: string) =>
      result.outcomes
        .filter((x) => x.outcome === o)
        .map((x) => Number(x.district_code));
    expect(byOutcome("TP")).toEqual(
      Array.from({ length: 15 }, (_, i) => i + 1),
    );
    expect(byOutcome("FN")).toEqual([26, 27, 28, 29, 30]);
  });

  it("B-02 recall 0.75, precision 0.60", () => {
    expect(m.recall).toBeCloseTo(0.75, 12);
    expect(m.precision).toBeCloseTo(0.6, 12);
  });

  it("B-03 lift = 0.60 / (5 / 75) = 9.0", () => {
    expect(m.lift).toBeCloseTo(0.6 / (5 / 75), 12);
    expect(m.lift).toBeCloseTo(9, 12);
  });

  it("B-04 median lead time 4 weeks; negative lead times floored to 0", () => {
    const leads = result.outcomes
      .filter((o) => o.outcome === "TP")
      .map((o) => o.leadWeeks);
    expect(leads).toEqual(TP_LEADS);
    expect(m.medianLeadWeeks).toBe(4);
    // Floor: a lead below 0 counts as 0 in the median (a flag dated after stress began).
    const tp = (leadWeeks: number) => ({
      flagged: true,
      stressed: true,
      leadWeeks,
      exposure: 1,
    });
    expect(backtestMetrics([tp(-6), tp(-2), tp(-1)]).medianLeadWeeks).toBe(0);
    expect(backtestMetrics([tp(-3), tp(4), tp(5)]).medianLeadWeeks).toBe(4);
  });

  it('B-05 no unflagged districts → lift "n/a" with no division error', () => {
    const allFlagged: Record<string, string> = {};
    for (let d = 1; d <= 100; d++) allFlagged[String(d)] = "2024-06-03";
    const r = evaluateBacktest(rows, allFlagged, SEASON);
    expect([r.metrics.fn, r.metrics.tn]).toEqual([0, 0]);
    expect(r.metrics.lift).toBeNull();
    expect(backtestHeadline(r.metrics)).toContain("lift n/a");
    expect(backtestHeadline(r.metrics)).not.toMatch(/NaN|Infinity/);
  });

  it('B-06 headline renders "75% … 4 weeks … precision 60% … lift 9.0×"', () => {
    const headline = backtestHeadline(m);
    expect(headline).toMatch(/75%.*4 weeks.*precision 60%.*lift 9\.0×/);
    expect(headline).toBe(
      "Sanket would have flagged 75% of districts that later saw DPD stress, a median of 4 weeks ahead (precision 60%, lift 9.0×).",
    );
  });
});
