/**
 * Test helper (ADR-070): evaluates the Excel formulas the business-case workbook writes, so tests
 * can check them against the engine without a spreadsheet program. Covers what the export uses:
 * numbers, "text", references (Sheet!A1, A1, A1:B2 in SUM), + − × ÷, unary minus, comparisons,
 * IF, MIN, MAX, SUM and NA(). A blank cell reads as 0, as in Excel.
 */
import type { SheetTable, SheetValue } from "@/lib/export/workbook";

export class FormulaError {
  constructor(readonly code: string) {}
}
export type Value = number | string | FormulaError;

type Token =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "ref"; sheet: string | null; from: string; to: string | null }
  | { t: "name"; v: string }
  | { t: "op"; v: string };

const TOKEN =
  /\s*(?:(\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)|"([^"]*)"|(?:([A-Za-z_]\w*)!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w(])|([A-Za-z_]\w*)|(<>|>=|<=|[-+*/(),=<>]))/y;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(src);
    if (!m || m[0].length === 0) {
      if (/^\s*$/.test(src.slice(at))) break;
      throw new Error(`cannot read "${src.slice(at)}" in ${src}`);
    }
    if (m[1] !== undefined) out.push({ t: "num", v: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: "str", v: m[2] });
    else if (m[4] !== undefined)
      out.push({ t: "ref", sheet: m[3] ?? null, from: m[4], to: m[5] ?? null });
    else if (m[6] !== undefined) out.push({ t: "name", v: m[6].toUpperCase() });
    else out.push({ t: "op", v: m[7]! });
  }
  return out;
}

function parseAddress(a: string): { row: number; col: number } {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(a);
  if (!m) throw new Error(`bad address ${a}`);
  const col = [...m[1]!].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { row: Number(m[2]), col };
}

export class Workbook {
  private readonly sheets: Map<string, SheetTable>;
  private readonly memo = new Map<string, Value>();
  private readonly busy = new Set<string>();

  constructor(sheets: readonly SheetTable[]) {
    this.sheets = new Map(sheets.map((s) => [s.name, s]));
  }

  /** The raw cell: row 1 is the header, data rows follow (footer lines are not addressed). */
  raw(sheet: string, address: string): SheetValue {
    const s = this.sheets.get(sheet);
    if (!s) throw new Error(`no sheet ${sheet}`);
    const { row, col } = parseAddress(address);
    if (row === 1) return s.columns[col - 1]?.header ?? null;
    return s.rows[row - 2]?.[col - 1] ?? null;
  }

  value(sheet: string, address: string): Value {
    const id = `${sheet}!${address.replace(/\$/g, "")}`;
    const hit = this.memo.get(id);
    if (hit !== undefined) return hit;
    if (this.busy.has(id)) throw new Error(`circular reference at ${id}`);
    this.busy.add(id);
    const c = this.raw(sheet, address);
    let v: Value;
    if (c === null) v = 0;
    else if (typeof c === "number" || typeof c === "string") v = c;
    else if ("number" in c) v = c.number;
    else v = this.evaluate(c.formula, sheet);
    this.busy.delete(id);
    this.memo.set(id, v);
    return v;
  }

