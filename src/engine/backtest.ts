/**
 * Layer 5, backtest: METHODOLOGY.md §12 (PRD M12). ROADMAP 4.5.3.
 * Pure: no React, DOM, fetch, Date.now or randomness. Dates are ISO strings (`YYYY-MM-DD`,
 * months `YYYY-MM`) and day arithmetic runs in UTC, so results do not depend on time zone.
 *
 * Point in time (§12.1): an acute flag on date D is decided from `pointInTime(days, D)` only,
 * records dated on or before D. The chronic flag reads baseline climatology (1991–2020) only,
 * never the dated series or future horizons.
 *
 * The pipeline's reference implementation (`pipeline/backtest_demo.py`, used to calibrate κ)
 * follows the same rules; a test checks both give the same confusion matrix on the demo data.
 */
import { BACKTEST, BACKTEST_TEXT, RAG, UPLOAD_RULES } from "@/config";
import type { BacktestFlagMethod, SegmentCode } from "@/config";
import type { DistrictHazard, HazardDailyEventsFile } from "@/data/schemas";
import {
  compositeScore,
  DEFAULT_HAZARD_WEIGHT_INPUTS,
  districtPerilScores,
  segmentHazardWeights,
} from "@/engine/hazard";
import type { HazardWeightInputs } from "@/engine/hazard";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One observed day: a value per district code, aligned with `DailySeries.codes`; null = no data. */
export type DatedDay = { date: string; values: readonly (number | null)[] };

export type DailySeries = {
  codes: readonly string[];
  /** Ascending by date. */
  days: readonly DatedDay[];
};

/** §12.2 acute rule: ≥ `minDays` days at or above `threshold` in a rolling `spanDays`-day window. */
export type AcuteRule = {
  threshold: number;
  minDays: number;
  spanDays: number;
};

/** §12.3 stress settings (editable in the Backtest Lab). */
export type StressSettings = {
  /** τ, percentage points. */
  thresholdPp: number;
  /** Observation window: calendar months `windowStartMonth`..`windowEndMonth` after the flag month. */
  windowStartMonth: number;
  windowEndMonth: number;
  /** A segment counts towards district stress if it holds at least this share of the district's exposure. */
  exposureShare: number;
};

export const DEFAULT_STRESS_SETTINGS: StressSettings = {
  thresholdPp: BACKTEST.stressThresholdPp,
  windowStartMonth: BACKTEST.observationWindowStartMonth,
  windowEndMonth: BACKTEST.observationWindowEndMonth,
  exposureShare: BACKTEST.districtSegmentExposureShare,
};

/** One DPD history row (DATA.md template `dpd_history`): rates as decimals in [0, 1]. */
export type DpdObservation = {
  segment: SegmentCode;
  district_code: string;
  month: string;
  exposure_inr: number;
  dpd30_rate: number;
};

/** District code → flag date. Districts that are not flagged are absent. */
export type Flags = Readonly<Record<string, string>>;

export type Outcome = "TP" | "FP" | "FN" | "TN";

export type DistrictOutcome = {
  district_code: string;
  outcome: Outcome;
  flagDate: string | null;
  /** First month (`YYYY-MM`) in the observation window with ΔDPD ≥ τ, or null. */
  firstStressedMonth: string | null;
  /** TP only: (start of first stressed month − flag date) in weeks, floored at 0 (§12.4). */
  leadWeeks: number | null;
  /** Latest exposure of the district (₹), summed over its segments. */
  exposure: number;
  /** Segments that count towards stress (≥ exposure share). */
  segments: SegmentCode[];
};

export type BacktestMetrics = {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  /** Districts evaluated: TP + FP + FN + TN. */
  districts: number;
  /** TP / (TP + FN); null when no district was stressed. */
  recall: number | null;
  /** TP / (TP + FP); null when no district was flagged. */
  precision: number | null;
  /** precision ÷ [FN / (FN + TN)]; null ("n/a") when that rate is 0 or undefined (§12.4). */
  lift: number | null;
  /** Median over TP districts of the lead time in weeks; null with no TP. */
  medianLeadWeeks: number | null;
  /** Σ exposure TP / Σ exposure (TP + FN); null when no stressed exposure. */
  exposureWeightedRecall: number | null;
};

