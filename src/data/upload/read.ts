/**
 * Reads an uploaded file into a header list and records (PRD M2, ADR-054). CSV with
 * PapaParse; .xlsx with read-excel-file (first sheet), both in the upload worker.
 * Errors are friendly messages, never a crash (TESTING V-07). No network.
 */
import Papa from "papaparse";
import { readSheet } from "read-excel-file/universal-single-thread";
import type { Cell } from "@/data/upload/columns";

export type Table = {
  headers: string[];
  records: Record<string, Cell>[];
};

export class UploadReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadReadError";
  }
}

const XLSX_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]; // ZIP local file header ("PK")

function fileType(name: string, bytes: Uint8Array): "csv" | "xlsx" | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) {
    return XLSX_SIGNATURE.every((b, i) => bytes[i] === b) ? "xlsx" : null;
  }
  return null;
}

function checkHeaders(headers: string[]): string[] {
  const trimmed = headers.map((h) => String(h ?? "").trim());
  if (trimmed.length === 0 || trimmed.every((h) => h === "")) {
    throw new UploadReadError(
      "The first row has no column names. Use the template's header row.",
    );
  }
  const blank = trimmed.findIndex((h) => h === "");
  if (blank >= 0) {
    throw new UploadReadError(
      `Column ${blank + 1} has no name in the header row. Name it or delete the column.`,
    );
  }
  const dupes = trimmed.filter((h, i) => trimmed.indexOf(h) !== i);
  if (dupes.length > 0) {
    throw new UploadReadError(
      `The header row repeats ${[...new Set(dupes)].map((d) => `"${d}"`).join(", ")}. Each column needs its own name.`,
    );
  }
  return trimmed;
}

function readCsv(bytes: Uint8Array): Table {
  const text = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  if (text.trim() === "") throw new UploadReadError("The file is empty.");
  const result = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  const bad = result.errors.find((e) => e.type !== "Delimiter");
  if (bad) {
    const row = bad.row === undefined ? "" : ` (row ${bad.row + 1})`;
    throw new UploadReadError(
      `The CSV could not be read: ${bad.message}${row}.`,
    );
  }
  const [head, ...rows] = result.data;
  const headers = checkHeaders(head ?? []);
  return {
    headers,
    records: rows.map((cells) =>
      Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? null])),
    ),
  };
}

function cellValue(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number" || typeof v === "boolean") return v;
  return String(v);
}

async function readXlsx(bytes: Uint8Array): Promise<Table> {
  let data: unknown[][];
  try {
    data = (await readSheet(bytes)) as unknown[][];
  } catch {
    throw new UploadReadError(
      "The Excel file could not be read. Save it again as .xlsx or as CSV.",
    );
  }
  const rows = data.filter((r) =>
    r.some((c) => c !== null && c !== undefined && String(c).trim() !== ""),
  );
  if (rows.length === 0) throw new UploadReadError("The first sheet is empty.");
  const [head, ...body] = rows;
  const headers = checkHeaders((head ?? []).map((c) => String(c ?? "")));
  return {
    headers,
    records: body.map((cells) =>
      Object.fromEntries(headers.map((h, i) => [h, cellValue(cells[i])])),
    ),
  };
}

/** File name and bytes → headers and records keyed by header. */
export async function readTable(
  name: string,
  data: ArrayBuffer | Uint8Array,
): Promise<Table> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.length === 0) throw new UploadReadError("The file is empty.");
  const type = fileType(name, bytes);
  if (type === null) {
    throw new UploadReadError(
      "Upload a .csv or .xlsx file (older .xls files: save as .xlsx or CSV first).",
    );
  }
  return type === "csv" ? readCsv(bytes) : readXlsx(bytes);
}