  evaluate(formula: string, sheet: string): Value {
    if (formula.startsWith("="))
      throw new Error(`formula with "=": ${formula}`);
    const tokens = tokenize(formula);
    let pos = 0;
    const peek = () => tokens[pos];
    const take = () => tokens[pos++]!;
    const expectOp = (v: string) => {
      const t = take();
      if (t?.t !== "op" || t.v !== v)
        throw new Error(`expected ${v} in ${formula}`);
    };

    const num = (v: Value): number | FormulaError => {
      if (v instanceof FormulaError) return v;
      if (typeof v === "number") return v;
      return new FormulaError("#VALUE!");
    };
    const arith = (a: Value, b: Value, fn: (x: number, y: number) => Value) => {
      const x = num(a);
      const y = num(b);
      if (x instanceof FormulaError) return x;
      if (y instanceof FormulaError) return y;
      return fn(x, y);
    };

    const args = (): (Value | Value[])[] => {
      expectOp("(");
      const list: (Value | Value[])[] = [];
      if (peek()?.t === "op" && (peek() as { v: string }).v === ")") {
        take();
        return list;
      }
      for (;;) {
        const t = peek();
        if (t?.t === "ref" && t.to !== null) {
          take();
          list.push(range(t.sheet ?? sheet, t.from, t.to));
        } else list.push(comparison());
        const sep = take();
        if (sep?.t !== "op") throw new Error(`bad arguments in ${formula}`);
        if (sep.v === ")") return list;
        if (sep.v !== ",") throw new Error(`bad arguments in ${formula}`);
      }
    };
    const range = (s: string, from: string, to: string): Value[] => {
      const a = parseAddress(from);
      const b = parseAddress(to);
      const out: Value[] = [];
      for (let r = a.row; r <= b.row; r++) {
        for (let c = a.col; c <= b.col; c++) {
          out.push(this.value(s, `${String.fromCharCode(64 + c)}${r}`));
        }
      }
      return out;
    };
    const flat = (xs: (Value | Value[])[]) => xs.flat();
    const numbers = (xs: Value[]): number[] | FormulaError => {
      const out: number[] = [];
      for (const x of xs) {
        if (x instanceof FormulaError) return x;
        if (typeof x === "number") out.push(x);
      }
      return out;
    };

    const call = (name: string): Value => {
      if (name === "IF") {
        const [c, a, b] = args() as Value[];
        if (c instanceof FormulaError) return c;
        const truthy = typeof c === "number" ? c !== 0 : c !== "";
        return truthy ? (a ?? 0) : (b ?? 0);
      }
      if (name === "NA") {
        args();
        return new FormulaError("#N/A");
      }
      const ns = numbers(flat(args()));
      if (ns instanceof FormulaError) return ns;
      if (name === "SUM") return ns.reduce((s, x) => s + x, 0);
      if (name === "MIN") return ns.length ? Math.min(...ns) : 0;
      if (name === "MAX") return ns.length ? Math.max(...ns) : 0;
      throw new Error(`unknown function ${name}`);
    };

    const primary = (): Value => {
      const t = take();
      if (!t) throw new Error(`unexpected end of ${formula}`);
      if (t.t === "num" || t.t === "str") return t.v;
      if (t.t === "ref") {
        if (t.to !== null)
          throw new Error(`range outside a function: ${formula}`);
        return this.value(t.sheet ?? sheet, t.from);
      }
      if (t.t === "name") return call(t.v);
      if (t.v === "(") {
        const v = comparison();
        expectOp(")");
        return v;
      }
      if (t.v === "-") return arith(0, primary(), (x, y) => x - y);
      throw new Error(`unexpected ${t.v} in ${formula}`);
    };
    const term = (): Value => {
      let v = primary();
      for (
        let t = peek();
        t?.t === "op" && (t.v === "*" || t.v === "/");
        t = peek()
      ) {
        take();
        const r = primary();
        v =
          t.v === "*"
            ? arith(v, r, (x, y) => x * y)
            : arith(v, r, (x, y) =>
                y === 0 ? new FormulaError("#DIV/0!") : x / y,
              );
      }
      return v;
    };
    const additive = (): Value => {
      let v = term();
      for (
        let t = peek();
        t?.t === "op" && (t.v === "+" || t.v === "-");
        t = peek()
      ) {
        take();
        const r = term();
        v = arith(v, r, t.v === "+" ? (x, y) => x + y : (x, y) => x - y);
      }
      return v;
    };
    const comparison = (): Value => {
      const left = additive();
      const t = peek();
      if (t?.t !== "op" || !["=", "<>", ">", "<", ">=", "<="].includes(t.v)) {
        return left;
      }
      take();
      const right = additive();
      if (left instanceof FormulaError) return left;
      if (right instanceof FormulaError) return right;
      const norm = (x: number | string) =>
        typeof x === "string" ? x.toLowerCase() : x;
      const a = norm(left);
      const b = norm(right);
      const r =
        t.v === "="
          ? a === b
          : t.v === "<>"
            ? a !== b
            : t.v === ">"
              ? a > b
              : t.v === "<"
                ? a < b
                : t.v === ">="
                  ? a >= b
                  : a <= b;
      return r ? 1 : 0;
    };

    const v = comparison();
    if (pos !== tokens.length) throw new Error(`trailing input in ${formula}`);
    return v;
  }
}
