/**
 * Business Case Excel export (PRD M13, METHODOLOGY §13, ROADMAP 4.5.8; ADR-070). Pure: builds
 * three sheets from the page's settings and the engine's chronic ΔECL.
 *
 * - Inputs: values only, each with its unit and source tag. Change one in Excel and the rest
 *   follows.
 * - Calculations: live Excel formulas that point at Inputs, one row per §13 step.
 * - Summary: formulas that point at Calculations.
 *
 * The formulas restate `businessCase` (src/engine/business-case.ts); the tests evaluate them
 * and compare with the engine (R-01 to R-03 and random inputs). Rupees are shown in crore.
 * Aggregates only: the one engine figure is the group's chronic annual ΔECL.
 */
import {
  BUSINESS_CASE_CASE_LABELS,
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_LEVER_LABELS,
  BUSINESS_CASE_SOURCE_LABELS,
  BUSINESS_CASE_TEXT,
  DATA_MODE_LABELS,
  DISCLAIMER,
  RUPEES_PER_CRORE,
} from "@/config";
import type { BusinessCaseField } from "@/config";
import type { EngineAssumptions } from "@/engine";
import {
  BUSINESS_CASE_LEVERS,
  businessCase,
  type BusinessCaseCase,
  type BusinessCaseLever,
} from "@/engine/business-case";
import {
  FIELD_KEYS,
  businessCaseInput,
  fieldSource,
  fieldSpec,
} from "@/lib/business-case-view";
import {
  exportStamp,
  type Column,
  type ColumnKind,
  type ExportContext,
  type SheetTable,
  type SheetValue,
} from "@/lib/export/workbook";
import type { BusinessCaseSettings, LabRecall } from "@/store/app-store";

export type BusinessCaseExportContext = {
  settings: BusinessCaseSettings;
  /** Group chronic annual ΔECL in rupees (B1 and B3). */
  deltaEclInr: number;
  /** "Baseline (observed)" or "2050, hothouse scenario". */
  scenarioLabel: string;
  labRecall: LabRecall | null;
  dataMode: ExportContext["dataMode"];
  assumptions: EngineAssumptions;
  /** ISO time of the export. */
  exportedAt: string;
};

export const SHEETS = {
  inputs: "Inputs",
  calculations: "Calculations",
  summary: "Summary",
} as const;

const cr = (rupees: number) => rupees / RUPEES_PER_CRORE;
const col = (header: string, kind: ColumnKind, width: number): Column => ({
  header,
  kind,
  width,
});

/** A row in one of the sheets, keyed so formulas can point at its value cell. */
type Line = {
  key: string;
  cells: SheetValue[];
};

/** Row number of each key (header is row 1, so the first line is row 2). */
function addresses(
  sheet: string,
  column: string,
  lines: readonly Line[],
): (key: string) => string {
  const rows = new Map(lines.map((l, i) => [l.key, i + 2]));
  return (key) => {
    const row = rows.get(key);
    if (row === undefined) throw new Error(`no ${sheet} row "${key}"`);
    return `${sheet}!${column}${row}`;
  };
}

const LEVER_FLAG = (l: BusinessCaseLever) => `on_${l}`;
const FIELD_GROUP_LABEL = (key: BusinessCaseField): string => {
  const g = fieldSpec(key).group;
  if (g === "oneTime") return "One-time cost";
  if (g === "annualRun") return "Run cost, per year";
  return `${BUSINESS_CASE_LEVER_LABELS[g].code} ${BUSINESS_CASE_LEVER_LABELS[g].label}`;
};

const UNIT_TEXT = {
  crore: "₹ crore",
  percent: "%",
  count: "count",
} as const;

const n = (number: number, kind: ColumnKind): SheetValue => ({
  number,
  kind,
});

function fieldCell(key: BusinessCaseField, value: number): SheetValue {
  const unit = fieldSpec(key).unit;
  if (unit === "crore") return n(cr(value), "croreExact");
  if (unit === "percent") return n(value, "percent");
  return n(value, "number");
}

