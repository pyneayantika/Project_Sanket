/**
 * Business Case view model (PRD M13, METHODOLOGY §13, ROADMAP 4.5.7; ADR-069). Pure: turns the
 * store's settings, the engine's chronic ΔECL and the Lab's last hit rate into the engine
 * input, and the result into rows and texts. Every number comes from `businessCase`.
 */
import {
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_FIELDS,
  BUSINESS_CASE_LEVER_LABELS,
  BUSINESS_CASE_TEXT,
  DATA_MODE_LABELS,
  RUPEES_PER_CRORE,
} from "@/config";
import type {
  BusinessCaseField,
  BusinessCaseFieldGroup,
  BusinessCaseFieldSpec,
} from "@/config";
import {
  BUSINESS_CASE_LEVERS,
  linkPreventableShare,
  type BusinessCaseInput,
  type BusinessCaseLever,
  type BusinessCaseResult,
} from "@/engine/business-case";
import { formatCrore, formatPercent } from "@/lib/format";
import type { BusinessCaseSettings, LabRecall } from "@/store/app-store";

export type FieldSource = "default" | "user";

export const FIELD_KEYS = Object.keys(
  BUSINESS_CASE_FIELDS,
) as BusinessCaseField[];

export const fieldSpec = (key: BusinessCaseField): BusinessCaseFieldSpec =>
  BUSINESS_CASE_FIELDS[key];

export const fieldsIn = (group: BusinessCaseFieldGroup): BusinessCaseField[] =>
  FIELD_KEYS.filter((k) => fieldSpec(k).group === group);

/** "default assumption" until the value differs from its starting value (PRD M13 source tag). */
export function fieldSource(
  settings: BusinessCaseSettings,
  key: BusinessCaseField,
): FieldSource {
  return settings.values[key] === fieldSpec(key).default ? "default" : "user";
}

const UNIT_SCALE = {
  crore: RUPEES_PER_CRORE,
  percent: 0.01,
  count: 1,
} as const;

/** Stored value → the number shown in the input (crore, percent or count). */
export function displayValue(key: BusinessCaseField, value: number): string {
  const v = value / UNIT_SCALE[fieldSpec(key).unit];
  // Twelve significant digits hide float noise (0.005 × 100 = 0.5, not 0.49999…).
  return String(Number(v.toPrecision(12)));
}

export const unitLabel = (key: BusinessCaseField): string =>
  ({ crore: "₹ cr", percent: "%", count: "" })[fieldSpec(key).unit];

export type ParsedField =
  { ok: true; value: number } | { ok: false; message: string };

/** Typed text → stored value, or why it cannot be used (0 to the field's limit). */
export function parseField(key: BusinessCaseField, text: string): ParsedField {
  const spec = fieldSpec(key);
  const scale = UNIT_SCALE[spec.unit];
  const max = Number((spec.max / scale).toPrecision(12));
  const trimmed = text.trim();
  const n = trimmed === "" ? Number.NaN : Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > max) {
    return {
      ok: false,
      message: `Enter a number from 0 to ${max.toLocaleString("en-IN")}.`,
    };
  }
  return { ok: true, value: Number((n * scale).toPrecision(15)) };
}

/** The engine input for the page's settings (§13). `deltaEclInr`: chronic annual ΔECL. */
export function businessCaseInput(
  settings: BusinessCaseSettings,
  deltaEclInr: number,
  labRecall: LabRecall | null,
): BusinessCaseInput {
  const v = settings.values;
  return {
    case: settings.case,
    levers: settings.levers,
    climateCreditCostInr: Math.max(0, deltaEclInr),
    preventableShare: v.preventableShare,
    exposedPremiumInr: v.exposedPremiumInr,
    lossRatioImprovement: v.lossRatioImprovement,
    currentBlanketBufferInr: v.currentBlanketBufferInr,
    costOfCapital: v.costOfCapital,
    consultantSavedInr: v.consultantSavedInr,
    teamDaysSaved: v.teamDaysSaved,
    loadedDayCostInr: v.loadedDayCostInr,
    greenAumPipelineInr: v.greenAumPipelineInr,
    netMargin: v.netMargin,
    costs: {
      buildInr: v.buildInr,
      buildTeamMonths: v.buildTeamMonths,
      cloudInr: v.cloudInr,
      llmInr: v.llmInr,
      dataInr: v.dataInr,
      ongoingTeamMonthsPerYear: v.ongoingTeamMonthsPerYear,
      loadedMonthlyCostInr: v.loadedMonthlyCostInr,
    },
    backtestLink: {
      enabled: settings.useBacktestRecall,
      measured: labRecall
        ? {
            recall: labRecall.recall,
            method: labRecall.method,
            dataMode: labRecall.dataMode,
          }
        : null,
    },
  };
}

