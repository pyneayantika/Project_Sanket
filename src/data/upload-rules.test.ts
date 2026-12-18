import { describe, expect, it } from "vitest";
import { GAMMA, LENDING_SEGMENTS, UPLOAD_RULES } from "@/config";
import {
  NO_HAIRCUT_WARNING,
  collateralHaircut,
  dpdCoverage,
  readRateColumn,
} from "@/data/upload-rules";

describe("collateralHaircut (ADR-033 revised, METHODOLOGY §6.2)", () => {
  it("applies γ to secured loans in segments that have one", () => {
    for (const segment of Object.keys(GAMMA) as (keyof typeof GAMMA)[]) {
      expect(collateralHaircut(segment, true)).toEqual({
        applies: true,
        warning: null,
      });
    }
  });

  it("applies no haircut and warns when a segment without γ is marked secured", () => {
    expect(collateralHaircut("NBFC_MSME", true)).toEqual({
      applies: false,
      warning: NO_HAIRCUT_WARNING,
    });
    expect(collateralHaircut("NBFC_CONSUMER", true).warning).toBe(
      "no collateral haircut defined for this segment",
    );
  });

  it("never applies a haircut or warns for unsecured loans", () => {
    for (const segment of LENDING_SEGMENTS) {
      expect(collateralHaircut(segment, false)).toEqual({
        applies: false,
        warning: null,
      });
    }
  });
});

describe("readRateColumn: column-level percent detection (TESTING.md V-02, V-10, V-11)", () => {
  it("handles a long percent column without overflowing the call stack (regression, 4.5.5b)", () => {
    const values = Array.from({ length: 200_000 }, (_, i) =>
      i === 7 ? 9.5 : 2,
    );
    const result = readRateColumn("dpd30_rate", values);
    expect(result.kind).toBe("percent");
    expect(result.kind === "percent" && result.warning).toContain(
      "values up to 9.5",
    );
  });

  it.each(UPLOAD_RULES.percentColumns)(
    "%s: converts a column of percentages and warns",
    (column) => {
      const result = readRateColumn(column, [3, 0.5, 45, null]);
      expect(result.kind).toBe("percent");
      expect(
        result.values.map((v) => (v === null ? null : +v.toFixed(12))),
      ).toEqual([0.03, 0.005, 0.45, null]);
      expect(result.rejectedRows).toEqual([]);
      if (result.kind === "percent") expect(result.warning).toContain(column);
    },
  );

  it("V-02 PD given as 3 (percent) converts to 0.03 with a warning", () => {
    const result = readRateColumn("pd_base", [3]);
    expect(result).toMatchObject({ kind: "percent", values: [0.03] });
  });

  it("V-10 LGD: a decimal column with one value above 1 converts the whole column", () => {
    // 0.45 and 65 in one column: all values in [0, 100] and one above 1 → percentages.
    const [first, second] = readRateColumn("lgd_base", [0.45, 65]).values;
    expect(first).toBeCloseTo(0.0045, 12);
    expect(second).toBeCloseTo(0.65, 12);
  });

  it("keeps a decimal column as is when no value is above 1", () => {
    expect(readRateColumn("lgd_base", [0, 0.45, 1, null])).toEqual({
      kind: "decimal",
      values: [0, 0.45, 1, null],
      rejectedRows: [],
    });
  });

  it("V-11 DPD rate: values above 100 or negative stop the conversion and reject rows", () => {
    expect(readRateColumn("dpd30_rate", [2, 150])).toEqual({
      kind: "decimal",
      values: [2, 150],
      rejectedRows: [0, 1],
    });
    expect(readRateColumn("dpd30_rate", [0.02, -0.01, 3])).toMatchObject({
      kind: "decimal",
      rejectedRows: [1, 2],
    });
    expect(readRateColumn("pd_base", [0.02, Number.NaN]).rejectedRows).toEqual([
      1,
    ]);
  });

  it("treats an all-blank column as decimals with nothing rejected", () => {
    expect(readRateColumn("pd_base", [null, null])).toEqual({
      kind: "decimal",
      values: [null, null],
      rejectedRows: [],
    });
  });
});

const monthsFrom = (start: string, count: number) => {
  const [y, m] = start.split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const index = y * 12 + (m - 1) + i;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
};

describe("dpdCoverage: DPD history length (TESTING.md V-12 to V-14)", () => {
  it("V-12 rejects fewer than 13 months with a clear message", () => {
    const result = dpdCoverage(monthsFrom("2024-01", 12));
    expect(result.status).toBe("reject");
    expect(result.evaluatedMonths).toBe(0);
    expect(result.message).toMatch(/year-on-year/);
  });

  it("V-13 runs 13–23 months with a warning, evaluating only months with last year's value", () => {
    const result = dpdCoverage(monthsFrom("2023-06", 13));
    expect(result).toMatchObject({
      status: "warn",
      months: 13,
      evaluatedMonths: 1,
    });
    if (result.status !== "reject")
      expect(result.evaluated).toEqual(["2024-06"]);
    const longer = dpdCoverage(monthsFrom("2023-01", 23));
    expect(longer).toMatchObject({ status: "warn", evaluatedMonths: 11 });
    expect(longer.message).toContain("11 month(s)");
  });

  it("V-14 runs 24 months without a warning and reports 12 evaluated months", () => {
    // Repeated rows for several districts and segments count once per month.
    const rows = [...monthsFrom("2023-01", 24), ...monthsFrom("2023-01", 24)];
    expect(dpdCoverage(rows)).toMatchObject({
      status: "ok",
      months: 24,
      evaluatedMonths: 12,
    });
  });

  it("rejects 13+ months that have no same-month-last-year pair (gaps)", () => {
    const gappy = [...monthsFrom("2022-01", 6), ...monthsFrom("2023-07", 7)];
    expect(gappy).toHaveLength(13);
    expect(dpdCoverage(gappy).status).toBe("reject");
  });
});
