/**
 * Upload validation (PRD M2, DATA.md §3, TESTING V-01 to V-07, V-10, V-15; ADR-054):
 * mapped records → accepted rows, rows waiting for a district confirmation, rejected rows
 * with reasons, and warnings. Then `finishUpload` applies the confirmations and returns the
 * engine's loans and policies. Pure: no I/O, no network; runs in the upload worker.
 */
import {
  LENDING_SEGMENTS,
  SEGMENTS,
  UPLOAD_RULES,
  type EntityCode,
  type SegmentCode,
} from "@/config";
import {
  AggregatedRowSchema,
  LoanRowSchema,
  PolicyRowSchema,
  type AggregatedRow,
  type Loan,
  type LoanRow,
  type Policy,
  type PolicyRow,
} from "@/data/schemas";
import { collateralHaircut, readRateColumn } from "@/data/upload-rules";
import type { Cell, UploadKind } from "@/data/upload/columns";
import {
  buildDistrictIndex,
  matchDistrict,
  type DistrictRef,
} from "@/data/upload/district-match";

/** Row number as the user sees it in a spreadsheet: the header is row 1. */
const sheetRow = (index: number) => index + 2;

export type RejectedRow = { row: number; reasons: string[] };

/** A district name pair that needs the user's confirmation (V-04). */
export type NameMatch = {
  key: string;
  district_name: string;
  state_name: string;
  rows: number;
  suggestion: DistrictRef | null;
};

type Parsed =
  | { kind: "loan"; row: LoanRow }
  | { kind: "policy"; row: PolicyRow }
  | { kind: "aggregated"; row: AggregatedRow };

type Held = { index: number; parsed: Parsed; key: string };
type Accepted = { index: number; parsed: Parsed; code: string };

export type UploadReport = {
  kind: UploadKind;
  rowCount: number;
  acceptedCount: number;
  heldCount: number;
  rejectedCount: number;
  /** First `UPLOAD_RULES.reportRowLimit` rejected rows, in file order. */
  rejected: RejectedRow[];
  warnings: string[];
  /** Name pairs whose rows wait for a confirmation; exact name matches are not listed. */
  nameMatches: NameMatch[];
  /** Rows whose district was found by an exact name match (no confirmation needed). */
  exactNameRows: number;
  /** Codes not in the hazard file: the engine leaves these rows out and reports them. */
  unknownCodeRows: number;
};

/** Report plus the rows, kept in the worker until the user finishes. */
export type Validation = {
  report: UploadReport;
  accepted: Accepted[];
  held: Held[];
};

const SCHEMA = {
  loans: LoanRowSchema,
  policies: PolicyRowSchema,
  aggregated: AggregatedRowSchema,
} as const;

const ID_COLUMN = { loans: "loan_id", policies: "policy_id" } as const;

const RATE_COLUMNS = {
  loans: ["pd_base", "lgd_base"],
  policies: [],
  aggregated: ["pd_base", "lgd_base"],
} as const satisfies Record<UploadKind, readonly string[]>;

function toNumberOrNull(cell: Cell | undefined): number | null {
  if (cell === null || cell === undefined) return null;
  if (typeof cell === "number") return cell;
  if (typeof cell !== "string" || cell.trim() === "") return null;
  const n = Number(cell.trim());
  return Number.isNaN(n) ? null : n;
}

/** Percent rule per rate column (DATA.md §3.4, ADR-033): converts in place, returns warnings. */
function applyPercentRule(
  records: Record<string, Cell>[],
  kind: UploadKind,
): string[] {
  const warnings: string[] = [];
  for (const column of RATE_COLUMNS[kind]) {
    if (!records.some((r) => column in r)) continue;
    const values = records.map((r) => toNumberOrNull(r[column]));
    const result = readRateColumn(column, values);
    if (result.kind === "percent") {
      records.forEach((r, i) => {
        const v = result.values[i];
        if (v !== null && v !== undefined) r[column] = v;
      });
      warnings.push(result.warning);
    }
  }
  return warnings;
}

function reasonsOf(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): string[] {
  return error.issues.map((i) =>
    i.path.length ? `${i.path.map(String).join(".")}: ${i.message}` : i.message,
  );
}

const nameKey = (district: string, state: string) =>
  `${district.trim().toLowerCase()}|${state.trim().toLowerCase()}`;

