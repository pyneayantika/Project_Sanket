/**
 * Business Case page settings (PRD M13, METHODOLOGY §13, ROADMAP 4.5.7; ADR-069): lever and
 * case labels, the editable fields with their units and limits, their starting values, the
 * source tags and chart colours. Rupees and decimal rates (RULES §4); the page shows crore
 * and percent.
 *
 * Starting values (PO, 2026-12-18): METHODOLOGY doesn't set defaults for the user inputs, so the
 * page opens on the §13.4 worked example (`BUSINESS_CASE_EXAMPLE`), tagged "default
 * assumption". Exposed premium is a user input (§13.1); there is no premium in the data.
 */
import { BUSINESS_CASE_DEFAULTS, BUSINESS_CASE_EXAMPLE } from "./coefficients";

const E = BUSINESS_CASE_EXAMPLE;

export const BUSINESS_CASE_LEVER_LABELS = {
  creditLossAvoided: {
    code: "B1",
    label: "Credit loss avoided",
    formula: "Climate credit cost (engine ΔECL) × preventable share",
  },
  lossRatioImprovement: {
    code: "B2",
    label: "Loss ratio improvement",
    formula: "Exposed premium × loss ratio improvement",
  },
  provisioningPrecision: {
    code: "B3",
    label: "Provisioning precision",
    formula: "max(0, current blanket buffer − engine ΔECL) × cost of capital",
  },
  reportingEfficiency: {
    code: "B4",
    label: "Reporting efficiency",
    formula: "Consultant spend saved + team-days saved × loaded day cost",
  },
  greenGrowth: {
    code: "B5",
    label: "Green growth",
    formula: "Green AUM pipeline × net margin",
  },
} as const;

export const BUSINESS_CASE_CASE_LABELS = {
  conservative: "Conservative",
  base: "Base",
  optimistic: "Optimistic",
} as const;

export type BusinessCaseFieldUnit = "crore" | "percent" | "count";

/** Where a field sits on the page: under a lever, or in one-time or annual costs. */
export type BusinessCaseFieldGroup =
  keyof typeof BUSINESS_CASE_LEVER_LABELS | "oneTime" | "annualRun";

export type BusinessCaseFieldSpec = {
  label: string;
  unit: BusinessCaseFieldUnit;
  group: BusinessCaseFieldGroup;
  /** Starting value: rupees, decimal rate or count. */
  default: number;
  /** Upper limit in the stored unit (rupees, decimal rate, count). */
  max: number;
};

const CRORE_MAX = 1_000_000 * 10_000_000; // ₹10 lakh crore
const COUNT_MAX = 100_000;

/** Every editable input, in page order. Keys match `BusinessCaseInput` (costs flattened). */
export const BUSINESS_CASE_FIELDS = {
  preventableShare: {
    label: "Preventable share",
    unit: "percent",
    group: "creditLossAvoided",
    default: BUSINESS_CASE_DEFAULTS.preventableShare,
    max: 1,
  },
  exposedPremiumInr: {
    label: "Exposed premium",
    unit: "crore",
    group: "lossRatioImprovement",
    default: E.exposedPremiumInr,
    max: CRORE_MAX,
  },
  lossRatioImprovement: {
    label: "Loss ratio improvement",
    unit: "percent",
    group: "lossRatioImprovement",
    default: BUSINESS_CASE_DEFAULTS.lossRatioImprovement,
    max: 1,
  },
  currentBlanketBufferInr: {
    label: "Current blanket buffer",
    unit: "crore",
    group: "provisioningPrecision",
    default: E.currentBlanketBufferInr,
    max: CRORE_MAX,
  },
  costOfCapital: {
    label: "Cost of capital",
    unit: "percent",
    group: "provisioningPrecision",
    default: BUSINESS_CASE_DEFAULTS.costOfCapital,
    max: 1,
  },
  consultantSavedInr: {
    label: "Consultant spend saved",
    unit: "crore",
    group: "reportingEfficiency",
    default: E.consultantSavedInr,
    max: CRORE_MAX,
  },
  teamDaysSaved: {
    label: "Team-days saved",
    unit: "count",
    group: "reportingEfficiency",
    default: E.teamDaysSaved,
    max: COUNT_MAX,
  },
  loadedDayCostInr: {
    label: "Loaded cost per day",
    unit: "crore",
    group: "reportingEfficiency",
    default: E.loadedDayCostInr,
    max: CRORE_MAX,
  },
  greenAumPipelineInr: {
    label: "Green AUM pipeline",
    unit: "crore",
    group: "greenGrowth",
    default: 0,
    max: CRORE_MAX,
  },
  netMargin: {
    label: "Net margin",
    unit: "percent",
    group: "greenGrowth",
    default: 0,
    max: 1,
  },
  buildInr: {
    label: "Build cost",
    unit: "crore",
    group: "oneTime",
    default: E.oneTimeCostInr,
    max: CRORE_MAX,
  },
  buildTeamMonths: {
    label: "Internal build team-months",
    unit: "count",
    group: "oneTime",
    default: 0,
    max: COUNT_MAX,
  },
  cloudInr: {
    label: "Cloud per year",
    unit: "crore",
    group: "annualRun",
    default: E.annualRunCostInr,
    max: CRORE_MAX,
  },
  llmInr: {
    label: "LLM per year",
    unit: "crore",
    group: "annualRun",
    default: 0,
    max: CRORE_MAX,
  },
  dataInr: {
    label: "Data per year",
    unit: "crore",
    group: "annualRun",
    default: 0,
    max: CRORE_MAX,
  },
  ongoingTeamMonthsPerYear: {
    label: "Internal team-months per year",
    unit: "count",
    group: "annualRun",
    default: 0,
    max: COUNT_MAX,
  },
  loadedMonthlyCostInr: {
    label: "Loaded cost per team-month",
    unit: "crore",
    group: "annualRun",
    default: 0,
    max: CRORE_MAX,
  },
} as const satisfies Record<string, BusinessCaseFieldSpec>;

export type BusinessCaseField = keyof typeof BUSINESS_CASE_FIELDS;

/** Source tag on every input (PRD M13). */
export const BUSINESS_CASE_SOURCE_LABELS = {
  engine: "from engine",
  default: "default assumption",
  user: "user input",
} as const;

/** Okabe–Ito colours, one per lever; cumulative bars below / above zero. */
export const BUSINESS_CASE_COLOURS = {
  creditLossAvoided: "#0072B2",
  lossRatioImprovement: "#CC79A7",
  provisioningPrecision: "#009E73",
  reportingEfficiency: "#E69F00",
  greenGrowth: "#56B4E9",
  negative: "#D55E00",
  positive: "#0072B2",
} as const;

export const BUSINESS_CASE_TEXT = {
  illustrative:
    "Illustrative: the inputs that are not from the engine start on the METHODOLOGY 13.4 worked example. Replace them with your own figures.",
  recallSwitch: "Use the Backtest Lab's measured hit rate",
  recallFrom:
    "Early-warning hit rate {recall} from the Lab's last run ({event}, {mode}).",
  recallApplied:
    "Preventable share {from} × hit rate {recall} ÷ {reference} = {to} (capped at {cap}).",
} as const;
