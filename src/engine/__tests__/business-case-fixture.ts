/** METHODOLOGY §13.4 worked example as a business-case input (rupees). Shared by the R tests. */
import { BUSINESS_CASE_DEFAULTS, BUSINESS_CASE_EXAMPLE } from "@/config";
import type { BusinessCaseInput } from "@/engine/business-case";

const E = BUSINESS_CASE_EXAMPLE;

/** §13.4: OneTimeCost 0.5 cr and AnnualRunCost 0.2 cr, with no team time. */
export function exampleInput(
  over: Partial<BusinessCaseInput> = {},
): BusinessCaseInput {
  return {
    case: "base",
    levers: { ...BUSINESS_CASE_DEFAULTS.leversEnabled },
    climateCreditCostInr: E.climateCreditCostInr,
    preventableShare: BUSINESS_CASE_DEFAULTS.preventableShare,
    exposedPremiumInr: E.exposedPremiumInr,
    lossRatioImprovement: BUSINESS_CASE_DEFAULTS.lossRatioImprovement,
    currentBlanketBufferInr: E.currentBlanketBufferInr,
    costOfCapital: BUSINESS_CASE_DEFAULTS.costOfCapital,
    consultantSavedInr: E.consultantSavedInr,
    teamDaysSaved: E.teamDaysSaved,
    loadedDayCostInr: E.loadedDayCostInr,
    greenAumPipelineInr: 0,
    netMargin: 0,
    costs: {
      buildInr: E.oneTimeCostInr,
      buildTeamMonths: 0,
      cloudInr: E.annualRunCostInr,
      llmInr: 0,
      dataInr: 0,
      ongoingTeamMonthsPerYear: 0,
      loadedMonthlyCostInr: 0,
    },
    ...over,
  };
}
