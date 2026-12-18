/** Excel export content and file (ROADMAP 4.5, PRD M11, TESTING E-08 at unit level). */
import readXlsxFile from "read-excel-file/universal-single-thread";
import { describe, expect, it } from "vitest";
import { DISCLAIMER, METHODOLOGY_VERSION, RUPEES_PER_CRORE } from "@/config";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import type { EngineContext } from "@/data/schemas";
import type { EventSpec } from "@/engine/hazard";
import { ALL_CELLS, writeCell } from "@/lib/assumptions";
import {
  assumptionsState,
  buildWorkbook,
  cellLabel,
  exportFileName,
  type ExportContext,
} from "@/lib/export/workbook";
import { sheetRows, workbookBlob } from "@/lib/export/xlsx";

const cr = RUPEES_PER_CRORE;
const hazard = [
  {
    ...districtHazard("101", { heat: 80, rain: 75, cyclone: 60 }),
    district_name: "Alpha",
    state_name: "S1",
  },
  {
    ...districtHazard("102", { heat: 30, rain: 20, cyclone: 0 }),
    district_name: "Beta",
    state_name: "S2",
  },
];
const loans = [
  loan({
    district_code: "101",
    ead_inr: 50 * cr,
    pd_base: 0.03,
    lgd_base: 0.6,
  }),
  loan({
    loan_id: "L2",
    entity: "HFC",
    segment: "HFC_HOME",
    district_code: "102",
    ead_inr: 80 * cr,
    secured: true,
  }),
];
const policies = [policy({ district_code: "101", sum_insured_inr: 50 * cr })];

function ctx(
  over: Partial<ExportContext> = {},
  event?: EventSpec & { name?: string },
): ExportContext {
  const context: EngineContext & { event?: EventSpec } = event
    ? { mode: "event", horizon: "baseline", scenario: "delayed", event }
    : { mode: "chronic", horizon: "2050", scenario: "hothouse" };
  return {
    output: runEngine({
      hazard,
      loans,
      policies,
      context,
      meta: { dataVersion: "v0.1", computedAt: "2026-12-18T10:00:00Z" },
    }),
    hazard,
    dataMode: "demo",
    assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
    event: event ?? null,
    exportedAt: "2026-12-18T11:00:00.000Z",
    ...over,
  };
}

const sheet = (c: ExportContext, name: string) =>
  buildWorkbook(c).find((s) => s.name === name)!;
const meta = (c: ExportContext) =>
  Object.fromEntries(sheet(c, "Metadata").rows.map((r) => [r[0], r[1]]));