function inputLines(ctx: BusinessCaseExportContext): Line[] {
  const { settings } = ctx;
  const result = businessCase(
    businessCaseInput(settings, ctx.deltaEclInr, ctx.labRecall),
  );
  const applied = result.link.status === "applied";
  const src = BUSINESS_CASE_SOURCE_LABELS;
  const d = BUSINESS_CASE_DEFAULTS;

  const lines: Line[] = [
    {
      key: "deltaEcl",
      cells: [
        "B1, B3",
        `Climate credit cost: chronic annual ΔECL, ${ctx.scenarioLabel}`,
        n(cr(Math.max(0, ctx.deltaEclInr)), "croreExact"),
        UNIT_TEXT.crore,
        src.engine,
      ],
    },
    ...FIELD_KEYS.map((key) => ({
      key,
      cells: [
        FIELD_GROUP_LABEL(key),
        fieldSpec(key).label,
        fieldCell(key, settings.values[key]),
        UNIT_TEXT[fieldSpec(key).unit],
        src[fieldSource(settings, key)],
      ],
    })),
    ...BUSINESS_CASE_LEVERS.map((l) => ({
      key: LEVER_FLAG(l),
      cells: [
        "Levers",
        `${BUSINESS_CASE_LEVER_LABELS[l].code} ${BUSINESS_CASE_LEVER_LABELS[l].label} switched on`,
        n(settings.levers[l] ? 1 : 0, "number"),
        "1 = on, 0 = off",
        settings.levers[l] === d.leversEnabled[l] ? src.default : src.user,
      ],
    })),
    {
      key: "case",
      cells: [
        "Case",
        "Selected case",
        settings.case,
        (Object.keys(BUSINESS_CASE_CASE_LABELS) as BusinessCaseCase[]).join(
          " / ",
        ),
        settings.case === "base" ? src.default : src.user,
      ],
    },
    ...(Object.keys(d.caseMultipliers) as BusinessCaseCase[]).map((c) => ({
      key: `mult_${c}`,
      cells: [
        "Case",
        `${BUSINESS_CASE_CASE_LABELS[c]} multiplier on benefits`,
        n(d.caseMultipliers[c], "decimal"),
        "×",
        src.default,
      ],
    })),
    {
      key: "linkOn",
      cells: [
        "Backtest link",
        BUSINESS_CASE_TEXT.recallSwitch,
        n(applied ? 1 : 0, "number"),
        "1 = applied, 0 = not",
        applied ? src.user : src.default,
      ],
    },
    {
      key: "recall",
      cells: [
        "Backtest link",
        "Measured early-warning hit rate (your DPD history)",
        applied && result.link.status === "applied"
          ? n(result.link.recall, "percent")
          : null,
        UNIT_TEXT.percent,
        applied ? "Backtest Lab" : "not available",
      ],
    },
    {
      key: "referenceRecall",
      cells: [
        "Backtest link",
        "Reference hit rate",
        n(d.referenceRecall, "percent"),
        UNIT_TEXT.percent,
        src.default,
      ],
    },
    {
      key: "shareCap",
      cells: [
        "Backtest link",
        "Preventable share cap",
        n(d.preventableShareCap, "percent"),
        UNIT_TEXT.percent,
        src.default,
      ],
    },
  ];
  return lines;
}

/** The row of each Calculations step; the value is in column B (header in row 1). */
export const CALC_ROWS = {
  multiplier: 2,
  share: 3,
  capitalFreed: 4,
  creditLossAvoided: 5,
  lossRatioImprovement: 6,
  provisioningPrecision: 7,
  reportingEfficiency: 8,
  greenGrowth: 9,
  benefit: 10,
  run: 11,
  oneTime: 12,
  net: 13,
  payback: 14,
  cost3: 15,
  roi: 16,
  cum0: 17,
  cum1: 18,
  cum2: 19,
  cum3: 20,
} as const;

