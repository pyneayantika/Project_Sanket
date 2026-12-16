// @vitest-environment node
/**
 * Data contract for public/data/templates/ (ROADMAP 1.11, DATA.md §3.2–3.5, PRD M2).
 * Templates match the spec in src/data/templates.ts, example rows obey their own rules,
 * the district list matches the hazard file, and the dictionary covers every column.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GAMMA,
  LENDING_SEGMENTS,
  METHODOLOGY_VERSION,
  SEGMENTS,
} from "@/config";
import { isForbiddenColumn } from "@/data/privacy";
import {
  FORBIDDEN_COLUMN_TERMS,
  TEMPLATES,
  type TemplateColumn,
} from "@/data/templates";

const dir = path.resolve(import.meta.dirname, "../../public/data/templates");
const text = (name: string) =>
  readFileSync(path.join(dir, name), "utf-8").replace(/\r\n/g, "\n");
const csv = (name: string) => {
  const [header, ...lines] = text(name).trimEnd().split("\n");
  const columns = header.split(",");
  return {
    columns,
    rows: lines.map((line) => {
      const cells = line.split(",");
      return Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? ""]));
    }),
  };
};
const districts = csv("district_codes.csv");
const codes = new Set(districts.rows.map((r) => r.district_code));

function check(column: TemplateColumn, value: string): string | null {
  if (value === "")
    return column.required === "yes" ? "required value missing" : null;
  if (column.allowed && !column.allowed.includes(value)) return "not allowed";
  if (column.type === "number") {
    const n = Number(value);
    if (!Number.isFinite(n)) return "not a number";
    if (column.min !== undefined && n < column.min) return "below min";
    if (column.max !== undefined && n > column.max) return "above max";
  }
  if (column.type === "boolean" && !["true", "false"].includes(value))
    return "not a boolean";
  if (column.type === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(value))
    return "not YYYY-MM";
  if (column.name === "district_code" && !codes.has(value))
    return "unknown district";
  return null;
}

describe("BYOD templates", () => {
  it.each(Object.entries(TEMPLATES))(
    "%s: header matches the spec and example rows obey it",
    (_key, spec) => {
      const file = csv(spec.file);
      expect(file.columns).toEqual(spec.columns.map((c) => c.name));
      expect(file.rows.length).toBeGreaterThan(0);
      for (const row of file.rows)
        for (const column of spec.columns as readonly TemplateColumn[])
          expect(check(column, row[column.name]), column.name).toBeNull();
    },
  );

  it("labels example IDs and keeps them unique", () => {
    for (const [file, key] of [
      ["loans_template.csv", "loan_id"],
      ["policies_template.csv", "policy_id"],
    ] as const) {
      const ids = csv(file).rows.map((r) => r[key]);
      for (const id of ids) expect(id).toMatch(/^EXAMPLE-/);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("uses no column name that the privacy rule would block", () => {
    for (const spec of Object.values(TEMPLATES)) {
      const all = [
        ...spec.columns,
        ...("alternativeColumns" in spec ? spec.alternativeColumns : []),
      ];
      for (const column of all)
        expect(isForbiddenColumn(column.name), column.name).toBe(false);
    }
  });

  it("matches segment entities and lending-only rules to config", () => {
    const lending = LENDING_SEGMENTS as readonly string[];
    for (const row of csv("aggregated_template.csv").rows) {
      const segment = SEGMENTS[row.segment as keyof typeof SEGMENTS];
      expect(segment.entity).toBe(row.entity);
      const isLending = lending.includes(row.segment);
      expect(row.pd_base !== "").toBe(isLending);
      expect(row.lgd_base !== "").toBe(isLending);
    }
  });
});

describe("secured defaults", () => {
  it("are set for every lending segment and match the segments with an LGD haircut", () => {
    const secured = LENDING_SEGMENTS.filter(
      (s) => SEGMENTS[s].securedByDefault,
    ).sort();
    expect(secured).toEqual(Object.keys(GAMMA).sort());
  });
});

describe("district_codes.csv", () => {
  it("lists exactly the districts in hazard_scores, with the master flag", () => {
    const scores = JSON.parse(
      readFileSync(path.resolve(dir, "../hazard_scores.v0.1.json"), "utf-8"),
    ) as { districts: { district_code: string; on_lgd_master: boolean }[] };
    expect(districts.columns).toEqual([
      "district_code",
      "district_name",
      "state_code",
      "state_name",
      "on_lgd_master",
    ]);
    const flags = Object.fromEntries(
      districts.rows.map((r) => [r.district_code, r.on_lgd_master]),
    );
    expect(Object.keys(flags).sort()).toEqual(
      scores.districts.map((d) => d.district_code).sort(),
    );
    for (const d of scores.districts)
      expect(flags[d.district_code]).toBe(String(d.on_lgd_master));
    expect(
      districts.rows.filter((r) => r.on_lgd_master === "true"),
    ).toHaveLength(790);
  });
});

describe("data_dictionary.md", () => {
  const dictionary = text("data_dictionary.md");

  it("covers every file, column and blocked word, with the methodology version", () => {
    expect(dictionary).toContain(`Methodology ${METHODOLOGY_VERSION}`);
    for (const spec of Object.values(TEMPLATES)) {
      expect(dictionary).toContain(`\`${spec.file}\``);
      for (const column of spec.columns)
        expect(dictionary).toContain(`| \`${column.name}\` |`);
    }
    for (const term of FORBIDDEN_COLUMN_TERMS)
      expect(dictionary).toContain(`\`${term}\``);
  });

  it("states the privacy rule and avoids claims the rules forbid", () => {
    expect(dictionary).toMatch(/in your browser only/);
    expect(dictionary).not.toMatch(/\bvalidated\b|\bcompliant\b/i);
  });
});
