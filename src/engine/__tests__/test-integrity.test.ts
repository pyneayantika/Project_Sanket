// @vitest-environment node
/**
 * Test-suite integrity (ROADMAP 2.8, RULES: golden tests always pass and are never skipped).
 * Every golden (G-xx, I-xx, backtest B-xx, business case R-xx), leakage (L-xx) and property (P-xx) ID in TESTING.md §2 and §3 must be named by an
 * engine test, and no test file may skip, focus or park a test.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const testing = readFileSync(path.join(root, "docs/TESTING.md"), "utf-8");
const engineTests = path.join(root, "src/engine/__tests__");

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return testFiles(full);
    return /\.test\.tsx?$/.test(e.name) ? [full] : [];
  });
}

const tableIds = (prefix: "G" | "P" | "I" | "B" | "L" | "R") =>
  [...testing.matchAll(new RegExp(`^\\| (${prefix}-\\d{2}) \\|`, "gm"))].map(
    (m) => m[1]!,
  );

describe("test-suite integrity", () => {
  const engineText = testFiles(engineTests)
    .filter((f) => !f.endsWith("test-integrity.test.ts"))
    .map((f) => readFileSync(f, "utf-8"))
    .join("\n");

  it("TESTING.md lists G-01 to G-11 and P-01 to P-10", () => {
    expect(tableIds("G")).toEqual(
      Array.from(
        { length: 11 },
        (_, i) => `G-${String(i + 1).padStart(2, "0")}`,
      ),
    );
    expect(tableIds("P")).toEqual(
      Array.from(
        { length: 10 },
        (_, i) => `P-${String(i + 1).padStart(2, "0")}`,
      ),
    );
  });

  it("TESTING.md lists I-01 to I-04", () => {
    expect(tableIds("I")).toEqual(["I-01", "I-02", "I-03", "I-04"]);
  });

  it("TESTING.md lists B-01 to B-06 and L-01 to L-03", () => {
    expect(tableIds("B")).toEqual(
      Array.from(
        { length: 6 },
        (_, i) => `B-${String(i + 1).padStart(2, "0")}`,
      ),
    );
    expect(tableIds("L")).toEqual(["L-01", "L-02", "L-03"]);
  });

  it("TESTING.md lists R-01 to R-07", () => {
    expect(tableIds("R")).toEqual(
      Array.from(
        { length: 7 },
        (_, i) => `R-${String(i + 1).padStart(2, "0")}`,
      ),
    );
  });

  it.each([
    ...tableIds("G"),
    ...tableIds("P"),
    ...tableIds("I"),
    ...tableIds("B"),
    ...tableIds("L"),
    ...tableIds("R"),
  ])("%s is named by an engine test", (id) => {
    expect(engineText).toMatch(new RegExp(`\\b${id}\\b`));
  });

  it("no test is skipped, focused or left as todo", () => {
    const banned =
      /\b(?:it|test|describe)\.(?:skip|only|todo|skipIf|runIf|fails)\b|\bx(?:it|test|describe)\(|\bf(?:it|describe)\(/;
    const offenders = testFiles(path.join(root, "src"))
      .filter((f) => !f.endsWith("test-integrity.test.ts"))
      .filter((f) => banned.test(readFileSync(f, "utf-8")))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
  });
});
