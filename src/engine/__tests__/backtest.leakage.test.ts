/**
 * Backtest leakage tests L-01 to L-03 (TESTING.md §2.3, METHODOLOGY §12.1, ROADMAP 4.5.4).
 * No flag may depend on hazard data dated after its flag date. Property tests over random
 * dates, random daily series and random future scores.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { SegmentCode } from "@/config";
import { LENDING_SEGMENTS } from "@/config";
import { districtHazard } from "@/engine/__tests__/fixtures";
import type { Set3 } from "@/engine/__tests__/fixtures";
import {
  acuteFlags,
  chronicFlags,
  dayNumber,
  pointInTime,
  runBacktest,
} from "@/engine/backtest";
import type { AcuteRule, DailySeries, DpdObservation } from "@/engine/backtest";

const DAY0 = dayNumber("2023-01-01");
const iso = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** A day offset from 2023-01-01, across about two years. */
const dayArb = fc.integer({ min: 0, max: 730 });

const valueArb = fc.option(fc.double({ min: 20, max: 50, noNaN: true }), {
  nil: null,
  freq: 6,
});

/** Random consecutive daily series: 1–5 districts, 1–60 days, values around a 42 °C threshold. */
const seriesArb: fc.Arbitrary<DailySeries> = fc
  .tuple(
    fc.integer({ min: 1, max: 5 }),
    fc.integer({ min: 1, max: 60 }),
    dayArb,
  )
  .chain(([k, n, start]) =>
    fc
      .array(fc.array(valueArb, { minLength: k, maxLength: k }), {
        minLength: n,
        maxLength: n,
      })
      .map((rows) => ({
        codes: Array.from({ length: k }, (_, i) => String(i + 1)),
        days: rows.map((values, i) => ({
          date: iso(DAY0 + start + i),
          values,
        })),
      })),
  );

const ruleArb: fc.Arbitrary<AcuteRule> = fc
  .tuple(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 0, max: 12 }))
  .map(([minDays, extra]) => ({
    threshold: 42,
    minDays,
    spanDays: minDays + extra,
  }));

/** The series with district `i`'s values replaced on days after `cut` (inclusive = false). */
function rewriteAfter(
  s: DailySeries,
  cut: string,
  replace: (i: number, day: number) => number | null,
  only?: ReadonlySet<number>,
): DailySeries {
  const c = dayNumber(cut);
  return {
    codes: s.codes,
    days: s.days.map((d, t) =>
      dayNumber(d.date) <= c
        ? d
        : {
            date: d.date,
            values: d.values.map((v, i) =>
              only && !only.has(i) ? v : replace(i, t),
            ),
          },
    ),
  };
}

