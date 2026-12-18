/**
 * Business case (PRD M13, METHODOLOGY §13, TESTING R-01 to R-07; ADR-068). Pure: rupees in,
 * rupees out (formatted at display). No React, DOM, fetch, clock or randomness.
 *
 * - Levers (§13.1): B1 credit loss avoided = ClimateCreditCost × PreventableShare;
 *   B2 = ExposedPremium × LossRatioImprovement; B3 = max(0, CurrentBlanketBuffer − ΔECL) ×
 *   CostOfCapital; B4 = ConsultantSpendSaved + TeamDaysSaved × LoadedDayCost;
 *   B5 = GreenAUMPipeline × NetMargin (off by default).
 * - ClimateCreditCost is always the engine's chronic annual ΔECL; B3 uses the same ΔECL.
 * - Backtest link (§13.1, A-30): PreventableShare × recall / referenceRecall, capped, and only
 *   for early-warning recall on the user's own DPD history. Otherwise the share is unchanged.
 * - Case multiplier (§13.2) scales each lever (benefits), never costs.
 * - Returns (§13.3): payback n/a (null) when NetAnnual ≤ 0; ROI n/a when the 3-year cost is 0.
 */
import {
  BACKTEST_RECALL_LINK,
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_LINK_TEXT,
  type BacktestFlagMethod,
} from "@/config";

export const BUSINESS_CASE_LEVERS = [
  "creditLossAvoided",
  "lossRatioImprovement",
  "provisioningPrecision",
  "reportingEfficiency",
  "greenGrowth",
] as const;
export type BusinessCaseLever = (typeof BUSINESS_CASE_LEVERS)[number];

export type BusinessCaseCase =
  keyof typeof BUSINESS_CASE_DEFAULTS.caseMultipliers;

/** A measured recall from the Backtest Lab, with where it came from (A-30). */
export type BacktestRecall = {
  /** Hit rate in [0, 1]; null when the backtest had no stressed district. */
  recall: number | null;
  method: BacktestFlagMethod;
  dataMode: "demo" | "your-data";
};

export type BusinessCaseInput = {
  case: BusinessCaseCase;
  levers: Readonly<Record<BusinessCaseLever, boolean>>;
  /** Engine chronic annual ΔECL for the selected scenario (B1 and B3). */
  climateCreditCostInr: number;
  preventableShare: number;
  exposedPremiumInr: number;
  lossRatioImprovement: number;
  currentBlanketBufferInr: number;
  costOfCapital: number;
  consultantSavedInr: number;
  teamDaysSaved: number;
  loadedDayCostInr: number;
  greenAumPipelineInr: number;
  netMargin: number;
  costs: {
    /** One-time build cost excluding internal team time. */
    buildInr: number;
    buildTeamMonths: number;
    /** Annual run: cloud, LLM, data. */
    cloudInr: number;
    llmInr: number;
    dataInr: number;
    ongoingTeamMonthsPerYear: number;
    loadedMonthlyCostInr: number;
  };
  /** The switch "use the measured hit rate"; off by default (PRD M13). */
  backtestLink?: { enabled: boolean; measured: BacktestRecall | null };
};

export type BacktestLinkStatus =
  | { status: "off" }
  | { status: "applied"; recall: number }
  | { status: "unavailable"; reason: string };

export type BusinessCaseResult = {
  multiplier: number;
  /** PreventableShare used for B1, after the backtest link (if applied). */
  preventableShare: number;
  link: BacktestLinkStatus;
  capitalFreedInr: number;
  /** Each lever after the case multiplier; 0 when switched off. */
  levers: Record<BusinessCaseLever, { enabled: boolean; inr: number }>;
  annualBenefitInr: number;
  annualRunCostInr: number;
  oneTimeCostInr: number;
  netAnnualInr: number;
  /** null: n/a (net annual benefit ≤ 0). */
  paybackMonths: number | null;
  /** 3-year ROI as a ratio (27.6 = 2,760%); null when the 3-year cost is 0. */
  roi3yr: number | null;
  /** Cumulative net position at the end of year 0 (build) to year 3. */
  cumulativeInr: [number, number, number, number];
};

function check(name: string, value: number, max = Infinity): void {
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(
      `${name} must be a finite number in [0, ${max === Infinity ? "∞" : max}], got ${value}`,
    );
  }
}

/**
 * Whether a measured recall may scale PreventableShare (§13.1, A-30), and the share to use.
 * Off unless the switch is on; unavailable (with the reason) for demo data, the chronic
 * method or a missing recall.
 */
