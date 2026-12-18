/**
 * DPD history upload for the Backtest Lab (ROADMAP 4.5.5b, DATA.md §3.5, TESTING V-11 to
 * V-14; ADR-067). Synthetic rows only.
 */
import { describe, expect, it } from "vitest";
import { BACKTEST_PRESETS, UPLOAD_RULES } from "@/config";
import { addMonths } from "@/engine/backtest";
import type { Cell } from "@/data/upload/columns";
import { createUploadSession } from "@/data/upload/session";
import { validateDpd } from "@/data/upload/validate-dpd";

const DISTRICTS = [
  { district_code: "568", district_name: "Chennai", state_name: "Tamil Nadu" },
  { district_code: "100", district_name: "Agra", state_name: "Uttar Pradesh" },
];

/** `n` consecutive months from `start`, one row per month for district 568. */
function history(
  n: number,
  start = "2023-01",
  rate: (i: number) => Cell = () => "0.02",
): Record<string, Cell>[] {
  return Array.from({ length: n }, (_, i) => ({
    entity: "NBFC",
    segment: "NBFC_MSME",
    district_code: "568",
    month: addMonths(start, i),
    exposure_inr: "1000000",
    dpd30_rate: rate(i),
  }));
}

const heat = BACKTEST_PRESETS.find((p) => p.id === "heat_2024")!.label;

describe("validateDpd", () => {
  it("V-14: 24 months run without a warning; 12 months evaluated", () => {
    const { report, rows } = validateDpd(history(24), DISTRICTS);
    expect(report).toMatchObject({
      rowCount: 24,
      acceptedCount: 24,
      rejectedCount: 0,
      usable: true,
      warnings: [],
      coverage: { status: "ok", months: 24, evaluatedMonths: 12 },
    });
    expect(rows[0]).toEqual({
      entity: "NBFC",
      segment: "NBFC_MSME",
      district_code: "568",
      month: "2023-01",
      exposure_inr: 1_000_000,
      dpd30_rate: 0.02,
    });
  });

  it("V-13: 13 to 23 months run with a warning and report the evaluated months", () => {
    const { report } = validateDpd(history(18), DISTRICTS);
    expect(report.usable).toBe(true);
    expect(report.coverage).toMatchObject({
      status: "warn",
      months: 18,
      evaluatedMonths: 6,
    });
    expect(report.warnings).toContain(report.coverage.message);
  });

  it("V-12: fewer than 13 months, or no same month a year earlier, cannot be used", () => {
    const short = validateDpd(history(12), DISTRICTS).report;
    expect(short.usable).toBe(false);
    expect(short.coverage.status).toBe("reject");
    expect(short.coverage.message).toContain("year-on-year");

    const gap = [...history(12), ...history(1, "2025-06")];
    const noYoY = validateDpd(gap, DISTRICTS).report;
    expect(noYoY.coverage).toMatchObject({ status: "reject", months: 13 });
    expect(noYoY.usable).toBe(false);
  });

  it("warns when no evaluated month falls in a preset's watch window", () => {
    // Jan 2023 – Jan 2024: only Jan 2024 is evaluated; the heat window starts May 2024.
    const { report } = validateDpd(history(13), DISTRICTS);
    expect(report.warnings).toContain(
      `No evaluated month falls in the ${heat} watch window, so that backtest will find no stress.`,
    );
    expect(report.warnings.join(" ")).not.toContain("Chennai floods");
  });

  it("reads a percentage column as percentages, with a warning", () => {
    const { report, rows } = validateDpd(
      history(24, "2023-01", (i) => (i === 0 ? "4.5" : "2")),
      DISTRICTS,
    );
    expect(report.warnings[0]).toContain("dpd30_rate looks like percentages");
    expect(rows[0]!.dpd30_rate).toBeCloseTo(0.045, 12);
    expect(rows[1]!.dpd30_rate).toBeCloseTo(0.02, 12);
  });

  it("V-11: values above 100 or below 0 are not converted and reject their rows", () => {
    const { report, rows } = validateDpd(
      history(24, "2023-01", (i) => (i === 0 ? "150" : i === 1 ? "-1" : "2")),
      DISTRICTS,
    );
    expect(report.warnings.join(" ")).not.toContain("percentages");
    expect(report.rejected.map((r) => r.row)).toEqual(
      expect.arrayContaining([2, 3]),
    );
    // Every other "2" is outside [0, 1] as a decimal, so the whole file is rejected.
    expect(rows).toHaveLength(0);
    expect(report.usable).toBe(false);
  });

  it("rejects later duplicates and rows that fail the template, with row numbers", () => {
    const records = history(24);
    records.push({ ...records[3]! });
    records.push({ ...records[0]!, segment: "GI_MOTOR", month: "2022-12" });
    const { report } = validateDpd(records, DISTRICTS);
    expect(report.acceptedCount).toBe(24);
    expect(report.rejected).toEqual([
      {
        row: 26,
        reasons: [
          "duplicate of an earlier row for NBFC_MSME in district 568, 2023-04",
        ],
      },
      { row: 27, reasons: [expect.stringMatching(/^segment: /)] },
    ]);
  });

  it("leaves out district codes the climate data does not have, with a warning", () => {
    const records = [
      ...history(24),
      ...history(24).map((r) => ({ ...r, district_code: "999" })),
    ];
    const { report, rows } = validateDpd(records, DISTRICTS);
    expect(report.unknownCodeRows).toBe(24);
    expect(rows.every((r) => r.district_code === "568")).toBe(true);
    expect(report.warnings).toContain(
      "24 rows have a district_code that is not in the climate data; they are left out.",
    );
  });

  it("an empty file is reported and cannot be used", () => {
    const { report } = validateDpd([], DISTRICTS);
    expect(report.usable).toBe(false);
    expect(report.warnings).toContain("The file has a header but no rows.");
  });

  it("lists at most the report limit of rejected rows", () => {
    const n = UPLOAD_RULES.reportRowLimit + 5;
    const bad = Array.from({ length: n }, () => ({ entity: "NBFC" }));
    const { report } = validateDpd(bad, DISTRICTS);
    expect(report.rejectedCount).toBe(n);
    expect(report.rejected).toHaveLength(UPLOAD_RULES.reportRowLimit);
  });
});

