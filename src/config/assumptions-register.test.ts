import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSUMPTIONS_REGISTER } from "./assumptions-register";

/** Rows of the METHODOLOGY.md §9 table, cell by cell. */
function registerTable(): string[][] {
  const doc = readFileSync(join(process.cwd(), "docs/METHODOLOGY.md"), "utf8");
  const start = doc.indexOf("## 9. Assumptions register");
  const section = doc.slice(start, doc.indexOf("\n---", start));
  return section
    .split("\n")
    .filter((l) => l.startsWith("| A-"))
    .map((l) =>
      l
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim()),
    );
}

describe("ASSUMPTIONS_REGISTER", () => {
  it("mirrors METHODOLOGY.md §9 row by row", () => {
    expect(
      ASSUMPTIONS_REGISTER.map((r) => [
        r.id,
        r.assumption,
        r.value,
        r.owner,
        r.status,
      ]),
    ).toEqual(registerTable());
  });

  it("has unique IDs", () => {
    const ids = ASSUMPTIONS_REGISTER.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
