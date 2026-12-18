import { inflateRawSync } from "node:zlib";
import type { SheetTable, SheetValue } from "../src/lib/export/workbook";

/**
 * Reads a downloaded .xlsx back into sheets, formulas included (E-12, ADR-071). Common readers
 * give the cached values only, and Sanket's formula cells have none, so this reads the zip and
 * the sheet XML with Node's zlib: no dependency. Covers what write-excel-file writes: shared
 * strings, numbers and `<f>` formulas. Row 1 becomes the column headers.
 */
function unzip(buf: Buffer): Map<string, string> {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("bad zip entry");
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    const start =
      local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(raw) : method === 0 ? raw : null;
    if (!data) throw new Error(`zip method ${method} not supported`);
    files.set(name, data.toString("utf8"));
    at += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

const colIndex = (ref: string) =>
  [...ref.replace(/\d+$/, "")].reduce(
    (n, ch) => n * 26 + ch.charCodeAt(0) - 64,
    0,
  ) - 1;

export function readWorkbook(buf: Buffer): SheetTable[] {
  const files = unzip(buf);
  const shared = [
    ...(files.get("xl/sharedStrings.xml") ?? "").matchAll(
      /<si>([\s\S]*?)<\/si>/g,
    ),
  ].map((m) =>
    decode(
      [...m[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
        .map((t) => t[1])
        .join(""),
    ),
  );
  const rels = new Map(
    [
      ...(files.get("xl/_rels/workbook.xml.rels") ?? "").matchAll(
        /<Relationship\b[^>]*>/g,
      ),
    ].map((m) => [
      /Id="([^"]+)"/.exec(m[0])![1]!,
      /Target="([^"]+)"/.exec(m[0])![1]!.replace(/^\/?(xl\/)?/, "xl/"),
    ]),
  );
  return [...files.get("xl/workbook.xml")!.matchAll(/<sheet\b[^>]*>/g)].map(
    (m) => {
      const name = decode(/name="([^"]+)"/.exec(m[0])![1]!);
      const rid = /r:id="([^"]+)"/.exec(m[0])![1]!;
      const xml = files.get(rels.get(rid)!)!;
      const grid: SheetValue[][] = [];
      for (const row of xml.matchAll(
        /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g,
      )) {
        const cells: SheetValue[] = [];
        for (const c of row[2]!.matchAll(
          /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
        )) {
          const attrs = c[1]!;
          const body = c[2] ?? "";
          const ref = /r="([A-Z]+\d+)"/.exec(attrs)![1]!;
          const t = /t="([^"]+)"/.exec(attrs)?.[1];
          const f = /<f>([\s\S]*?)<\/f>/.exec(body)?.[1];
          const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
          cells[colIndex(ref)] =
            f !== undefined
              ? { formula: decode(f), kind: "number" }
              : v === undefined
                ? null
                : t === "s"
                  ? shared[Number(v)]!
                  : Number(v);
        }
        grid[Number(row[1]) - 1] = Array.from(cells, (x) => x ?? null);
      }
      const [header = [], ...rows] = Array.from(grid, (r) => r ?? []);
      return {
        name,
        columns: header.map((h) => ({
          header: String(h ?? ""),
          kind: "text" as const,
          width: 10,
        })),
        rows,
        footer: [],
      };
    },
  );
}
