/**
 * Backtest Lab view model (PRD M12, ROADMAP 4.5.5, METHODOLOGY §12). Pure: builds the engine
 * inputs for both methods from the store's data and settings, and turns results into rows,
 * map categories and texts. Formatting only; every number comes from `runBacktest`.
 */
import {
  BACKTEST,
  BACKTEST_ACUTE_THRESHOLDS,
  BACKTEST_FLAG_METHODS,
  BACKTEST_OUTCOME_DARK,
  BACKTEST_OUTCOME_STYLE,
  BACKTEST_PRESETS,
  BACKTEST_TEXT,
} from "@/config";
import type {
  BacktestFlagMethod,
  BacktestOutcomeCode,
  BacktestPeril,
  BacktestPreset,
  SegmentCode,
} from "@/config";
import type { DistrictHazard, DpdRow } from "@/data/schemas";
import { eventSeries } from "@/engine/backtest";
import type {
  AcuteRule,
  BacktestInput,
  BacktestMetrics,
  BacktestResult,
  PointInTimeCutoff,
} from "@/engine/backtest";
import { hazardWeightInputs } from "@/engine/index";
import type { EngineAssumptions } from "@/engine/index";
import { formatPercent } from "@/lib/format";
import type { BacktestData, BacktestSettings } from "@/store/app-store";

export type MethodResults = Record<BacktestFlagMethod, BacktestResult>;

export function presetById(id: BacktestPreset["id"]): BacktestPreset {
  const preset = BACKTEST_PRESETS.find((p) => p.id === id);
  if (!preset) throw new RangeError(`no backtest preset "${id}"`);
  return preset;
}

/** §12.2 acute rule for a peril: §7 Amber threshold, n_days, 14-day window. */
export function acuteRule(peril: BacktestPeril): AcuteRule {
  return {
    threshold: BACKTEST_ACUTE_THRESHOLDS[peril],
    minDays: BACKTEST.acuteMinDays[peril],
    spanDays: BACKTEST.acuteRollingWindowDays,
  };
}

/**
 * One engine input per method, for the preset and stress settings in the store. `dpd`: the
 * user's DPD history when uploaded (4.5.5b), else the demo one.
 */
export function backtestInputs(
  data: BacktestData,
  hazard: readonly DistrictHazard[],
  assumptions: EngineAssumptions,
  settings: BacktestSettings,
  dpd: readonly DpdRow[] = data.dpd,
): Record<BacktestFlagMethod, BacktestInput> {
  const preset = presetById(settings.presetId);
  const series = eventSeries(data.events, preset.id);
  const common = {
    seasonStart: preset.seasonStart,
    series: { codes: series.codes, days: series.days },
    acuteRule: acuteRule(preset.peril),
    hazard,
    dpd,
    stress: settings.stress,
    weights: hazardWeightInputs(assumptions),
  };
  return {
    chronic: { ...common, method: "chronic" },
    acute: { ...common, method: "acute" },
  };
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** `2024-04-01` → `1 Apr 2024` (no locale or time zone involved). */
export function formatIsoDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}

