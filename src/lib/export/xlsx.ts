/**
 * Writes the export workbook to an .xlsx Blob in the browser (write-excel-file, ADR-060).
 * Single-thread build: no worker, no network; the file is handed to the user as a download.
 */
import writeXlsxFile, {
  type Cell,
  type Row,
} from "write-excel-file/universal-single-thread";
import { EXPORTS } from "@/config";
import type { ColumnKind, SheetTable, SheetValue } from "@/lib/export/workbook";

const FORMAT: Partial<Record<ColumnKind, string>> = {
  crore: EXPORTS.formats.crore,
  percent: EXPORTS.formats.percent,
  score: EXPORTS.formats.score,
};

function cell(value: SheetValue, kind: ColumnKind): Cell {
  if (value === null) return null;
  if (typeof value === "number") {
    const format = FORMAT[kind];
    return format ? { value, type: Number, format } : { value, type: Number };
  }
  return { value, type: String };
}

/** Header row in bold, data rows, a blank row, then the footer lines in the first column. */
export function sheetRows(t: SheetTable): Row[] {
  return [
    t.columns.map((c) => ({ value: c.header, fontWeight: "bold" as const })),
    ...t.rows.map((r) =>
      r.map((v, i) => cell(v, t.columns[i]?.kind ?? "text")),
    ),
    [],
    ...t.footer.map((line) => [{ value: line, type: String }] as Row),
  ];
}

export async function workbookBlob(
  sheets: readonly SheetTable[],
): Promise<Blob> {
  return writeXlsxFile(
    sheets.map((t) => ({
      sheet: t.name,
      data: sheetRows(t),
      columns: t.columns.map((c) => ({ width: c.width })),
      stickyRowsCount: 1,
    })),
  ).toBlob();
}