export function linkPreventableShare(
  share: number,
  link: BusinessCaseInput["backtestLink"],
): { share: number; link: BacktestLinkStatus } {
  if (!link?.enabled) return { share, link: { status: "off" } };
  const m = link.measured;
  const reason =
    m === null
      ? BUSINESS_CASE_LINK_TEXT.noBacktest
      : m.dataMode !== BACKTEST_RECALL_LINK.dataMode
        ? BUSINESS_CASE_LINK_TEXT.demoData
        : m.method !== BACKTEST_RECALL_LINK.method
          ? BUSINESS_CASE_LINK_TEXT.chronicMethod
          : m.recall === null
            ? BUSINESS_CASE_LINK_TEXT.noRecall
            : null;
  if (reason !== null || m === null || m.recall === null) {
    return { share, link: { status: "unavailable", reason: reason! } };
  }
  check("recall", m.recall, 1);
  const adjusted = Math.min(
    BUSINESS_CASE_DEFAULTS.preventableShareCap,
    (share * m.recall) / BUSINESS_CASE_DEFAULTS.referenceRecall,
  );
  return { share: adjusted, link: { status: "applied", recall: m.recall } };
}

export function businessCase(input: BusinessCaseInput): BusinessCaseResult {
  const multiplier = BUSINESS_CASE_DEFAULTS.caseMultipliers[input.case];
  if (multiplier === undefined) {
    throw new RangeError(`unknown case "${String(input.case)}"`);
  }
  const amounts = {
    climateCreditCostInr: input.climateCreditCostInr,
    exposedPremiumInr: input.exposedPremiumInr,
    currentBlanketBufferInr: input.currentBlanketBufferInr,
    consultantSavedInr: input.consultantSavedInr,
    teamDaysSaved: input.teamDaysSaved,
    loadedDayCostInr: input.loadedDayCostInr,
    greenAumPipelineInr: input.greenAumPipelineInr,
    ...input.costs,
  };
  for (const [k, v] of Object.entries(amounts)) check(k, v);
  for (const k of [
    "preventableShare",
    "lossRatioImprovement",
    "costOfCapital",
    "netMargin",
  ] as const) {
    check(k, input[k], 1);
  }

  const { share, link } = linkPreventableShare(
    input.preventableShare,
    input.backtestLink,
  );
  const capitalFreedInr = Math.max(
    0,
    input.currentBlanketBufferInr - input.climateCreditCostInr,
  );
  const raw: Record<BusinessCaseLever, number> = {
    creditLossAvoided: input.climateCreditCostInr * share,
    lossRatioImprovement: input.exposedPremiumInr * input.lossRatioImprovement,
    provisioningPrecision: capitalFreedInr * input.costOfCapital,
    reportingEfficiency:
      input.consultantSavedInr + input.teamDaysSaved * input.loadedDayCostInr,
    greenGrowth: input.greenAumPipelineInr * input.netMargin,
  };
  const levers = Object.fromEntries(
    BUSINESS_CASE_LEVERS.map((l) => {
      const enabled = input.levers[l] === true;
      return [l, { enabled, inr: enabled ? raw[l] * multiplier : 0 }];
    }),
  ) as BusinessCaseResult["levers"];

  const annualBenefitInr = BUSINESS_CASE_LEVERS.reduce(
    (s, l) => s + levers[l].inr,
    0,
  );
  const c = input.costs;
  const annualRunCostInr =
    c.cloudInr +
    c.llmInr +
    c.dataInr +
    c.ongoingTeamMonthsPerYear * c.loadedMonthlyCostInr;
  const oneTimeCostInr =
    c.buildInr + c.buildTeamMonths * c.loadedMonthlyCostInr;
  const netAnnualInr = annualBenefitInr - annualRunCostInr;
  const paybackMonths =
    netAnnualInr > 0 ? (12 * oneTimeCostInr) / netAnnualInr : null;
  const cost3 = oneTimeCostInr + 3 * annualRunCostInr;
  const roi3yr = cost3 > 0 ? (3 * annualBenefitInr - cost3) / cost3 : null;
  const cumulativeInr = [0, 1, 2, 3].map(
    (y) => -oneTimeCostInr + y * netAnnualInr,
  ) as BusinessCaseResult["cumulativeInr"];

  return {
    multiplier,
    preventableShare: share,
    link,
    capitalFreedInr,
    levers,
    annualBenefitInr,
    annualRunCostInr,
    oneTimeCostInr,
    netAnnualInr,
    paybackMonths,
    roi3yr,
    cumulativeInr,
  };
}
