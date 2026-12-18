/**
 * Excel export content (PRD M11, ROADMAP 4.5, ADR-060): sheets for metadata, districts,
 * segments, entities and assumptions. Pure: builds plain tables from the engine output; the
 * file itself is written by `xlsx.ts`. Aggregates only, never loan or policy rows.
 * Every sheet ends with the disclaimer and the version / data mode / assumptions line (RULES §6–7).
 */
import {
  ASSUMPTIONS_REGISTER,
  DATA_MODE_LABELS,
  DISCLAIMER,
  ENTITY_LABELS,
  ILLUSTRATIVE_CLAIMS_LABEL,
  MAP,
  METHODOLOGY_VERSION,
  RUPEES_PER_CRORE,
  SEGMENTS,
} from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import type { Totals } from "@/engine/aggregate";
import type { EventSpec } from "@/engine/hazard";
import {
  ALL_CELLS,
  cellId,
  changedCells,
  readCell,
  type Cell,
} from "@/lib/assumptions";
import { DEFAULT_ENGINE_ASSUMPTIONS, type EngineAssumptions } from "@/engine";
import { BAND_LABELS } from "@/lib/overview";

export type ColumnKind =
  "text" | "crore" | "croreExact" | "percent" | "score" | "decimal" | "number";
/**
 * A cell with its own format, for columns that mix units (the business-case inputs): a number,
 * or a live Excel formula written without the leading "=" (ADR-070).
 */
export type SheetCell = { kind: ColumnKind } & (
  { number: number } | { formula: string }
);
export type SheetValue = string | number | null | SheetCell;

export type Column = { header: string; kind: ColumnKind; width: number };

export type SheetTable = {
  name: string;
  columns: Column[];
  rows: SheetValue[][];
  /** Lines under the table: notes, then the export footer. */
  footer: string[];
};

export type ExportContext = {
  output: EngineOutput;
  hazard: readonly Pick<
    DistrictHazard,
    "district_code" | "district_name" | "state_name"
  >[];
  dataMode: keyof typeof DATA_MODE_LABELS;
  assumptions: EngineAssumptions;
  /** The event in use in event mode, else null. */
  event: (EventSpec & { name?: string }) | null;
  /** ISO time of the export. */
  exportedAt: string;
};

const cr = (rupees: number) => rupees / RUPEES_PER_CRORE;
const col = (header: string, kind: ColumnKind, width = 14): Column => ({
  header,
  kind,
  width,
});

/** "Default assumptions" or "Custom assumptions (n values changed)". */
export function assumptionsState(a: EngineAssumptions): string {
  const n = changedCells(a).size;
  return n === 0
    ? "Default assumptions (METHODOLOGY.md)"
    : `Custom assumptions (${n} ${n === 1 ? "value" : "values"} changed)`;
}

/** The line every export carries next to the disclaimer. */
export function exportStamp(
  ctx: Pick<ExportContext, "dataMode" | "assumptions" | "exportedAt">,
): string {
  return [
    `Methodology ${METHODOLOGY_VERSION}`,
    DATA_MODE_LABELS[ctx.dataMode],
    assumptionsState(ctx.assumptions),
    `Exported ${ctx.exportedAt.slice(0, 10)}`,
  ].join(" · ");
}

/** "Baseline (observed)" or "2050, hothouse scenario". */
export function contextLabel(meta: EngineOutput["meta"]): string {
  return meta.horizon === "baseline"
    ? "Baseline (observed)"
    : `${meta.horizon}, ${meta.scenario} scenario`;
}

/** Name of the insurance loss in this mode (§6.4). */
export const insuranceLossName = (meta: EngineOutput["meta"]) =>
  meta.mode === "event" ? "Event claims (illustrative)" : "AAL (illustrative)";

const totalsColumns = (meta: EngineOutput["meta"]): Column[] => [
  col("Exposure (₹ cr)", "crore"),
  col("Unscored exposure (₹ cr)", "crore"),
  col("EWCRS (0–100)", "score"),
  col("Band", "text", 8),
  col("Exposure in Red (₹ cr)", "crore"),
  col("Base ECL (₹ cr)", "crore"),
  col("Climate ECL (₹ cr)", "crore"),
  col("ΔECL (₹ cr)", "crore"),
  col(`${insuranceLossName(meta)} (₹ cr)`, "crore", 18),
  col("Loss: ΔECL + insurance (₹ cr)", "crore", 18),
  col("Avg PD base", "percent", 10),
  col("Avg PD climate", "percent", 10),
  col("Avg LGD base", "percent", 10),
  col("Avg LGD climate", "percent", 10),
];

const totalsValues = (t: Totals): SheetValue[] => [
  cr(t.exposure),
  cr(t.unscoredExposure),
  t.ewcrs,
  t.band === null ? null : BAND_LABELS[t.band],
  cr(t.exposureByBand.red),
  cr(t.eclBase),
  cr(t.eclClimate),
  cr(t.deltaEcl),
  cr(t.insuranceLoss),
  cr(t.loss),
  t.avgPdBase,
  t.avgPdClimate,
  t.avgLgdBase,
  t.avgLgdClimate,
];