describe("buildWorkbook", () => {
  it("has the five M11 sheets, each ending with the disclaimer and stamp", () => {
    const book = buildWorkbook(ctx());
    expect(book.map((s) => s.name)).toEqual([
      "Metadata",
      "Districts",
      "Segments",
      "Entities",
      "Assumptions",
    ]);
    for (const s of book) {
      expect(s.footer.at(-2)).toBe(DISCLAIMER);
      expect(s.footer.at(-1)).toBe(
        `Methodology ${METHODOLOGY_VERSION} · DEMO · synthetic data · Default assumptions (METHODOLOGY.md) · Exported 2026-12-18`,
      );
      for (const r of s.rows) expect(r).toHaveLength(s.columns.length);
    }
  });

  it("metadata: version, data mode, assumptions, horizon, mode", () => {
    const m = meta(ctx());
    expect(m["Methodology version"]).toBe(METHODOLOGY_VERSION);
    expect(m["Data mode"]).toBe("DEMO · synthetic data");
    expect(m["Horizon and scenario"]).toBe("2050, hothouse scenario");
    expect(m["Calculation mode"]).toBe("Chronic risk");
    expect(m).not.toHaveProperty("Event");
  });

  it("event mode names the event and labels claims", () => {
    const c = ctx(
      {},
      {
        name: "Test cyclone",
        peril: "cyclone",
        intensity: 85,
        footprint: ["101", "101"],
      },
    );
    const m = meta(c);
    expect(m["Event"]).toBe("Test cyclone");
    expect(m["Event footprint districts"]).toBe(1);
    expect(m["Horizon and scenario"]).toBe("Baseline (observed)");
    expect(sheet(c, "Districts").columns.map((x) => x.header)).toContain(
      "Event claims (illustrative) (₹ cr)",
    );
  });

  it("district rows carry names, crore values and the hotspot flag", () => {
    const c = ctx();
    const d = sheet(c, "Districts");
    const h = d.columns.map((x) => x.header);
    const alpha = d.rows.find((r) => r[0] === "101")!;
    expect(alpha.slice(0, 3)).toEqual(["101", "Alpha", "S1"]);
    const out = c.output.byDistrict.find((x) => x.district_code === "101")!;
    expect(alpha[h.indexOf("Exposure (₹ cr)")]).toBe(out.exposure / cr);
    expect(alpha[h.indexOf("ΔECL (₹ cr)")]).toBeCloseTo(out.deltaEcl / cr, 10);
    expect(alpha.at(-1)).toMatch(/^(Yes|No)$/);
  });

  it("entities end with a group row equal to the group totals", () => {
    const c = ctx();
    const e = sheet(c, "Entities");
    const group = e.rows.at(-1)!;
    expect(group[0]).toBe("Group");
    const h = e.columns.map((x) => x.header);
    expect(group[h.indexOf("Loss: ΔECL + insurance (₹ cr)")]).toBeCloseTo(
      c.output.group.loss / cr,
      10,
    );
    expect(e.rows.map((r) => r[0])).toEqual([
      "General insurance",
      "Housing finance",
      "NBFC lending",
      "Group",
    ]);
  });

  it("assumptions list every editable value, with changes marked and the register", () => {
    const custom = writeCell(DEFAULT_ENGINE_ASSUMPTIONS, ALL_CELLS[0]!, 9);
    const c = ctx({ assumptions: custom, dataMode: "your-data" });
    const a = sheet(c, "Assumptions");
    const first = a.rows[0]!;
    expect(first).toEqual([
      "beta.NBFC_MSME.heat",
      cellLabel(ALL_CELLS[0]!),
      9,
      DEFAULT_ENGINE_ASSUMPTIONS.credit.beta.NBFC_MSME.heat,
      "Changed",
    ]);
    expect(a.rows.filter((r) => r[4] === "Changed")).toHaveLength(1);
    expect(a.rows.some((r) => r[0] === "A-01")).toBe(true);
    expect(a.footer.at(-1)).toContain("YOUR DATA");
    expect(a.footer.at(-1)).toContain("Custom assumptions (1 value changed)");
  });

  it("labels every editable cell distinctly", () => {
    const labels = ALL_CELLS.map(cellLabel);
    expect(new Set(labels).size).toBe(labels.length);
    expect(assumptionsState(DEFAULT_ENGINE_ASSUMPTIONS)).toMatch(/^Default/);
  });

  it("never contains a loan or policy id", () => {
    const text = JSON.stringify(buildWorkbook(ctx()));
    for (const id of [
      ...loans.map((l) => l.loan_id),
      ...policies.map((p) => p.policy_id),
    ])
      expect(text).not.toContain(`"${id}"`);
  });

  it("file name carries the date", () => {
    expect(exportFileName("sanket", "2026-12-18T11:00:00Z", "xlsx")).toBe(
      "sanket-2026-12-18.xlsx",
    );
  });
});

describe("workbookBlob (write-excel-file)", () => {
  it("writes an .xlsx that reads back with the same sheets, values and footer", async () => {
    const book = buildWorkbook(ctx());
    const blob = await workbookBlob(book);
    expect(blob.size).toBeGreaterThan(1000);
    const sheets = await readXlsxFile(await blob.arrayBuffer());
    expect(sheets.map((s) => s.sheet)).toEqual(book.map((s) => s.name));
    const districts = sheets.find((s) => s.sheet === "Districts")!.data;
    expect(districts[0]![0]).toBe("LGD code");
    const flat = districts.flat();
    expect(flat).toContain(DISCLAIMER);
    const src = book.find((s) => s.name === "Districts")!;
    expect(districts[1]![3]).toBeCloseTo(src.rows[0]![3] as number, 8);
  });

  it("formats rupees, rates and scores", () => {
    const rows = sheetRows({
      name: "T",
      columns: [
        { header: "a", kind: "crore", width: 5 },
        { header: "b", kind: "percent", width: 5 },
        { header: "c", kind: "number", width: 5 },
        { header: "d", kind: "text", width: 5 },
      ],
      rows: [[1.5, 0.2, 3, null]],
      footer: ["x"],
    });
    expect(rows[1]).toEqual([
      { value: 1.5, type: Number, format: "#,##0.00" },
      { value: 0.2, type: Number, format: "0.0%" },
      { value: 3, type: Number },
      null,
    ]);
    expect(rows.at(-1)).toEqual([{ value: "x", type: String }]);
  });
});