type CalcKey = keyof typeof CALC_ROWS;
/** Address of a Calculations value on its own sheet, e.g. "B5". */
const b = (key: CalcKey) => `B${CALC_ROWS[key]}`;

const f = (formula: string, kind: ColumnKind): SheetValue => ({
  formula,
  kind,
});

function calculationLines(i: (key: string) => string): Line[] {
  const lever = (l: BusinessCaseLever, body: string): Line => ({
    key: l,
    cells: [
      `${BUSINESS_CASE_LEVER_LABELS[l].code} ${BUSINESS_CASE_LEVER_LABELS[l].label}`,
      f(`${i(LEVER_FLAG(l))}*${b("multiplier")}*(${body})`, "crore"),
      `${BUSINESS_CASE_LEVER_LABELS[l].formula}, × case multiplier, × switch`,
    ],
  });
  return [
    {
      key: "multiplier",
      cells: [
        "Case multiplier",
        f(
          `IF(${i("case")}="conservative",${i("mult_conservative")},IF(${i("case")}="base",${i("mult_base")},IF(${i("case")}="optimistic",${i("mult_optimistic")},NA())))`,
          "decimal",
        ),
        "Multiplier of the selected case (§13.2); benefits only",
      ],
    },
    {
      key: "share",
      cells: [
        "Preventable share used",
        f(
          `IF(${i("linkOn")}=1,MIN(${i("shareCap")},${i("preventableShare")}*${i("recall")}/${i("referenceRecall")}),${i("preventableShare")})`,
          "percent",
        ),
        "Preventable share, or min(cap, share × hit rate ÷ reference) with the backtest link (§13.1)",
      ],
    },
    {
      key: "capitalFreed",
      cells: [
        "Capital freed",
        f(`MAX(0,${i("currentBlanketBufferInr")}-${i("deltaEcl")})`, "crore"),
        "max(0, current blanket buffer − ΔECL) (§13.1 B3)",
      ],
    },
    lever("creditLossAvoided", `${i("deltaEcl")}*${b("share")}`),
    lever(
      "lossRatioImprovement",
      `${i("exposedPremiumInr")}*${i("lossRatioImprovement")}`,
    ),
    lever(
      "provisioningPrecision",
      `${b("capitalFreed")}*${i("costOfCapital")}`,
    ),
    lever(
      "reportingEfficiency",
      `${i("consultantSavedInr")}+${i("teamDaysSaved")}*${i("loadedDayCostInr")}`,
    ),
    lever("greenGrowth", `${i("greenAumPipelineInr")}*${i("netMargin")}`),
    {
      key: "benefit",
      cells: [
        "Annual benefit",
        f(`SUM(${b("creditLossAvoided")}:${b("greenGrowth")})`, "crore"),
        "B1 + B2 + B3 + B4 + B5",
      ],
    },
    {
      key: "run",
      cells: [
        "Annual run cost",
        f(
          `${i("cloudInr")}+${i("llmInr")}+${i("dataInr")}+${i("ongoingTeamMonthsPerYear")}*${i("loadedMonthlyCostInr")}`,
          "crore",
        ),
        "Cloud + LLM + data + team-months a year × loaded cost per team-month (§13.3)",
      ],
    },
    {
      key: "oneTime",
      cells: [
        "One-time cost",
        f(
          `${i("buildInr")}+${i("buildTeamMonths")}*${i("loadedMonthlyCostInr")}`,
          "crore",
        ),
        "Build + build team-months × loaded cost per team-month (§13.3)",
      ],
    },
    {
      key: "net",
      cells: [
        "Net annual benefit",
        f(`${b("benefit")}-${b("run")}`, "crore"),
        "Benefit − run cost",
      ],
    },
    {
      key: "payback",
      cells: [
        "Payback (months)",
        f(`IF(${b("net")}>0,12*${b("oneTime")}/${b("net")},"n/a")`, "decimal"),
        "12 × one-time cost ÷ net annual benefit; n/a when net ≤ 0 (§13.3)",
      ],
    },
    {
      key: "cost3",
      cells: [
        "3-year cost",
        f(`${b("oneTime")}+3*${b("run")}`, "crore"),
        "One-time cost + 3 × run cost",
      ],
    },
    {
      key: "roi",
      cells: [
        "3-year ROI",
        f(
          `IF(${b("cost3")}>0,(3*${b("benefit")}-${b("cost3")})/${b("cost3")},"n/a")`,
          "percent",
        ),
        "(3 × benefit − 3-year cost) ÷ 3-year cost; n/a when the cost is 0 (§13.3)",
      ],
    },
    ...[0, 1, 2, 3].map((y) => ({
      key: `cum${y}`,
      cells: [
        y === 0
          ? "Cumulative net, year 0 (build)"
          : `Cumulative net, year ${y}`,
        f(`-${b("oneTime")}+${y}*${b("net")}`, "crore"),
        `−one-time cost + ${y} × net annual benefit`,
      ] as SheetValue[],
    })),
  ];
}