function metadataSheet(ctx: ExportContext): SheetTable {
  const { meta } = ctx.output;
  const ev = ctx.event;
  const rows: SheetValue[][] = [
    ["Product", "Sanket: climate risk signals for Indian finance"],
    ["Exported at", ctx.exportedAt],
    ["Results computed at", meta.computedAt],
    ["Methodology version", meta.methodologyVersion],
    ["Data version", meta.dataVersion],
    ["Data mode", DATA_MODE_LABELS[ctx.dataMode]],
    ["Assumptions", assumptionsState(ctx.assumptions)],
    ["Horizon and scenario", contextLabel(meta)],
    [
      "Calculation mode",
      meta.mode === "event"
        ? "Event (losses from the event footprint)"
        : "Chronic risk",
    ],
  ];
  if (meta.mode === "event" && ev)
    rows.push(
      ["Event", ev.name ?? "Custom event"],
      ["Event peril", MAP.perilLabels[ev.peril]],
      ["Event intensity (0–100)", ev.intensity],
      ["Event footprint districts", new Set(ev.footprint).size],
    );
  rows.push(
    ["Rows scored", ctx.output.group.rows],
    ["Rows excluded (district not in hazard file)", ctx.output.excluded.rows],
    [
      "Units",
      "Rupees in crore (₹ cr = 10,000,000 rupees); rates as percentages",
    ],
    ["Insurance losses", ILLUSTRATIVE_CLAIMS_LABEL],
  );
  return {
    name: "Metadata",
    columns: [col("Item", "text", 40), col("Value", "text", 60)],
    rows,
    footer: [],
  };
}

function districtsSheet(ctx: ExportContext): SheetTable {
  const names = new Map(ctx.hazard.map((d) => [d.district_code, d]));
  const hotspots = new Set(
    ctx.output.group.hotspots.map((h) => h.district_code),
  );
  return {
    name: "Districts",
    columns: [
      col("LGD code", "text", 9),
      col("District", "text", 20),
      col("State", "text", 18),
      ...totalsColumns(ctx.output.meta),
      col("Group hotspot", "text", 10),
    ],
    rows: ctx.output.byDistrict.map((d) => {
      const n = names.get(d.district_code);
      return [
        d.district_code,
        n?.district_name ?? null,
        n?.state_name ?? null,
        ...totalsValues(d),
        hotspots.has(d.district_code) ? "Yes" : "No",
      ];
    }),
    footer: [
      "Districts with group exposure. Scores are chronic for the horizon and scenario (A-26).",
    ],
  };
}

function segmentsSheet(ctx: ExportContext): SheetTable {
  return {
    name: "Segments",
    columns: [
      col("Segment", "text", 16),
      col("Description", "text", 26),
      col("Entity", "text", 18),
      ...totalsColumns(ctx.output.meta),
      col("CI10", "percent", 8),
    ],
    rows: ctx.output.bySegment.map((s) => [
      s.segment,
      SEGMENTS[s.segment].label,
      ENTITY_LABELS[SEGMENTS[s.segment].entity],
      ...totalsValues(s),
      s.concentration.ci10,
    ]),
    footer: [],
  };
}

function entitiesSheet(ctx: ExportContext): SheetTable {
  const g = ctx.output.group;
  return {
    name: "Entities",
    columns: [
      col("Entity", "text", 20),
      ...totalsColumns(ctx.output.meta),
      col("CI10", "percent", 8),
    ],
    rows: [
      ...ctx.output.byEntity.map((e) => [
        ENTITY_LABELS[e.entity],
        ...totalsValues(e),
        e.concentration.ci10,
      ]),
      ["Group", ...totalsValues(g), g.concentration.ci10],
    ],
    footer: [],
  };
}

/** Human-readable name of an editable assumption. */
export function cellLabel(c: Cell): string {
  const seg = (s: keyof typeof SEGMENTS) => SEGMENTS[s].label;
  switch (c.kind) {
    case "beta":
      return `β PD sensitivity: ${seg(c.segment)}, ${MAP.perilLabels[c.peril]}`;
    case "gamma":
      return `γ LGD haircut: ${seg(c.segment)}, ${MAP.perilLabels[c.peril]}`;
    case "upliftMax":
      return "PD uplift cap U_MAX";
    case "insuredCollateralFactor":
      return "Insured collateral factor k_ins";
    case "damageRatio":
      return `Damage ratio: ${seg(c.segment)}, ${MAP.perilLabels[c.peril]}, ${c.band === "amber" ? "Amber" : "Red"}`;
    case "frequency":
      return `Event frequency: ${MAP.perilLabels[c.peril]}`;
  }
}

function assumptionsSheet(ctx: ExportContext): SheetTable {
  const changed = changedCells(ctx.assumptions);
  const rows: SheetValue[][] = ALL_CELLS.map((c) => [
    cellId(c),
    cellLabel(c),
    readCell(ctx.assumptions, c),
    readCell(DEFAULT_ENGINE_ASSUMPTIONS, c),
    changed.has(cellId(c)) ? "Changed" : "Default",
  ]);
  rows.push(
    [null, null, null, null, null],
    ["Register", "Assumptions register (METHODOLOGY §9)", null, null, null],
    ...ASSUMPTIONS_REGISTER.map((r): SheetValue[] => [
      r.id,
      r.assumption,
      r.value,
      r.owner,
      r.status,
    ]),
  );
  return {
    name: "Assumptions",
    columns: [
      col("Id", "text", 26),
      col("Assumption", "text", 50),
      col("In use", "number", 12),
      col("Default", "number", 12),
      col("State", "text", 14),
    ],
    rows,
    footer: [
      "Damage ratios and rates are decimals (0.05 = 5%). Register rows: id, assumption, value, owner, status.",
    ],
  };
}

/** The five sheets, each with the export footer. */
export function buildWorkbook(ctx: ExportContext): SheetTable[] {
  const stamp = exportStamp(ctx);
  return [
    metadataSheet(ctx),
    districtsSheet(ctx),
    segmentsSheet(ctx),
    entitiesSheet(ctx),
    assumptionsSheet(ctx),
  ].map((s) => ({ ...s, footer: [...s.footer, DISCLAIMER, stamp] }));
}

/** e.g. "sanket-2026-12-18.xlsx" */
export const exportFileName = (stem: string, iso: string, ext: string) =>
  `${stem}-${iso.slice(0, 10)}.${ext}`;