const encode = (text: string) =>
  new TextEncoder().encode(text).buffer as ArrayBuffer;

function csv(records: Record<string, Cell>[], header?: string): string {
  const cols = Object.keys(records[0]!);
  return [
    header ?? cols.join(","),
    ...records.map((r) => cols.map((c) => String(r[c])).join(",")),
  ].join("\n");
}

describe("upload session: DPD history", () => {
  it("loads as the DPD template when asked, validates, then hands over the rows once", async () => {
    const s = createUploadSession(DISTRICTS);
    const loaded = await s.load(
      "dpd.csv",
      encode(csv(history(24))),
      "dpd_history",
    );
    expect(loaded).toMatchObject({
      ok: true,
      kind: "dpd_history",
      direct: true,
    });
    if (!loaded.ok) throw new Error("load failed");
    const v = s.validateDpd(loaded.mapping!);
    expect(v).toMatchObject({ ok: true, report: { acceptedCount: 24 } });
    expect(s.finishDpd()).toHaveLength(24);
    expect(() => s.finishDpd()).toThrow("Nothing validated");
  });

  it("maps common header names to the template", async () => {
    const s = createUploadSession(DISTRICTS);
    const text = csv(
      history(24),
      "Entity,Segment,LGD code,Period,Exposure,DPD30",
    );
    const loaded = await s.load("dpd.csv", encode(text), "dpd_history");
    if (!loaded.ok) throw new Error("load failed");
    expect(loaded.check?.ok).toBe(true);
    expect(loaded.direct).toBe(false);
    expect(s.validateDpd(loaded.mapping!)).toMatchObject({ ok: true });
  });

  it("blocks a personal-data column before any row is read", async () => {
    const s = createUploadSession(DISTRICTS);
    const rows = history(24).map((r) => ({ ...r, customer_name: "x" }));
    const loaded = await s.load("dpd.csv", encode(csv(rows)), "dpd_history");
    if (!loaded.ok) throw new Error("load failed");
    expect(loaded.check?.forbidden).toEqual(["customer_name"]);
    expect(s.validateDpd(loaded.mapping!)).toMatchObject({ ok: false });
  });

  it("refuses to hand over a history the length rule rejected", async () => {
    const s = createUploadSession(DISTRICTS);
    const loaded = await s.load(
      "dpd.csv",
      encode(csv(history(12))),
      "dpd_history",
    );
    if (!loaded.ok) throw new Error("load failed");
    expect(s.validateDpd(loaded.mapping!)).toMatchObject({
      ok: true,
      report: { usable: false },
    });
    expect(() => s.finishDpd()).toThrow("cannot be used");
  });
});
