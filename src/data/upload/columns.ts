/**
 * Upload columns (PRD M2, DATA.md §3, ROADMAP 3.6, ADR-054): which template a file looks
 * like, the automatic column mapping, and the checks that block an upload. Pure functions.
 *
 * Privacy rule (DATA.md §3, product owner 2026-12-17): a column whose name contains a
 * blocked word stops the upload; so does any column that is not mapped to a template column
 * ("any column the mapper cannot classify as allowed"). The user removes it from the file.
 */
import { isForbiddenColumn } from "@/data/privacy";
import {
  TEMPLATES,
  type TemplateColumn,
  type TemplateSpec,
} from "@/data/templates";

/** Templates the Data page scores. The DPD history template is for the Backtest Lab. */
export const UPLOAD_KINDS = ["loans", "policies", "aggregated"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];
/** Every uploadable template: the portfolio kinds plus the Lab's DPD history (4.5.5b). */
export type TemplateKind = UploadKind | "dpd_history";

export const isUploadKind = (kind: string | null): kind is UploadKind =>
  kind !== null && (UPLOAD_KINDS as readonly string[]).includes(kind);

/** Header text → comparable key: lower case, words joined by "_" ("EAD (INR)" → "ead_inr"). */
export function normaliseHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Other common names for template columns, matched after `normaliseHeader`. */
const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  loan_id: ["loan_ref", "loan_reference", "loan_no", "loan_number", "id"],
  policy_id: [
    "policy_ref",
    "policy_reference",
    "policy_no",
    "policy_number",
    "id",
  ],
  district_code: [
    "lgd_code",
    "lgd_district_code",
    "district_lgd_code",
    "district_id",
  ],
  district_name: ["district"],
  state_name: ["state"],
  ead_inr: ["ead", "exposure_at_default", "outstanding", "outstanding_inr"],
  sum_insured_inr: ["sum_insured", "si", "si_inr"],
  exposure_inr: ["exposure"],
  pd_base: ["pd", "pd_12m", "probability_of_default"],
  lgd_base: ["lgd", "loss_given_default"],
  collateral_insured: ["insured_collateral", "collateral_insurance"],
  count: ["n", "number", "loan_count", "policy_count"],
  month: ["period", "yyyy_mm", "month_end"],
  dpd30_rate: ["dpd30", "dpd_30", "dpd30_plus", "dpd_30_rate", "dpd30_share"],
};

/** Every column a template accepts, district name columns included. */
export function templateColumns(kind: TemplateKind): readonly TemplateColumn[] {
  const spec: TemplateSpec = TEMPLATES[kind];
  return [...spec.columns, ...(spec.alternativeColumns ?? [])];
}

/** Template column → uploaded header (null: not mapped). */
export type ColumnMapping = Record<string, string | null>;

/** Maps each template column to the header with the same name, or a known synonym. */
export function autoMap(
  headers: readonly string[],
  kind: TemplateKind,
): ColumnMapping {
  const byKey = new Map<string, string>();
  for (const h of headers) {
    const key = normaliseHeader(h);
    if (!byKey.has(key)) byKey.set(key, h);
  }
  const used = new Set<string>();
  const mapping: ColumnMapping = {};
  for (const col of templateColumns(kind)) {
    const candidates = [col.name, ...(SYNONYMS[col.name] ?? [])];
    const hit = candidates
      .map((c) => byKey.get(c))
      .find((h): h is string => h !== undefined && !used.has(h));
    mapping[col.name] = hit ?? null;
    if (hit) used.add(hit);
  }
  return mapping;
}

/** The upload kind whose columns the headers match best; null when nothing matches. */
export function detectKind(headers: readonly string[]): UploadKind | null {
  let best: { kind: UploadKind; score: number } | null = null;
  for (const kind of UPLOAD_KINDS) {
    const mapping = autoMap(headers, kind);
    const cols = templateColumns(kind);
    const required = cols.filter((c) => c.required === "yes");
    const mappedRequired = required.filter((c) => mapping[c.name]).length;
    const mapped = cols.filter((c) => mapping[c.name]).length;
    // Required columns first; the share of the file's columns used breaks ties.
    const score =
      mappedRequired / required.length +
      mapped / (10 * Math.max(1, headers.length));
    if (mappedRequired > 0 && (!best || score > best.score)) {
      best = { kind, score };
    }
  }
  return best?.kind ?? null;
}

/** True when every mapped header already has its template column's name. */
export function isIdentityMapping(mapping: ColumnMapping): boolean {
  return Object.entries(mapping).every(([col, h]) => h === null || h === col);
}

export type ColumnCheck = {
  /** Blocked words (privacy): the upload stops. */
  forbidden: string[];
  /** Columns not mapped to any template column: the upload stops (DATA.md §3). */
  unmapped: string[];
  /** Required template columns without a header. */
  missing: string[];
  /** Headers mapped to more than one template column. */
  duplicates: string[];
  ok: boolean;
};

/** Everything that stops an upload before any row is read. */
export function checkColumns(
  headers: readonly string[],
  mapping: ColumnMapping,
  kind: TemplateKind,
): ColumnCheck {
  const forbidden = headers.filter(isForbiddenColumn);
  const values = Object.values(mapping).filter((v): v is string => v !== null);
  const mappedSet = new Set(values);
  const unmapped = headers.filter(
    (h) => !mappedSet.has(h) && !isForbiddenColumn(h),
  );
  const duplicates = [
    ...new Set(values.filter((v, i) => values.indexOf(v) !== i)),
  ];
  const has = (name: string) => Boolean(mapping[name]);
  const missing = TEMPLATES[kind].columns
    .filter((c) => {
      if (c.required === "yes") return !has(c.name);
      if (c.required === "conditional" && c.name === "district_code") {
        return !has(c.name) && !(has("district_name") && has("state_name"));
      }
      return false;
    })
    .map((c) => c.name);
  return {
    forbidden,
    unmapped,
    missing,
    duplicates,
    ok:
      forbidden.length === 0 &&
      unmapped.length === 0 &&
      missing.length === 0 &&
      duplicates.length === 0,
  };
}

export type Cell = string | number | boolean | null;

/** Uploaded records → records keyed by template column (unmapped columns are never read). */
export function applyMapping(
  records: readonly Record<string, Cell>[],
  mapping: ColumnMapping,
): Record<string, Cell>[] {
  const pairs = Object.entries(mapping).filter(
    (p): p is [string, string] => p[1] !== null,
  );
  return records.map((r) => {
    const out: Record<string, Cell> = {};
    for (const [col, header] of pairs) out[col] = r[header] ?? null;
    return out;
  });
}
