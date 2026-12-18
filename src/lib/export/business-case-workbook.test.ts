/**
 * Business Case Excel export (ROADMAP 4.5.8, TESTING E-12 at unit level, ADR-070). The formulas
 * are evaluated by a test helper and must give the engine's figures: R-01 to R-03 on the §13.4
 * example, and the engine result for random inputs.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BUSINESS_CASE_EXAMPLE,
  BUSINESS_CASE_FIELDS,
  DISCLAIMER,
  METHODOLOGY_VERSION,
  RUPEES_PER_CRORE,
} from "@/config";
import type { BusinessCaseField } from "@/config";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine";
import {
  BUSINESS_CASE_LEVERS,
  businessCase,
  type BusinessCaseCase,
} from "@/engine/business-case";
import { businessCaseInput } from "@/lib/business-case-view";
import {
  CALC_ROWS,
  SHEETS,
  buildBusinessCaseWorkbook,
  type BusinessCaseExportContext,
} from "@/lib/export/business-case-workbook";
import type { SheetTable } from "@/lib/export/workbook";
import { sheetRows, workbookBlob } from "@/lib/export/xlsx";
import {
  DEFAULT_BUSINESS_CASE_SETTINGS,
  type BusinessCaseSettings,
  type LabRecall,
} from "@/store/app-store";
import { FormulaError, Workbook } from "./__tests__/formula-eval";

const CR = RUPEES_PER_CRORE;

function context(
  over: Partial<BusinessCaseExportContext> = {},
): BusinessCaseExportContext {
  return {
    settings: DEFAULT_BUSINESS_CASE_SETTINGS,
    deltaEclInr: BUSINESS_CASE_EXAMPLE.climateCreditCostInr,
    scenarioLabel: "Baseline (observed)",
    labRecall: null,
    dataMode: "demo",
    assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
    exportedAt: "2026-12-18T10:00:00.000Z",
    ...over,
  };
}

const sheet = (sheets: SheetTable[], name: string) =>
  sheets.find((s) => s.name === name)!;

/** The Calculations value of a step, as Excel would show it. */
const calc = (wb: Workbook, key: keyof typeof CALC_ROWS) =>
  wb.value(SHEETS.calculations, `B${CALC_ROWS[key]}`);

/** A Summary value by its label. */
function summary(sheets: SheetTable[], label: RegExp) {
  const s = sheet(sheets, SHEETS.summary);
  const row = s.rows.findIndex((r) => label.test(String(r[0])));
  expect(row, `summary row ${label}`).toBeGreaterThanOrEqual(0);
  return new Workbook(sheets).value(SHEETS.summary, `B${row + 2}`);
}

const withCase = (c: BusinessCaseCase): BusinessCaseSettings => ({
  ...DEFAULT_BUSINESS_CASE_SETTINGS,
  case: c,
});

describe("business-case workbook: layout", () => {
  const sheets = buildBusinessCaseWorkbook(context());

  it("has Summary, Inputs and Calculations, each with the disclaimer and stamp", () => {
    expect(sheets.map((s) => s.name)).toEqual([
      "Summary",
      "Inputs",
      "Calculations",
    ]);
    for (const s of sheets) {
      expect(s.footer).toContain(DISCLAIMER);
      const stamp = s.footer.at(-1)!;
      expect(stamp).toContain(`Methodology ${METHODOLOGY_VERSION}`);
      expect(stamp).toContain("Default assumptions");
      expect(stamp).toContain("Exported 2026-12-18");
    }
  });

  it("puts values on Inputs and formulas on Calculations and Summary", () => {
    const isFormula = (v: unknown) =>
      typeof v === "object" && v !== null && "formula" in v;
    expect(sheet(sheets, "Inputs").rows.some((r) => isFormula(r[2]))).toBe(
      false,
    );
    for (const name of ["Calculations", "Summary"]) {
      for (const r of sheet(sheets, name).rows) {
        expect(isFormula(r[1]), `${name}: ${String(r[0])}`).toBe(true);
      }
    }
  });

  it("lists every editable field with its unit and source tag", () => {
    const inputs = sheet(sheets, "Inputs").rows;
    for (const key of Object.keys(
      BUSINESS_CASE_FIELDS,
    ) as BusinessCaseField[]) {
      const row = inputs.find((r) => r[1] === BUSINESS_CASE_FIELDS[key].label);
      expect(row, key).toBeDefined();
      expect(row![4]).toBe("default assumption");
    }
    const engine = inputs.find((r) => r[4] === "from engine")!;
    expect(String(engine[1])).toContain("Baseline (observed)");
    expect(engine[2]).toEqual({ number: 20, kind: "croreExact" });
  });

  it("tags a changed input as user input", () => {
    const settings = {
      ...DEFAULT_BUSINESS_CASE_SETTINGS,
      values: { ...DEFAULT_BUSINESS_CASE_SETTINGS.values, costOfCapital: 0.1 },
    };
    const inputs = sheet(
      buildBusinessCaseWorkbook(context({ settings })),
      "Inputs",
    ).rows;
    expect(inputs.find((r) => r[1] === "Cost of capital")![4]).toBe(
      "user input",
    );
  });

  it("writes formula cells without a leading = and with a number format", () => {
    const rows = sheetRows(sheet(sheets, "Calculations"));
    const benefit = rows[CALC_ROWS.benefit - 1]![1] as {
      value: string;
      type: string;
      format?: string;
    };
    expect(benefit.type).toBe("Formula");
    expect(benefit.value).toBe("SUM(B5:B9)");
    expect(benefit.format).toBe("#,##0.00");
    const inputRows = sheetRows(sheet(sheets, "Inputs"));
    expect(inputRows[1]![2]).toMatchObject({ type: Number, value: 20 });
  });

  it("writes an .xlsx file", async () => {
    const blob = await workbookBlob(sheets);
    expect(blob.size).toBeGreaterThan(1000);
  });
});