describe("backtest leakage tests (TESTING.md §2.3)", () => {
  it("L-01 the point-in-time loader never passes a record dated after as_of (random dates)", () => {
    fc.assert(
      fc.property(fc.array(dayArb, { maxLength: 60 }), dayArb, (days, asOf) => {
        const records = days.map((n, i) => ({ date: iso(DAY0 + n), i }));
        const out = pointInTime(records, iso(DAY0 + asOf));
        // Nothing later than as_of; nothing on or before it is lost; order kept.
        expect(out.every((r) => dayNumber(r.date) <= DAY0 + asOf)).toBe(true);
        expect(out.map((r) => r.i)).toEqual(
          records
            .filter((r) => dayNumber(r.date) <= DAY0 + asOf)
            .map((r) => r.i),
        );
      }),
    );
  });

  it("L-01 every acute flag is reproduced from the records dated on or before its flag date alone", () => {
    fc.assert(
      fc.property(seriesArb, ruleArb, (s, rule) => {
        const flags = acuteFlags(s, rule);
        for (const [code, date] of Object.entries(flags)) {
          const visible = { codes: s.codes, days: pointInTime(s.days, date) };
          expect(visible.days.every((d) => d.date <= date)).toBe(true);
          expect(acuteFlags(visible, rule)[code]).toBe(date);
        }
      }),
    );
  });

  it("L-02 the chronic method uses only 1991–2020 climatology: future scores and dated observations never move a flag", () => {
    const score = fc.option(fc.double({ min: 0, max: 100, noNaN: true }), {
      nil: null,
      freq: 8,
    });
    const set3: fc.Arbitrary<Set3> = fc.record({
      heat: score,
      rain: score,
      cyclone: score,
    });
    const segs = fc.subarray([...LENDING_SEGMENTS] as SegmentCode[], {
      minLength: 1,
    });
    fc.assert(
      fc.property(
        fc.array(fc.tuple(set3, set3, set3, segs), {
          minLength: 1,
          maxLength: 6,
        }),
        seriesArb,
        (districts, series) => {
          const segments = new Map(
            districts.map(([, , , s], i) => [String(i + 1), s]),
          );
          const baselineOnly = districts.map(([base], i) =>
            districtHazard(String(i + 1), base),
          );
          const withFutures = districts.map(([base, f1], i) =>
            districtHazard(String(i + 1), base, f1),
          );
          const otherFutures = districts.map(([base, , f2], i) =>
            districtHazard(String(i + 1), base, f2),
          );
          const expected = chronicFlags(baselineOnly, segments, "2024-04-01");
          expect(chronicFlags(withFutures, segments, "2024-04-01")).toEqual(
            expected,
          );
          expect(chronicFlags(otherFutures, segments, "2024-04-01")).toEqual(
            expected,
          );

          // Through runBacktest: the dated series and the acute rule are not read for chronic flags.
          const dpd: DpdObservation[] = districts.flatMap(([, , , s], i) =>
            s.map((segment) => ({
              segment,
              district_code: String(i + 1),
              month: "2024-12",
              exposure_inr: 100,
              dpd30_rate: 0.02,
            })),
          );
          const run = (s: DailySeries, h: typeof withFutures) =>
            runBacktest({
              method: "chronic",
              seasonStart: "2024-04-01",
              series: s,
              acuteRule: { threshold: 42, minDays: 1, spanDays: 1 },
              hazard: h,
              dpd,
            }).flags;
          expect(run(series, otherFutures)).toEqual(
            run({ codes: [], days: [] }, withFutures),
          );
          expect(run(series, withFutures)).toEqual(expected);
        },
      ),
    );
  });

  it("L-03 changing post-flag hazard data does not change any flag", () => {
    const noise = fc.array(
      fc.option(fc.double({ min: -100, max: 200, noNaN: true }), { nil: null }),
      {
        minLength: 64,
        maxLength: 64,
      },
    );
    fc.assert(
      fc.property(seriesArb, ruleArb, noise, fc.nat(), (s, rule, n, pick) => {
        const flags = acuteFlags(s, rule);
        const replace = (i: number, t: number) =>
          n[(i * 7 + t) % n.length] ?? null;

        // (a) Rewrite each flagged district's own data after its flag date: the whole map is unchanged.
        let rewritten = s;
        for (const [code, date] of Object.entries(flags)) {
          rewritten = rewriteAfter(
            rewritten,
            date,
            replace,
            new Set([s.codes.indexOf(code)]),
          );
        }
        expect(acuteFlags(rewritten, rule)).toEqual(flags);

        // (b) Rewrite every district after a cut-off: every flag dated on or before it is unchanged.
        const cut = s.days[pick % s.days.length]!.date;
        const after = acuteFlags(rewriteAfter(s, cut, replace), rule);
        for (const [code, date] of Object.entries(flags)) {
          if (date <= cut) expect(after[code]).toBe(date);
        }
        // …and no district gains a flag dated on or before the cut-off.
        for (const [code, date] of Object.entries(after)) {
          if (date <= cut) expect(flags[code]).toBe(date);
        }
      }),
    );
  });
});
