/**
 * Upload rules decided by the product owner on 2026-12-16 (ADR-033, revised; DATA.md §3;
 * TESTING.md V-02, V-10 to V-14). Pure functions: no I/O, no network. The upload
 * screen (ROADMAP 3.6) and the credit engine (Phase 2) call these.
 */
import { GAMMA, UPLOAD_RULES, type SegmentCode } from "@/config";

export const NO_HAIRCUT_WARNING =
  "no collateral haircut defined for this segment";

/**
 * Whether the LGD collateral haircut γ (METHODOLOGY.md §6.2) applies to a loan.
 * A secured loan in a segment without γ (e.g. NBFC_MSME) gets no haircut and a warning.
 */
export function collateralHaircut(
  segment: SegmentCode,
  secured: boolean,
): { applies: boolean; warning: string | null } {
  const hasGamma = Object.hasOwn(GAMMA, segment);
  if (!secured) return { applies: false, warning: null };
  return hasGamma
    ? { applies: true, warning: null }
    : { applies: false, warning: NO_HAIRCUT_WARNING };
}

export type RateColumnResult =
  | { kind: "decimal"; values: (number | null)[]; rejectedRows: number[] }
  | {
      kind: "percent";
      values: (number | null)[];
      rejectedRows: [];
      warning: string;
    };

/**
 * Column-level percent detection for `pd_base`, `lgd_base` and `dpd30_rate`.
 * Percentages when every non-blank value is in [0, 100] and at least one is above 1:
 * all values are divided by 100 and a warning is returned. Otherwise the column is
 * decimals, and rows with a value outside [0, 1] (or not finite) are rejected.
 * Blanks (null) are ignored and kept as null.
 */
export function readRateColumn(
  column: string,
  values: (number | null)[],
): RateColumnResult {
  const present = values.filter((v): v is number => v !== null);
  const isPercent =
    present.length > 0 &&
    present.every(
      (v) => Number.isFinite(v) && v >= 0 && v <= UPLOAD_RULES.percentMax,
    ) &&
    present.some((v) => v > 1);
  if (isPercent) {
    // A loop, not Math.max(...present): spreading a long column overflows the call stack.
    const largest = present.reduce((m, v) => (v > m ? v : m), -Infinity);
    return {
      kind: "percent",
      values: values.map((v) => (v === null ? null : v / 100)),
      rejectedRows: [],
      warning: `${column} looks like percentages (values up to ${largest}); divided by 100.`,
    };
  }
  const rejectedRows = values.flatMap((v, i) =>
    v !== null && !(Number.isFinite(v) && v >= 0 && v <= 1) ? [i] : [],
  );
  return { kind: "decimal", values, rejectedRows };
}

function monthIndex(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return (year as number) * 12 + (m as number) - 1;
}

export type DpdCoverage =
  | { status: "reject"; months: number; evaluatedMonths: 0; message: string }
  | {
      status: "warn" | "ok";
      months: number;
      evaluatedMonths: number;
      evaluated: string[];
      message: string;
    };

/**
 * DPD history length check (Backtest Lab). Counts distinct months (`YYYY-MM`).
 * Fewer than 13, or no month with a same-month-last-year value: rejected.
 * 13–23: runs with a warning. Either way only months that have a same-month-last-year
 * value are evaluated, and their number is reported.
 */
export function dpdCoverage(monthsInFile: string[]): DpdCoverage {
  const months = [...new Set(monthsInFile)].sort();
  const present = new Set(months.map(monthIndex));
  const evaluated = months.filter((m) =>
    present.has(monthIndex(m) - UPLOAD_RULES.yearOnYearLagMonths),
  );
  if (months.length < UPLOAD_RULES.dpdMinMonths || evaluated.length === 0) {
    return {
      status: "reject",
      months: months.length,
      evaluatedMonths: 0,
      message: `DPD history has ${months.length} month(s) and no month with the same month a year earlier: at least ${UPLOAD_RULES.dpdMinMonths} consecutive months are needed for a year-on-year comparison.`,
    };
  }
  const short = months.length < UPLOAD_RULES.dpdFullMonths;
  return {
    status: short ? "warn" : "ok",
    months: months.length,
    evaluatedMonths: evaluated.length,
    evaluated,
    message: short
      ? `DPD history has ${months.length} months (fewer than ${UPLOAD_RULES.dpdFullMonths}): only the ${evaluated.length} month(s) with a same-month-last-year value are evaluated.`
      : `${evaluated.length} of ${months.length} months evaluated (those with a same-month-last-year value).`,
  };
}