describe("business-case workbook: formulas give the engine's figures", () => {
  it("R-01 Base: benefit 10.5, net 10.3, payback 0.582524 months, ROI 27.636364", () => {
    const s = buildBusinessCaseWorkbook(
      context({ settings: withCase("base") }),
    );
    expect(summary(s, /^Annual benefit/)).toBeCloseTo(10.5, 9);
    expect(summary(s, /^Net annual benefit/)).toBeCloseTo(10.3, 9);
    expect(summary(s, /^Payback/)).toBeCloseTo(0.582524, 6);
    expect(summary(s, /^3-year ROI/)).toBeCloseTo(27.636364, 6);
    expect(summary(s, /^B1 /)).toBeCloseTo(4, 9);
    expect(summary(s, /^B2 /)).toBeCloseTo(2.5, 9);
    expect(summary(s, /^B3 /)).toBeCloseTo(3.6, 9);
    expect(summary(s, /^B4 /)).toBeCloseTo(0.4, 9);
    expect(summary(s, /^B5 /)).toBe(0);
    expect(summary(s, /^Case/)).toBe("base");
  });

  it("R-02 Conservative: benefit 5.25, ROI 13.318182", () => {
    const s = buildBusinessCaseWorkbook(
      context({ settings: withCase("conservative") }),
    );
    expect(summary(s, /^Annual benefit/)).toBeCloseTo(5.25, 9);
    expect(summary(s, /^3-year ROI/)).toBeCloseTo(13.318182, 6);
    expect(summary(s, /^Annual run cost/)).toBeCloseTo(0.2, 9);
    expect(summary(s, /^One-time cost/)).toBeCloseTo(0.5, 9);
  });

  it("R-03 Optimistic: benefit 15.75", () => {
    const s = buildBusinessCaseWorkbook(
      context({ settings: withCase("optimistic") }),
    );
    expect(summary(s, /^Annual benefit/)).toBeCloseTo(15.75, 9);
  });

  it("is live: changing the case on Inputs changes Summary", () => {
    const s = buildBusinessCaseWorkbook(context());
    const inputs = sheet(s, "Inputs");
    const row = inputs.rows.find((r) => r[1] === "Selected case")!;
    row[2] = "optimistic";
    expect(summary(s, /^Annual benefit/)).toBeCloseTo(15.75, 9);
    row[2] = "something else";
    expect(summary(s, /^Annual benefit/)).toBeInstanceOf(FormulaError);
  });

  it("shows n/a for payback when net ≤ 0 and for ROI when the 3-year cost is 0", () => {
    const off = Object.fromEntries(
      BUSINESS_CASE_LEVERS.map((l) => [l, false]),
    ) as BusinessCaseSettings["levers"];
    const noBenefit = buildBusinessCaseWorkbook(
      context({ settings: { ...DEFAULT_BUSINESS_CASE_SETTINGS, levers: off } }),
    );
    expect(summary(noBenefit, /^Payback/)).toBe("n/a");
    const free = buildBusinessCaseWorkbook(
      context({
        settings: {
          ...DEFAULT_BUSINESS_CASE_SETTINGS,
          values: {
            ...DEFAULT_BUSINESS_CASE_SETTINGS.values,
            buildInr: 0,
            cloudInr: 0,
          },
        },
      }),
    );
    expect(summary(free, /^3-year ROI/)).toBe("n/a");
    expect(summary(free, /^Payback/)).toBe(0);
  });

  it("applies the backtest link only when the page applied it", () => {
    const labRecall: LabRecall = {
      recall: 0.6,
      method: "acute",
      dataMode: "your-data",
      eventLabel: "Test event",
    };
    const on = { ...DEFAULT_BUSINESS_CASE_SETTINGS, useBacktestRecall: true };
    const s = buildBusinessCaseWorkbook(context({ settings: on, labRecall }));
    const wb = new Workbook(s);
    // 0.2 × 0.6 / 0.75 = 0.16
    expect(calc(wb, "share")).toBeCloseTo(0.16, 12);
    const demo = buildBusinessCaseWorkbook(
      context({ settings: on, labRecall: { ...labRecall, dataMode: "demo" } }),
    );
    expect(calc(new Workbook(demo), "share")).toBeCloseTo(0.2, 12);
    const inputs = sheet(demo, "Inputs").rows;
    expect(inputs.find((r) => String(r[1]).startsWith("Measured"))![2]).toBe(
      null,
    );
  });

  it("matches businessCase() for any settings (property)", () => {
    const amount = fc.integer({ min: 0, max: 5_000 * CR });
    const rate = fc.double({ min: 0, max: 1, noNaN: true });
    const count = fc.integer({ min: 0, max: 500 });
    const fieldArb = Object.fromEntries(
      (Object.keys(BUSINESS_CASE_FIELDS) as BusinessCaseField[]).map((k) => [
        k,
        BUSINESS_CASE_FIELDS[k].unit === "crore"
          ? amount
          : BUSINESS_CASE_FIELDS[k].unit === "percent"
            ? rate
            : count,
      ]),
    ) as Record<BusinessCaseField, fc.Arbitrary<number>>;
    const leverArb = fc.record(
      Object.fromEntries(
        BUSINESS_CASE_LEVERS.map((l) => [l, fc.boolean()]),
      ) as Record<(typeof BUSINESS_CASE_LEVERS)[number], fc.Arbitrary<boolean>>,
    );
    fc.assert(
      fc.property(
        fc.constantFrom<BusinessCaseCase>("conservative", "base", "optimistic"),
        leverArb,
        fc.record(fieldArb),
        fc.boolean(),
        fc.option(
          fc.record({
            recall: fc.option(rate, { nil: null }),
            method: fc.constantFrom("acute" as const, "chronic" as const),
            dataMode: fc.constantFrom("demo" as const, "your-data" as const),
            eventLabel: fc.constant("E"),
          }),
          { nil: null },
        ),
        fc.integer({ min: -10 * CR, max: 1_000 * CR }),
        (c, levers, values, useRecall, labRecall, deltaEclInr) => {
          const settings: BusinessCaseSettings = {
            case: c,
            levers,
            values,
            useBacktestRecall: useRecall,
          };
          const r = businessCase(
            businessCaseInput(settings, deltaEclInr, labRecall),
          );
          const wb = new Workbook(
            buildBusinessCaseWorkbook(
              context({ settings, deltaEclInr, labRecall }),
            ),
          );
          const close = (got: unknown, want: number) => {
            expect(typeof got).toBe("number");
            const tol = 1e-9 * Math.max(1, Math.abs(want));
            expect(Math.abs((got as number) - want)).toBeLessThanOrEqual(tol);
          };
          close(calc(wb, "multiplier"), r.multiplier);
          close(calc(wb, "share"), r.preventableShare);
          close(calc(wb, "capitalFreed"), r.capitalFreedInr / CR);
          for (const l of BUSINESS_CASE_LEVERS) {
            close(calc(wb, l), r.levers[l].inr / CR);
          }
          close(calc(wb, "benefit"), r.annualBenefitInr / CR);
          close(calc(wb, "run"), r.annualRunCostInr / CR);
          close(calc(wb, "oneTime"), r.oneTimeCostInr / CR);
          close(calc(wb, "net"), r.netAnnualInr / CR);
          if (r.paybackMonths === null) expect(calc(wb, "payback")).toBe("n/a");
          else close(calc(wb, "payback"), r.paybackMonths);
          if (r.roi3yr === null) expect(calc(wb, "roi")).toBe("n/a");
          else close(calc(wb, "roi"), r.roi3yr);
          r.cumulativeInr.forEach((v, y) =>
            close(calc(wb, `cum${y}` as keyof typeof CALC_ROWS), v / CR),
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});
