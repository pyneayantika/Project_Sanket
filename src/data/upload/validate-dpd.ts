/**
 * DPD history upload for the Backtest Lab (PRD M12, ROADMAP 4.5.5b, DATA.md §3.5, TESTING
 * V-11 to V-14; ADR-067). Mapped records → accepted rows, rejected rows with reasons,
 * warnings and the history-length verdict. Pure: no I/O, no network; runs in the upload worker.
 *
 * Rules, in order: percent rule on `dpd30_rate` (column level, ADR-033); row schema; one row
 * per entity × segment × district × month (later duplicates rejected); district codes not in
 * the climate data are left out with a warning; then the length rule on the accepted months
 * (`dpdCoverage`: < 13 months or no same-month-last-year → the file cannot be used).
 */
import { BACKTEST_LIMITS, BACKTEST_PRESETS, UPLOAD_RULES } from "@/config";
import { DpdRowSchema, type DpdRow } from "@/data/schemas";
import {
  dpdCoverage,
  readRateColumn,
  type DpdCoverage,
} from "@/data/upload-rules";
import type { Cell } from "@/data/upload/columns";
import type { DistrictRef } from "@/data/upload/district-match";
import type { RejectedRow } from "@/data/upload/validate";

export type DpdReport = {
  rowCount: number;
  acceptedCount: number;
  rejectedCount: number;
  /** First `UPLOAD_RULES.reportRowLimit` rejected rows, in file order. */
  rejected: RejectedRow[];
  /** Rows left out because the district code is not in the climate data. */
  unknownCodeRows: number;
  warnings: string[];
  /** Months in the accepted rows and how many can be evaluated (V-12 to V-14). */
  coverage: DpdCoverage;
  /** False when the length rule rejects the file or no row is usable. */
  usable: boolean;
};

export type DpdValidation = { report: DpdReport; rows: DpdRow[] };

const sheetRow = (index: number) => index + 2;

function toNumberOrNull(cell: Cell | undefined): number | null {
  if (cell === null || cell === undefined) return null;
  if (typeof cell === "number") return cell;
  if (typeof cell !== "string" || cell.trim() === "") return null;
  const n = Number(cell.trim());
  return Number.isNaN(n) ? null : n;
}

const monthIndex = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return (y as number) * 12 + (m as number) - 1;
};

/**
 * Presets whose watch window has no evaluated month in the file: from the month after the
 * season start to the longest window the Lab allows. Their backtest would find no stress.
 */
function uncoveredPresets(evaluated: readonly string[]): string[] {
  const have = new Set(evaluated.map(monthIndex));
  return BACKTEST_PRESETS.filter((p) => {
    const start = monthIndex(p.seasonStart.slice(0, 7));
    for (let n = 1; n <= BACKTEST_LIMITS.windowEndMonth.max; n++) {
      if (have.has(start + n)) return false;
    }
    return true;
  }).map((p) => p.label);
}

export function validateDpd(
  input: readonly Record<string, Cell>[],
  districts: readonly DistrictRef[],
): DpdValidation {
  const records = input.map((r) => ({ ...r }));
  const warnings: string[] = [];

  if (records.some((r) => "dpd30_rate" in r)) {
    const rate = readRateColumn(
      "dpd30_rate",
      records.map((r) => toNumberOrNull(r.dpd30_rate)),
    );
    if (rate.kind === "percent") {
      records.forEach((r, i) => {
        const v = rate.values[i];
        if (v !== null && v !== undefined) r.dpd30_rate = v;
      });
      warnings.push(rate.warning);
    }
  }

  const known = new Set(districts.map((d) => d.district_code));
  const seen = new Set<string>();
  const rejected: RejectedRow[] = [];
  const rows: DpdRow[] = [];
  let unknownCodeRows = 0;

  records.forEach((record, i) => {
    const parsed = DpdRowSchema.safeParse(record);
    if (!parsed.success) {
      rejected.push({
        row: sheetRow(i),
        reasons: parsed.error.issues.map((x) =>
          x.path.length
            ? `${x.path.map(String).join(".")}: ${x.message}`
            : x.message,
        ),
      });
      return;
    }
    const r = parsed.data;
    const key = `${r.entity}|${r.segment}|${r.district_code}|${r.month}`;
    if (seen.has(key)) {
      rejected.push({
        row: sheetRow(i),
        reasons: [
          `duplicate of an earlier row for ${r.segment} in district ${r.district_code}, ${r.month}`,
        ],
      });
      return;
    }
    seen.add(key);
    if (!known.has(r.district_code)) {
      unknownCodeRows++;
      return;
    }
    rows.push(r);
  });

  if (unknownCodeRows > 0) {
    warnings.push(
      `${unknownCodeRows} rows have a district_code that is not in the climate data; they are left out.`,
    );
  }
  if (records.length === 0) warnings.push("The file has a header but no rows.");

  const coverage = dpdCoverage(rows.map((r) => r.month));
  const usable = coverage.status !== "reject" && rows.length > 0;
  if (coverage.status === "warn") warnings.push(coverage.message);
  if (coverage.status !== "reject") {
    for (const label of uncoveredPresets(coverage.evaluated)) {
      warnings.push(
        `No evaluated month falls in the ${label} watch window, so that backtest will find no stress.`,
      );
    }
  }

  return {
    report: {
      rowCount: records.length,
      acceptedCount: rows.length,
      rejectedCount: rejected.length,
      rejected: rejected.slice(0, UPLOAD_RULES.reportRowLimit),
      unknownCodeRows,
      warnings,
      coverage,
      usable,
    },
    rows,
  };
}