export type LeverRow = {
  lever: BusinessCaseLever;
  code: string;
  label: string;
  formula: string;
  enabled: boolean;
  inr: number;
  /** Share of the annual benefit (0 when the benefit is 0). */
  share: number;
};

export function leverRows(result: BusinessCaseResult): LeverRow[] {
  return BUSINESS_CASE_LEVERS.map((lever) => {
    const l = result.levers[lever];
    return {
      lever,
      ...BUSINESS_CASE_LEVER_LABELS[lever],
      enabled: l.enabled,
      inr: l.inr,
      share: result.annualBenefitInr > 0 ? l.inr / result.annualBenefitInr : 0,
    };
  });
}

const NA = "n/a";
const grouped = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

export const paybackText = (months: number | null): string =>
  months === null
    ? NA
    : `${months.toLocaleString("en-IN", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} months`;

/** 3-year ROI as a percentage with Indian grouping: 27.636 → "2,763.6%". */
export const roiText = (roi: number | null): string =>
  roi === null ? NA : `${grouped.format(roi * 100)}%`;

export type Kpi = { label: string; value: string; note?: string };

export function kpis(result: BusinessCaseResult): Kpi[] {
  return [
    {
      label: "Annual benefit",
      value: formatCrore(result.annualBenefitInr),
      note: `${result.multiplier}× case multiplier on benefits`,
    },
    {
      label: "Net annual benefit",
      value: formatCrore(result.netAnnualInr),
      note: `after ${formatCrore(result.annualRunCostInr)} a year to run`,
    },
    {
      label: "Payback",
      value: paybackText(result.paybackMonths),
      note: `one-time cost ${formatCrore(result.oneTimeCostInr)}`,
    },
    {
      label: "3-year ROI",
      value: roiText(result.roi3yr),
      note: "3 years of benefit against one-time plus 3 years of run cost",
    },
  ];
}

export type RecallLinkView = {
  /** False: the switch is disabled and stays off (PRD M13). */
  available: boolean;
  /** On and available. */
  applied: boolean;
  /** Why it is unavailable, where the hit rate comes from, or how it changed the share. */
  text: string;
};

/** The recall switch (§13.1, A-30): available only for early-warning recall on your own DPD. */
export function recallLinkView(
  settings: BusinessCaseSettings,
  labRecall: LabRecall | null,
  result: BusinessCaseResult,
): RecallLinkView {
  const measured = labRecall
    ? {
        recall: labRecall.recall,
        method: labRecall.method,
        dataMode: labRecall.dataMode,
      }
    : null;
  const probe = linkPreventableShare(settings.values.preventableShare, {
    enabled: true,
    measured,
  }).link;
  if (probe.status === "unavailable") {
    return { available: false, applied: false, text: probe.reason };
  }
  const link = result.link;
  if (link.status !== "applied") {
    return {
      available: true,
      applied: false,
      text: BUSINESS_CASE_TEXT.recallFrom
        .replace("{recall}", formatPercent(labRecall!.recall!))
        .replace("{event}", labRecall!.eventLabel)
        .replace("{mode}", DATA_MODE_LABELS[labRecall!.dataMode]),
    };
  }
  return {
    available: true,
    applied: true,
    text: BUSINESS_CASE_TEXT.recallApplied
      .replace("{from}", formatPercent(settings.values.preventableShare))
      .replace("{recall}", formatPercent(link.recall))
      .replace(
        "{reference}",
        formatPercent(BUSINESS_CASE_DEFAULTS.referenceRecall),
      )
      .replace("{to}", formatPercent(result.preventableShare))
      .replace(
        "{cap}",
        formatPercent(BUSINESS_CASE_DEFAULTS.preventableShareCap),
      ),
  };
}