/** `2024-07` → `Jul 2024`. */
export function formatIsoMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m! - 1]} ${y}`;
}

const thresholdText = (peril: BacktestPeril, value: number) =>
  peril === "heat" ? `${value} °C` : `${value} mm of rain`;

/** The flagging rule behind recall for a method (§12.2, v0.12 definitions). */
export function ruleText(
  method: BacktestFlagMethod,
  peril: BacktestPeril,
): string {
  if (method === "chronic") return BACKTEST_TEXT.definitions.rule.chronic;
  const rule = acuteRule(peril);
  return BACKTEST_TEXT.definitions.rule.acute
    .replace("{minDays}", String(rule.minDays))
    .replace("{threshold}", thresholdText(peril, rule.threshold))
    .replace("{span}", String(rule.spanDays));
}

/** What the flags could see (§12.1; PRD M12 "UI shows the cut-off date"). */
export function cutoffText(cutoff: PointInTimeCutoff): string {
  if (cutoff.method === "chronic") {
    return `Flags dated ${formatIsoDate(cutoff.asOf)}, from ${cutoff.climatology} climatology only. No observation from the event is used.`;
  }
  if (cutoff.firstFlag === null) {
    return "No district met the rule. Each day was judged only on data up to that day.";
  }
  return `Each flag uses only data dated up to its own flag date (first ${formatIsoDate(cutoff.firstFlag)}, last ${formatIsoDate(cutoff.lastFlag!)}).`;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

const NA = BACKTEST_TEXT.notAvailable;
const pct = (v: number | null) => (v === null ? NA : formatPercent(v));
const lift = (v: number | null) => (v === null ? NA : `${v.toFixed(1)}×`);
const weeks = (v: number | null) =>
  v === null
    ? NA
    : `${v.toFixed(1)} ${v.toFixed(1) === "1.0" ? "week" : "weeks"}`;

export type MetricRow = {
  label: string;
  chronic: string;
  acute: string;
  definition: string;
};

/** Metrics for both methods, side by side, with their definitions (§12.4, v0.12). */
export function metricRows(r: MethodResults): MetricRow[] {
  const row = (
    label: string,
    value: (m: BacktestMetrics) => string,
    definition: string,
  ): MetricRow => ({
    label,
    chronic: value(r.chronic.metrics),
    acute: value(r.acute.metrics),
    definition,
  });
  return [
    row(
      "Hit rate (recall)",
      (m) => pct(m.recall),
      BACKTEST_TEXT.definitions.recall,
    ),
    row(
      "Precision",
      (m) => pct(m.precision),
      BACKTEST_TEXT.definitions.precision,
    ),
    row("Lift", (m) => lift(m.lift), BACKTEST_TEXT.definitions.lift),
    row(
      "Median lead time",
      (m) => weeks(m.medianLeadWeeks),
      "From the flag date to the start of the first stressed month, over hits; floored at 0.",
    ),
    row(
      "Exposure-weighted hit rate",
      (m) => pct(m.exposureWeightedRecall),
      "Lending exposure of hits ÷ lending exposure of all stressed districts.",
    ),
    row(
      "Flagged districts",
      (m) => String(m.tp + m.fp),
      "Districts the method flagged, among those counted.",
    ),
    row(
      "Districts counted",
      (m) => String(m.districts),
      BACKTEST_TEXT.definitions.universe,
    ),
  ];
}

export type ConfusionCell = {
  code: BacktestOutcomeCode;
  label: string;
  count: number;
};

/** The confusion matrix as four labelled cells, in TP, FP, FN, TN order. */
export function confusionCells(m: BacktestMetrics): ConfusionCell[] {
  const counts: Record<BacktestOutcomeCode, number> = {
    TP: m.tp,
    FP: m.fp,
    FN: m.fn,
    TN: m.tn,
  };
  return (["TP", "FP", "FN", "TN"] as const).map((code) => ({
    code,
    label: BACKTEST_OUTCOME_STYLE[code].label,
    count: counts[code],
  }));
}

export type SegmentRow = {
  segment: SegmentCode;
  values: Record<
    BacktestFlagMethod,
    { recall: string; precision: string; lift: string }
  >;
};

/** Per-segment breakdown (segment's rows alone), both methods. */
export function segmentRows(r: MethodResults): SegmentRow[] {
  const segments = [
    ...new Set([
      ...Object.keys(r.chronic.bySegment),
      ...Object.keys(r.acute.bySegment),
    ]),
  ].sort() as SegmentCode[];
  return segments.map((segment) => {
    const values = {} as SegmentRow["values"];
    for (const method of BACKTEST_FLAG_METHODS) {
      const m = r[method].bySegment[segment];
      values[method] = {
        recall: pct(m?.recall ?? null),
        precision: pct(m?.precision ?? null),
        lift: lift(m?.lift ?? null),
      };
    }
    return { segment, values };
  });
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

/** District code → outcome for one method. Districts not counted are absent. */
export function outcomeByDistrict(
  result: BacktestResult,
): Map<string, BacktestOutcomeCode> {
  return new Map(result.outcomes.map((o) => [o.district_code, o.outcome]));
}

/** Outcome fill; on the dark map "all clear" and "not evaluated" are darker (ADR-089). */
export function outcomeFill(key: BacktestOutcomeCode | "none", dark = false) {
  return (
    (dark ? BACKTEST_OUTCOME_DARK.colour[key] : undefined) ??
    BACKTEST_OUTCOME_STYLE[key].colour
  );
}

export function outcomeColour(
  outcomes: ReadonlyMap<string, BacktestOutcomeCode>,
  code: string | null,
  dark = false,
): string {
  const o = code === null ? undefined : outcomes.get(code);
  return outcomeFill(o ?? "none", dark);
}

export type OutcomeTile = {
  key: BacktestOutcomeCode;
  /** "Hits", "Misses", "False alarms", "All clear". */
  label: string;
  count: number;
  /** Share of the districts evaluated, 0–1 (0 when none). */
  share: number;
};

const TILE_LABELS: Record<BacktestOutcomeCode, string> = {
  TP: "Hits",
  FN: "Misses",
  FP: "False alarms",
  TN: "All clear",
};

/** The four outcome tiles of the command view, hits and misses first (ADR-089). */
export function outcomeTiles(m: BacktestMetrics): OutcomeTile[] {
  const counts: Record<BacktestOutcomeCode, number> = {
    TP: m.tp,
    FN: m.fn,
    FP: m.fp,
    TN: m.tn,
  };
  return (["TP", "FN", "FP", "TN"] as const).map((key) => ({
    key,
    label: TILE_LABELS[key],
    count: counts[key],
    share: m.districts > 0 ? counts[key] / m.districts : 0,
  }));
}

/** One line for a district's tooltip / table cell: outcome, flag date and first stressed month. */
export function outcomeDetail(result: BacktestResult, code: string): string {
  const o = result.outcomes.find((x) => x.district_code === code);
  if (!o) return BACKTEST_OUTCOME_STYLE.none.label;
  const parts = [BACKTEST_OUTCOME_STYLE[o.outcome].label];
  if (o.flagDate) parts.push(`flagged ${formatIsoDate(o.flagDate)}`);
  if (o.firstStressedMonth)
    parts.push(`stress from ${formatIsoMonth(o.firstStressedMonth)}`);
  if (o.leadWeeks !== null) parts.push(`lead ${weeks(o.leadWeeks)}`);
  return parts.join(" · ");
}
