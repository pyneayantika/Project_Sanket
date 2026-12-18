/**
 * One upload, step by step (PRD M2, ADR-054): read the file, validate with a column mapping,
 * then finish with the district confirmations. The rows stay inside this object (in the
 * upload worker) until `finish` returns the engine rows; only headers, counts and messages
 * cross to the page before that. Pure apart from holding state; no network.
 */
import {
  applyMapping,
  autoMap,
  checkColumns,
  detectKind,
  isIdentityMapping,
  type ColumnCheck,
  type ColumnMapping,
  type TemplateKind,
  type UploadKind,
} from "@/data/upload/columns";
import type { DistrictRef } from "@/data/upload/district-match";
import { readTable, UploadReadError, type Table } from "@/data/upload/read";
import {
  validateDpd,
  type DpdReport,
  type DpdValidation,
} from "@/data/upload/validate-dpd";
import type { DpdRow } from "@/data/schemas";
import {
  finishUpload,
  validateUpload,
  type UploadReport,
  type UploadResult,
  type Validation,
} from "@/data/upload/validate";

export type LoadResult =
  | {
      ok: true;
      fileName: string;
      headers: string[];
      rowCount: number;
      /** Best guess (or the expected template); the user can change it. Null when no template fits. */
      kind: TemplateKind | null;
      mapping: ColumnMapping | null;
      check: ColumnCheck | null;
      /** True when the mapping screen can be skipped (template headers, nothing blocked). */
      direct: boolean;
    }
  | { ok: false; message: string };

export type ValidateResult =
  { ok: true; report: UploadReport } | { ok: false; check: ColumnCheck };

export type ValidateDpdResult =
  { ok: true; report: DpdReport } | { ok: false; check: ColumnCheck };

export function createUploadSession(districts: readonly DistrictRef[]) {
  let table: Table | null = null;
  let validation: Validation | null = null;
  let dpd: DpdValidation | null = null;

  return {
    /** `expected`: the template the page asks for (the Lab: DPD history); else detected. */
    async load(
      fileName: string,
      data: ArrayBuffer,
      expected?: TemplateKind,
    ): Promise<LoadResult> {
      table = null;
      validation = null;
      dpd = null;
      try {
        table = await readTable(fileName, data);
      } catch (e) {
        if (e instanceof UploadReadError)
          return { ok: false, message: e.message };
        throw e;
      }
      const kind = expected ?? detectKind(table.headers);
      const mapping = kind ? autoMap(table.headers, kind) : null;
      const check =
        kind && mapping ? checkColumns(table.headers, mapping, kind) : null;
      return {
        ok: true,
        fileName,
        headers: table.headers,
        rowCount: table.records.length,
        kind,
        mapping,
        check,
        direct: Boolean(check?.ok && mapping && isIdentityMapping(mapping)),
      };
    },

    /** Mapping and checks for another template choice. */
    remap(kind: TemplateKind): { mapping: ColumnMapping; check: ColumnCheck } {
      if (!table) throw new Error("No file loaded");
      const mapping = autoMap(table.headers, kind);
      return { mapping, check: checkColumns(table.headers, mapping, kind) };
    },

    validate(kind: UploadKind, mapping: ColumnMapping): ValidateResult {
      if (!table) throw new Error("No file loaded");
      const check = checkColumns(table.headers, mapping, kind);
      if (!check.ok) return { ok: false, check };
      validation = validateUpload(
        kind,
        applyMapping(table.records, mapping),
        districts,
      );
      return { ok: true, report: validation.report };
    },

    /** DPD history (4.5.5b): no district-name step, the template has codes only. */
    validateDpd(mapping: ColumnMapping): ValidateDpdResult {
      if (!table) throw new Error("No file loaded");
      const check = checkColumns(table.headers, mapping, "dpd_history");
      if (!check.ok) return { ok: false, check };
      dpd = validateDpd(applyMapping(table.records, mapping), districts);
      return { ok: true, report: dpd.report };
    },

    /** The accepted DPD rows; refused when the length rule rejected the file. */
    finishDpd(): DpdRow[] {
      if (!dpd) throw new Error("Nothing validated");
      if (!dpd.report.usable)
        throw new Error("This DPD history cannot be used");
      const rows = dpd.rows;
      table = null;
      dpd = null;
      return rows;
    },

    finish(confirmations: Record<string, string | null>): UploadResult {
      if (!validation) throw new Error("Nothing validated");
      const result = finishUpload(validation, confirmations);
      table = null;
      validation = null;
      return result;
    },

    clear(): void {
      table = null;
      validation = null;
      dpd = null;
    },
  };
}

export type UploadSession = ReturnType<typeof createUploadSession>;