export function buildBusinessCaseWorkbook(
  ctx: BusinessCaseExportContext,
): SheetTable[] {
  const inputs = inputLines(ctx);
  const i = addresses(SHEETS.inputs, "C", inputs);
  const calc = calculationLines(i);
  calc.forEach((l, n) => {
    if (CALC_ROWS[l.key as CalcKey] !== n + 2) {
      throw new Error(`Calculations row ${l.key} is not at its fixed row`);
    }
  });
  const c = (key: CalcKey) => `${SHEETS.calculations}!B${CALC_ROWS[key]}`;

  const summary: SheetValue[][] = [
    ["Case", f(i("case"), "text")],
    [
      "Climate credit cost: chronic annual ΔECL (₹ cr)",
      f(i("deltaEcl"), "crore"),
    ],
    ...BUSINESS_CASE_LEVERS.map((l): SheetValue[] => [
      `${BUSINESS_CASE_LEVER_LABELS[l].code} ${BUSINESS_CASE_LEVER_LABELS[l].label} (₹ cr a year)`,
      f(c(l), "crore"),
    ]),
    ["Annual benefit (₹ cr)", f(c("benefit"), "crore")],
    ["Annual run cost (₹ cr)", f(c("run"), "crore")],
    ["Net annual benefit (₹ cr)", f(c("net"), "crore")],
    ["One-time cost (₹ cr)", f(c("oneTime"), "crore")],
    ["Payback (months)", f(c("payback"), "decimal")],
    ["3-year ROI", f(c("roi"), "percent")],
    ["Cumulative net after 3 years (₹ cr)", f(c("cum3"), "crore")],
  ];

  const footer = [
    BUSINESS_CASE_TEXT.illustrative,
    `Data mode: ${DATA_MODE_LABELS[ctx.dataMode]}. Change a value on the Inputs sheet and the Calculations and Summary sheets follow.`,
    DISCLAIMER,
    exportStamp(ctx),
  ];

  return [
    {
      name: SHEETS.summary,
      columns: [col("Item", "text", 48), col("Value", "crore", 16)],
      rows: summary,
      footer,
    },
    {
      name: SHEETS.inputs,
      columns: [
        col("Group", "text", 26),
        col("Input", "text", 52),
        col("Value", "number", 16),
        col("Unit", "text", 30),
        col("Source", "text", 20),
      ],
      rows: inputs.map((l) => l.cells),
      footer,
    },
    {
      name: SHEETS.calculations,
      columns: [
        col("Step", "text", 36),
        col("Value", "crore", 16),
        col("How it is worked out (METHODOLOGY §13)", "text", 80),
      ],
      rows: calc.map((l) => l.cells),
      footer,
    },
  ];
}
