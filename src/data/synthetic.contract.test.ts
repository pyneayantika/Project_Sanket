// @vitest-environment node
/**
 * Data contract for public/data/synthetic/ (ROADMAP 1.10, DATA.md §3.2–3.5 and §4).
 * Schemas match the BYOD templates, no personal-data columns, rows and ranges match
 * src/config/synthetic.ts, the aggregated file equals the row-level files, and the DPD
 * history is a full 24-month panel. Reads the committed files only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  SYNTHETIC_DPD,
  SYNTHETIC_LABEL,
  SYNTHETIC_PORTFOLIO,
} from "@/config";

const dir = path.resolve(import.meta.dirname, "../../public/data/synthetic");
const read = (name: string) => {
  const [header, ...lines] = readFileSync(path.join(dir, name), "utf-8")
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .split("\n");
  const columns = header.split(",");
  const rows = lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  });
  return { columns, rows };
};

const scores = JSON.parse(
  readFileSync(path.resolve(dir, "../hazard_scores.v0.1.json"), "utf-8"),
) as { districts: { district_code: string; on_lgd_master: boolean }[] };
const master = new Set(
  scores.districts.filter((d) => d.on_lgd_master).map((d) => d.district_code),
);
const loans = read("loans.v0.1.csv");
const policies = read("policies.v0.1.csv");
const aggregated = read("aggregated.v0.1.csv");
const dpd = read("dpd_history.v0.1.csv");
const FORBIDDEN =
  /name|phone|email|pan|aadhaar|address|account|birth|dob|mobile/i;

describe("synthetic portfolio files", { timeout: 30_000 }, () => {
  it("use the template columns and no personal-data fields", () => {
    expect(loans.columns).toEqual([
      "loan_id",
      "entity",
      "segment",
      "district_code",
      "ead_inr",
      "pd_base",
      "lgd_base",
      "secured",
      "collateral_insured",
    ]);
    expect(policies.columns).toEqual([
      "policy_id",
      "entity",
      "segment",
      "district_code",
      "sum_insured_inr",
    ]);
    expect(aggregated.columns).toEqual([
      "entity",
      "segment",
      "district_code",
      "exposure_inr",
      "count",
      "pd_base",
      "lgd_base",
    ]);
    expect(dpd.columns).toEqual([
      "entity",
      "segment",
      "district_code",
      "month",
      "exposure_inr",
      "dpd30_rate",
    ]);
    for (const file of [loans, policies, aggregated, dpd])
      for (const column of file.columns) expect(column).not.toMatch(FORBIDDEN);
  });

  it("have the configured rows per segment, on LGD master districts", () => {
    const count = (rows: Record<string, string>[], segment: string) =>
      rows.filter((r) => r.segment === segment).length;
    for (const segment of LENDING_SEGMENTS)
      expect(count(loans.rows, segment)).toBe(
        SYNTHETIC_PORTFOLIO.segments[segment].rows,
      );
    for (const segment of INSURANCE_SEGMENTS)
      expect(count(policies.rows, segment)).toBe(
        SYNTHETIC_PORTFOLIO.segments[segment].rows,
      );
    for (const r of [...loans.rows, ...policies.rows, ...aggregated.rows])
      expect(master.has(r.district_code)).toBe(true);
    expect(new Set(loans.rows.map((r) => r.loan_id)).size).toBe(
      loans.rows.length,
    );
  });

  it("keep tickets, PD and LGD within the configured ranges (decimals, rupees)", () => {
    for (const r of loans.rows) {
      const spec =
        SYNTHETIC_PORTFOLIO.segments[
          r.segment as (typeof LENDING_SEGMENTS)[number]
        ];
      const ead = Number(r.ead_inr);
      expect(ead).toBeGreaterThanOrEqual(spec.ticketMinInr);
      expect(ead).toBeLessThanOrEqual(spec.ticketMaxInr);
      expect(Number(r.pd_base)).toBeGreaterThanOrEqual(spec.pdMin);
      expect(Number(r.pd_base)).toBeLessThanOrEqual(spec.pdMax);
      expect(Number(r.lgd_base)).toBeGreaterThanOrEqual(spec.lgdMin);
      expect(Number(r.lgd_base)).toBeLessThanOrEqual(spec.lgdMax);
      if (r.collateral_insured === "true") expect(r.secured).toBe("true");
    }
  });

  it("aggregate exactly to the row-level files", () => {
    const sum = (rows: Record<string, string>[], key: string) =>
      rows.reduce((total, r) => total + Number(r[key]), 0);
    expect(sum(aggregated.rows, "exposure_inr")).toBe(
      sum(loans.rows, "ead_inr") + sum(policies.rows, "sum_insured_inr"),
    );
    expect(sum(aggregated.rows, "count")).toBe(
      loans.rows.length + policies.rows.length,
    );
  });

  it("carry the synthetic label", () => {
    expect(readFileSync(path.join(dir, "README.md"), "utf-8")).toContain(
      SYNTHETIC_LABEL,
    );
  });
});

describe("synthetic DPD history", { timeout: 30_000 }, () => {
  it("is a full monthly panel for every lending district × segment", () => {
    const months = new Set(dpd.rows.map((r) => r.month));
    expect([...months].sort()[0]).toBe(SYNTHETIC_DPD.firstMonth);
    expect([...months].sort().at(-1)).toBe(SYNTHETIC_DPD.lastMonth);
    expect(months.size).toBe(24);
    const lendingCells = aggregated.rows.filter((r) =>
      (LENDING_SEGMENTS as readonly string[]).includes(r.segment),
    );
    expect(dpd.rows.length).toBe(lendingCells.length * 24);
  });

  it("has rates as decimals in [0, 1] and only lending segments", () => {
    for (const r of dpd.rows) {
      const rate = Number(r.dpd30_rate);
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(1);
      expect(LENDING_SEGMENTS as readonly string[]).toContain(r.segment);
    }
  });
});