/** What the flags could see (§12.1; the UI shows the cut-off). */
export type PointInTimeCutoff =
  | {
      method: "chronic";
      /** Flag date for every district: the event season start. */
      asOf: string;
      /** The chronic method reads baseline climatology only. */
      climatology: "1991–2020";
    }
  | {
      method: "acute";
      /** Each flag used only days dated on or before its own flag date. */
      firstFlag: string | null;
      lastFlag: string | null;
    };

export type BacktestEvaluation = {
  flags: Flags;
  outcomes: DistrictOutcome[];
  metrics: BacktestMetrics;
};

export type BacktestResult = BacktestEvaluation & {
  method: BacktestFlagMethod;
  cutoff: PointInTimeCutoff;
  /** District-level backtest on each segment's rows alone (PRD M12 segment breakdown). */
  bySegment: Partial<Record<SegmentCode, BacktestMetrics>>;
  /** DPD districts with no hazard record for the flag method (never flagged), sorted. */
  noHazard: string[];
  headline: string;
};

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;
const DAY_MS = 86_400_000;
/** Float tolerance for "ΔDPD ≥ τ" so an exact τ rise (e.g. 0.025 − 0.010) counts as stressed. */
const STRESS_EPSILON_PP = 1e-9;

/** ISO date → days since 1970-01-01 (UTC). Throws on a malformed or impossible date. */
export function dayNumber(date: string): number {
  const m = ISO_DATE.exec(date);
  if (!m) throw new RangeError(`date must be YYYY-MM-DD, got "${date}"`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    throw new RangeError(`"${date}" is not a calendar date`);
  }
  return ms / DAY_MS;
}

function monthIndex(month: string): number {
  const m = ISO_MONTH.exec(month);
  const mo = m ? Number(m[2]) : 0;
  if (!m || mo < 1 || mo > 12) {
    throw new RangeError(`month must be YYYY-MM, got "${month}"`);
  }
  return Number(m[1]) * 12 + mo - 1;
}