/** Validates mapped records against the template and the district list. */
export function validateUpload(
  kind: UploadKind,
  input: readonly Record<string, Cell>[],
  districts: readonly DistrictRef[],
): Validation {
  const records = input.map((r) => ({ ...r }));
  const warnings = applyPercentRule(records, kind);
  const index = buildDistrictIndex(districts);
  const known = new Set(districts.map((d) => d.district_code));
  const rejected: RejectedRow[] = [];
  const accepted: Accepted[] = [];
  const held: Held[] = [];
  const names = new Map<string, NameMatch>();
  const seenIds = new Set<string>();
  const seenCells = new Set<string>();
  let exactNameRows = 0;
  let unknownCodeRows = 0;
  let securedNoGamma = 0;

  records.forEach((record, i) => {
    const result = SCHEMA[kind].safeParse(record);
    if (!result.success) {
      rejected.push({ row: sheetRow(i), reasons: reasonsOf(result.error) });
      return;
    }
    const parsed = {
      kind:
        kind === "loans"
          ? "loan"
          : kind === "policies"
            ? "policy"
            : "aggregated",
      row: result.data,
    } as Parsed;

    if (kind !== "aggregated") {
      const id = String(
        (result.data as Record<string, unknown>)[ID_COLUMN[kind]],
      );
      if (seenIds.has(id)) {
        rejected.push({
          row: sheetRow(i),
          reasons: [`${ID_COLUMN[kind]}: duplicate of an earlier row (${id})`],
        });
        return;
      }
      seenIds.add(id);
    } else {
      const r = result.data as AggregatedRow;
      const cell = `${r.entity}|${r.segment}|${r.district_code}`;
      if (seenCells.has(cell)) {
        rejected.push({
          row: sheetRow(i),
          reasons: [
            `duplicate of an earlier row for ${r.segment} in district ${r.district_code}`,
          ],
        });
        return;
      }
      seenCells.add(cell);
    }

    if (parsed.kind === "loan") {
      const { warning } = collateralHaircut(
        parsed.row.segment,
        parsed.row.secured,
      );
      if (warning) securedNoGamma++;
    }

    const row = parsed.row as {
      district_code?: string;
      district_name?: string;
      state_name?: string;
    };
    if (row.district_code !== undefined) {
      if (!known.has(row.district_code)) unknownCodeRows++;
      accepted.push({ index: i, parsed, code: row.district_code });
      return;
    }
    const district = row.district_name!;
    const state = row.state_name!;
    const match = matchDistrict(index, district, state);
    if (match.status === "exact") {
      exactNameRows++;
      accepted.push({ index: i, parsed, code: match.ref.district_code });
      return;
    }
    if (match.status === "none") {
      rejected.push({
        row: sheetRow(i),
        reasons: [
          `district not found: "${district}", "${state}" (use district_code from district_codes.csv)`,
        ],
      });
      return;
    }
    const key = nameKey(district, state);
    const entry = names.get(key) ?? {
      key,
      district_name: district,
      state_name: state,
      rows: 0,
      suggestion: match.ref,
    };
    entry.rows++;
    names.set(key, entry);
    held.push({ index: i, parsed, key });
  });

  if (securedNoGamma > 0) {
    warnings.push(
      `${securedNoGamma} secured loans are in a segment without an LGD haircut: no collateral haircut defined for this segment.`,
    );
  }
  if (unknownCodeRows > 0) {
    warnings.push(
      `${unknownCodeRows} rows have a district_code that is not in the hazard data; they are left out of the results.`,
    );
  }
  if (records.length === 0) warnings.push("The file has a header but no rows.");

  return {
    report: {
      kind,
      rowCount: records.length,
      acceptedCount: accepted.length,
      heldCount: held.length,
      rejectedCount: rejected.length,
      rejected: rejected.slice(0, UPLOAD_RULES.reportRowLimit),
      warnings,
      nameMatches: [...names.values()].sort(
        (a, b) => b.rows - a.rows || a.key.localeCompare(b.key),
      ),
      exactNameRows,
      unknownCodeRows,
    },
    accepted,
    held,
  };
}

const LENDING = new Set<SegmentCode>(LENDING_SEGMENTS);

/** Accepted row with its LGD code → engine row (aggregated rows become one loan or policy). */
function toEngineRow(a: Accepted): { loan?: Loan; policy?: Policy } {
  const p = a.parsed;
  if (p.kind === "loan") {
    const { district_name, state_name, ...rest } = p.row;
    void district_name;
    void state_name;
    return { loan: { ...rest, district_code: a.code } };
  }
  if (p.kind === "policy") {
    const { district_name, state_name, ...rest } = p.row;
    void district_name;
    void state_name;
    return { policy: { ...rest, district_code: a.code } };
  }
  const r = p.row;
  const id = `AGG-${r.entity}-${r.segment}-${a.code}`;
  if (LENDING.has(r.segment)) {
    const segment = r.segment as Loan["segment"];
    return {
      loan: {
        loan_id: id,
        entity: r.entity as EntityCode,
        segment,
        district_code: a.code,
        ead_inr: r.exposure_inr,
        pd_base: r.pd_base!,
        lgd_base: r.lgd_base!,
        secured: SEGMENTS[segment].securedByDefault,
        collateral_insured: false,
      },
    };
  }
  return {
    policy: {
      policy_id: id,
      entity: r.entity as EntityCode,
      segment: r.segment as Policy["segment"],
      district_code: a.code,
      sum_insured_inr: r.exposure_inr,
    },
  };
}

export type UploadResult = {
  loans: Loan[];
  policies: Policy[];
  /** Rows dropped because the user declined the suggested district. */
  declinedRows: number;
};

/**
 * Applies the user's answers (name key → confirmed LGD code, or null to drop those rows)
 * and returns the engine rows in file order. Rows still unanswered are dropped as declined.
 */
export function finishUpload(
  v: Validation,
  confirmations: Readonly<Record<string, string | null>>,
): UploadResult {
  const rows: Accepted[] = [...v.accepted];
  let declinedRows = 0;
  for (const h of v.held) {
    const code = confirmations[h.key];
    if (code) rows.push({ index: h.index, parsed: h.parsed, code });
    else declinedRows++;
  }
  rows.sort((a, b) => a.index - b.index);
  const loans: Loan[] = [];
  const policies: Policy[] = [];
  for (const r of rows) {
    const { loan, policy } = toEngineRow(r);
    if (loan) loans.push(loan);
    if (policy) policies.push(policy);
  }
  return { loans, policies, declinedRows };
}