function monthFromIndex(index: number): string {
  const y = Math.floor(index / 12);
  return `${String(y).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** `YYYY-MM` shifted by `n` calendar months. */
export function addMonths(month: string, n: number): string {
  return monthFromIndex(monthIndex(month) + n);
}

/** Calendar months `first`..`last` after the month of `start` (§12.3: flag on 9 May → June–August for 1–3). */
export function observationMonths(
  start: string,
  first: number,
  last: number,
): string[] {
  dayNumber(start);
  const base = start.slice(0, 7);
  const out: string[] = [];
  for (let n = first; n <= last; n++) out.push(addMonths(base, n));
  return out;
}

// ---------------------------------------------------------------------------
// Point in time (§12.1) and flags (§12.2)
// ---------------------------------------------------------------------------

/**
 * The records a flag dated `asOf` may use: those dated on or before `asOf` (§12.1, TESTING L-01).
 * Every date is checked, so a malformed date cannot slip past the comparison.
 */
export function pointInTime<T extends { date: string }>(
  records: readonly T[],
  asOf: string,
): T[] {
  const cut = dayNumber(asOf);
  return records.filter((r) => dayNumber(r.date) <= cut);
}

/** The dated series of an event window in `hazard_daily_events`. Throws if the id is unknown. */
export function eventSeries(
  file: Pick<HazardDailyEventsFile, "district_codes" | "windows">,
  windowId: string,
): DailySeries & { peril: string; chronicFlagDate: string } {
  const window = file.windows.find((w) => w.id === windowId);
  if (!window) throw new RangeError(`no event window "${windowId}"`);
  return {
    codes: file.district_codes,
    days: window.days,
    peril: window.peril,
    chronicFlagDate: window.chronic_flag_date,
  };
}

function checkSeries(series: DailySeries): void {
  let previous = -Infinity;
  for (const day of series.days) {
    const n = dayNumber(day.date);
    if (n <= previous) {
      throw new RangeError(
        `days must be in ascending date order (${day.date})`,
      );
    }
    previous = n;
    if (day.values.length !== series.codes.length) {
      throw new RangeError(
        `${day.date}: ${day.values.length} values for ${series.codes.length} district codes`,
      );
    }
  }
}

function checkRule(rule: AcuteRule): void {
  if (!Number.isFinite(rule.threshold)) {
    throw new RangeError("acute threshold must be a number");
  }
  for (const key of ["minDays", "spanDays"] as const) {
    if (!Number.isInteger(rule[key]) || rule[key] < 1) {
      throw new RangeError(`${key} must be an integer >= 1`);
    }
  }
  if (rule.minDays > rule.spanDays) {
    throw new RangeError("minDays cannot exceed spanDays");
  }
}

/**
 * Acute flags (§12.2): a district is flagged on the first date D on which at least `minDays`
 * of the days in (D − spanDays, D] are at or above `threshold`. The decision for D reads
 * `pointInTime(series.days, D)` only, so no later observation can change it (L-01, L-03).
 * Missing values (null) never count as hits.
 */
export function acuteFlags(series: DailySeries, rule: AcuteRule): Flags {
  checkSeries(series);
  checkRule(rule);
  const flags: Record<string, string> = {};
  const open = new Set(series.codes.map((_, i) => i));
  for (const day of series.days) {
    if (open.size === 0) break;
    const asOf = dayNumber(day.date);
    const visible = pointInTime(series.days, day.date).filter(
      (d) => asOf - dayNumber(d.date) < rule.spanDays,
    );
    for (const i of [...open]) {
      let hits = 0;
      for (const d of visible) {
        const v = d.values[i];
        if (v !== null && v !== undefined && v >= rule.threshold) hits++;
      }
      if (hits >= rule.minDays) {
        flags[series.codes[i]!] = day.date;
        open.delete(i);
      }
    }
  }
  return flags;
}

/**
 * Chronic flags (§12.2): a district is flagged on `flagDate` (the season start) when the
 * baseline composite score (1991–2020 climatology only, TESTING L-02) of any of its segments
 * is Amber or Red (≥ 40). Districts without a hazard record are not flagged.
 */
export function chronicFlags(
  hazard: readonly DistrictHazard[],
  segmentsByDistrict: ReadonlyMap<string, readonly SegmentCode[]>,
  flagDate: string,
  weights: HazardWeightInputs = DEFAULT_HAZARD_WEIGHT_INPUTS,
): Flags {
  dayNumber(flagDate);
  const byCode = new Map(hazard.map((d) => [d.district_code, d]));
  const flags: Record<string, string> = {};
  for (const [code, segments] of segmentsByDistrict) {
    const district = byCode.get(code);
    if (!district) continue;
    // Baseline ignores the scenario argument (§4); only the 1991–2020 scores are read.
    const scores = districtPerilScores(district, "baseline", "orderly");
    const flagged = segments.some((segment) => {
      const { score } = compositeScore(
        scores,
        segmentHazardWeights(segment, weights),
      );
      return score !== null && score >= RAG.amberMin;
    });
    if (flagged) flags[code] = flagDate;
  }
  return flags;
}

// ---------------------------------------------------------------------------
// Stress (§12.3) and metrics (§12.4)
// ---------------------------------------------------------------------------

function checkStress(s: StressSettings): void {
  if (!Number.isFinite(s.thresholdPp) || s.thresholdPp <= 0) {
    throw new RangeError("stress threshold must be a number > 0 (pp)");
  }
  if (
    !Number.isInteger(s.windowStartMonth) ||
    !Number.isInteger(s.windowEndMonth) ||
    s.windowStartMonth < 1 ||
    s.windowEndMonth < s.windowStartMonth
  ) {
    throw new RangeError(
      "observation window must be whole months with 1 <= start <= end",
    );
  }
  if (!(s.exposureShare >= 0 && s.exposureShare <= 1)) {
    throw new RangeError("exposure share must be in [0, 1]");
  }
}

type Panel = {
  rate: Map<string, number>;
  /** District → segment → latest exposure. */
  exposure: Map<string, Map<SegmentCode, number>>;
};

const key = (segment: string, code: string, month: string) =>
  `${segment}|${code}|${month}`;

function buildPanel(rows: readonly DpdObservation[]): Panel {
  const rate = new Map<string, number>();
  const latest = new Map<string, { month: number; exposure: number }>();
  for (const r of rows) {
    const m = monthIndex(r.month);
    if (!(r.dpd30_rate >= 0 && r.dpd30_rate <= 1)) {
      throw new RangeError(
        `dpd30_rate must be a decimal in [0, 1] (${r.segment}, ${r.district_code}, ${r.month})`,
      );
    }
    if (!(Number.isFinite(r.exposure_inr) && r.exposure_inr >= 0)) {
      throw new RangeError(
        `exposure_inr must be >= 0 (${r.segment}, ${r.district_code}, ${r.month})`,
      );
    }
    const k = key(r.segment, r.district_code, r.month);
    if (rate.has(k)) {
      throw new RangeError(
        `duplicate DPD row for ${r.segment} in district ${r.district_code}, ${r.month}`,
      );
    }
    rate.set(k, r.dpd30_rate);
    const pair = `${r.segment}|${r.district_code}`;
    const seen = latest.get(pair);
    if (!seen || m > seen.month) {
      latest.set(pair, { month: m, exposure: r.exposure_inr });
    }
  }
  const exposure = new Map<string, Map<SegmentCode, number>>();
  for (const [pair, { exposure: value }] of latest) {
    const [segment, code] = pair.split("|") as [SegmentCode, string];
    let bySegment = exposure.get(code);
    if (!bySegment) exposure.set(code, (bySegment = new Map()));
    bySegment.set(segment, value);
  }
  return { rate, exposure };
}

/**
 * Segments that count towards each district's stress: those with at least `share` of the
 * district's latest exposure (§12.3). Districts with no exposure are left out (§12.4).
 * Ordered by numeric district code, then segment code.
 */
export function stressSegments(
  rows: readonly DpdObservation[],
  share: number = BACKTEST.districtSegmentExposureShare,
): Map<string, SegmentCode[]> {
  return eligible(buildPanel(rows), share).segments;
}

function eligible(
  panel: Panel,
  share: number,
): { segments: Map<string, SegmentCode[]>; totals: Map<string, number> } {
  const segments = new Map<string, SegmentCode[]>();
  const totals = new Map<string, number>();
  const codes = [...panel.exposure.keys()].sort(byCode);
  for (const code of codes) {
    const bySegment = panel.exposure.get(code)!;
    const total = [...bySegment.values()].reduce((a, b) => a + b, 0);
    if (total <= 0) continue;
    const list = [...bySegment]
      .filter(([, value]) => value >= share * total)
      .map(([segment]) => segment)
      .sort();
    segments.set(code, list);
    totals.set(code, total);
  }
  return { segments, totals };
}

function byCode(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * Stress (§12.3): the first month in the observation window in which any of `segments` has
 * DPD30 − DPD30 twelve months earlier ≥ τ (pp). Months with no row on either side are skipped.
 */
function firstStressedMonth(
  panel: Panel,
  code: string,
  segments: readonly SegmentCode[],
  start: string,
  s: StressSettings,
): string | null {
  for (const month of observationMonths(
    start,
    s.windowStartMonth,
    s.windowEndMonth,
  )) {
    const before = addMonths(month, -UPLOAD_RULES.yearOnYearLagMonths);
    for (const segment of segments) {
      const now = panel.rate.get(key(segment, code, month));
      const then = panel.rate.get(key(segment, code, before));
      if (now === undefined || then === undefined) continue;
      if ((now - then) * 100 >= s.thresholdPp - STRESS_EPSILON_PP) {
        return month;
      }
    }
  }
  return null;
}

/** Median of a non-empty list (mean of the two middle values for an even count). */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * §12.4 metrics from per-district outcomes. Lead times are floored at 0 (TESTING B-04); lift is
 * null ("n/a") when no district is unflagged or the unflagged stress rate is 0 (B-05).
 */
export function backtestMetrics(
  outcomes: readonly {
    flagged: boolean;
    stressed: boolean;
    leadWeeks: number | null;
    exposure: number;
  }[],
): BacktestMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let tpExposure = 0;
  let stressedExposure = 0;
  const leads: number[] = [];
  for (const o of outcomes) {
    if (o.stressed) stressedExposure += o.exposure;
    if (o.flagged && o.stressed) {
      tp++;
      tpExposure += o.exposure;
      if (o.leadWeeks !== null) leads.push(Math.max(0, o.leadWeeks));
    } else if (o.flagged) fp++;
    else if (o.stressed) fn++;
    else tn++;
  }
  const precision = tp + fp ? tp / (tp + fp) : null;
  const unflaggedRate = fn + tn ? fn / (fn + tn) : 0;
  return {
    tp,
    fp,
    fn,
    tn,
    districts: tp + fp + fn + tn,
    recall: tp + fn ? tp / (tp + fn) : null,
    precision,
    lift:
      precision !== null && unflaggedRate > 0
        ? precision / unflaggedRate
        : null,
    medianLeadWeeks: leads.length ? median(leads) : null,
    exposureWeightedRecall: stressedExposure
      ? tpExposure / stressedExposure
      : null,
  };
}

/**
 * Evaluates `flags` against DPD stress (§12.3–12.4). Window: months after the flag date for a
 * flagged district, after `seasonStart` for an unflagged one. District stress = stressed in any
 * segment with ≥ `exposureShare` of its exposure.
 */
export function evaluateBacktest(
  rows: readonly DpdObservation[],
  flags: Flags,
  seasonStart: string,
  settings: StressSettings = DEFAULT_STRESS_SETTINGS,
): BacktestEvaluation {
  checkStress(settings);
  dayNumber(seasonStart);
  const panel = buildPanel(rows);
  const { segments, totals } = eligible(panel, settings.exposureShare);
  return evaluateEligible(
    panel,
    segments,
    totals,
    flags,
    seasonStart,
    settings,
  );
}

function evaluateEligible(
  panel: Panel,
  segments: ReadonlyMap<string, SegmentCode[]>,
  totals: ReadonlyMap<string, number>,
  flags: Flags,
  seasonStart: string,
  settings: StressSettings,
): BacktestEvaluation {
  const outcomes: DistrictOutcome[] = [];
  const usedFlags: Record<string, string> = {};
  for (const [code, list] of segments) {
    const flagDate = Object.hasOwn(flags, code) ? flags[code]! : null;
    if (flagDate !== null) usedFlags[code] = flagDate;
    const stressedMonth = firstStressedMonth(
      panel,
      code,
      list,
      flagDate ?? seasonStart,
      settings,
    );
    const stressed = stressedMonth !== null;
    const outcome: Outcome =
      flagDate !== null ? (stressed ? "TP" : "FP") : stressed ? "FN" : "TN";
    outcomes.push({
      district_code: code,
      outcome,
      flagDate,
      firstStressedMonth: stressedMonth,
      leadWeeks:
        outcome === "TP"
          ? Math.max(
              0,
              (dayNumber(`${stressedMonth}-01`) - dayNumber(flagDate!)) / 7,
            )
          : null,
      exposure: totals.get(code)!,
      segments: list,
    });
  }
  const metrics = backtestMetrics(
    outcomes.map((o) => ({
      flagged: o.flagDate !== null,
      stressed: o.firstStressedMonth !== null,
      leadWeeks: o.leadWeeks,
      exposure: o.exposure,
    })),
  );
  return { flags: usedFlags, outcomes, metrics };
}

// ---------------------------------------------------------------------------
// Headline (§12.4)
// ---------------------------------------------------------------------------

function percent(value: number): string {
  return String(Math.round(value * 100));
}

function weeks(value: number): string {
  const rounded = Number(value.toFixed(1));
  return `${rounded} ${rounded === 1 ? "week" : "weeks"}`;
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(
    /\{(\w+)\}/g,
    (_, name: string) => values[name] ?? "",
  );
}

/**
 * The §12.4 headline: "Sanket would have flagged {recall}% of districts that later saw DPD
 * stress, a median of {lead} weeks ahead (precision {precision}%, lift {lift}×)." Lift reads
 * "n/a" when it is undefined. With no stressed district, or no hit, a plain statement instead.
 */
export function backtestHeadline(
  m: BacktestMetrics,
  text: typeof BACKTEST_TEXT = BACKTEST_TEXT,
): string {
  const lift = m.lift === null ? text.notAvailable : `${m.lift.toFixed(1)}×`;
  const precision =
    m.precision === null ? text.notAvailable : `${percent(m.precision)}%`;
  if (m.recall === null) return text.noStress;
  if (m.tp === 0 || m.medianLeadWeeks === null) {
    return fill(text.noHits, { stressed: String(m.fn), precision, lift });
  }
  return fill(text.headline, {
    recall: percent(m.recall),
    lead: weeks(m.medianLeadWeeks),
    precision: percent(m.precision!),
    lift,
  });
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

export type BacktestInput = {
  method: BacktestFlagMethod;
  /** Event season start (§12.2): chronic flag date; unflagged window start (§12.3). */
  seasonStart: string;
  /** Dated daily series of the event window (acute method). */
  series: DailySeries;
  acuteRule: AcuteRule;
  /** District hazard scores; only baseline climatology is read (chronic method). */
  hazard: readonly DistrictHazard[];
  dpd: readonly DpdObservation[];
  stress?: StressSettings;
  /** Composite weights (β, damage ratios) for the chronic score; defaults when omitted. */
  weights?: HazardWeightInputs;
};

/**
 * Runs a backtest (§12): flags by the chosen method, stress, confusion matrix, metrics, a
 * district-level backtest per segment, and the headline. Same input, same output.
 */
export function runBacktest(input: BacktestInput): BacktestResult {
  const stress = input.stress ?? DEFAULT_STRESS_SETTINGS;
  checkStress(stress);
  dayNumber(input.seasonStart);
  const panel = buildPanel(input.dpd);
  const acute =
    input.method === "acute" ? acuteFlags(input.series, input.acuteRule) : null;
  const known = new Set(
    input.method === "acute"
      ? input.series.codes
      : input.hazard.map((d) => d.district_code),
  );

  const evaluate = (rows: Panel): BacktestEvaluation => {
    const { segments, totals } = eligible(rows, stress.exposureShare);
    const flags =
      acute ??
      chronicFlags(input.hazard, segments, input.seasonStart, input.weights);
    return evaluateEligible(
      rows,
      segments,
      totals,
      flags,
      input.seasonStart,
      stress,
    );
  };

  const all = evaluate(panel);
  const bySegment: BacktestResult["bySegment"] = {};
  const present = new Set(input.dpd.map((r) => r.segment));
  for (const segment of [...present].sort()) {
    bySegment[segment] = evaluate(
      buildPanel(input.dpd.filter((r) => r.segment === segment)),
    ).metrics;
  }

  const flagDates = Object.values(all.flags).sort();
  const cutoff: PointInTimeCutoff =
    input.method === "chronic"
      ? { method: "chronic", asOf: input.seasonStart, climatology: "1991–2020" }
      : {
          method: "acute",
          firstFlag: flagDates[0] ?? null,
          lastFlag: flagDates.at(-1) ?? null,
        };
  return {
    method: input.method,
    cutoff,
    ...all,
    bySegment,
    noHazard: all.outcomes
      .map((o) => o.district_code)
      .filter((code) => !known.has(code)),
    headline: backtestHeadline(all.metrics),
  };
}
