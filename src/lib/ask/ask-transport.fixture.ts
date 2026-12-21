/** Demo-scale Ask context for size tests (ADR-081). Synthetic only. */
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import type { Loan, Policy } from "@/data/schemas";

/** As many districts as the shipped hazard file. */
export const DEMO_SCALE_DISTRICTS = 792;

const LENDING: Array<Pick<Loan, "entity" | "segment" | "secured">> = [
  { entity: "NBFC", segment: "NBFC_MSME", secured: true },
  { entity: "NBFC", segment: "NBFC_2W", secured: false },
  { entity: "NBFC", segment: "NBFC_CONSUMER", secured: false },
  { entity: "HFC", segment: "HFC_HOME", secured: true },
];
const INSURANCE: Array<Pick<Policy, "entity" | "segment">> = [
  { entity: "GI", segment: "GI_MOTOR" },
  { entity: "GI", segment: "GI_PROPERTY" },
];

/**
 * Every segment in every district: the largest the district tables can get, whatever
 * the number of portfolio rows. Scores and amounts vary so gzip is not flattered.
 */
export function demoScaleAskContext(
  horizon: "baseline" | "2030" | "2050" = "2030",
  scenario: "orderly" | "delayed" | "hothouse" = "hothouse",
): AggregatesQueryContext {
  const hazard = Array.from({ length: DEMO_SCALE_DISTRICTS }, (_, i) => {
    const s = (k: number) => Math.round((((i * k) % 997) / 9.97) * 1e4) / 1e4;
    return districtHazard(
      String(i + 1),
      { heat: s(31), rain: s(17), cyclone: s(7) },
      { heat: s(37), rain: s(19), cyclone: s(11) },
    );
  });
  const loans: Loan[] = [];
  const policies: Policy[] = [];
  hazard.forEach((h, i) => {
    LENDING.forEach((l, j) =>
      loans.push(
        loan({
          ...l,
          loan_id: `L${i}-${j}`,
          district_code: h.district_code,
          ead_inr: 1e6 + ((i * 7919 + j * 104729) % 9_000_000),
          pd_base: 0.01 + ((i + j) % 37) / 1000,
          lgd_base: 0.3 + ((i * 3 + j) % 29) / 100,
        }),
      ),
    );
    INSURANCE.forEach((p, j) =>
      policies.push(
        policy({
          ...p,
          policy_id: `P${i}-${j}`,
          district_code: h.district_code,
          sum_insured_inr: 2e6 + ((i * 6007 + j * 7) % 40_000_000),
        }),
      ),
    );
  });
  const engine = runEngine({
    hazard,
    loans,
    policies,
    context: { mode: "chronic", horizon, scenario },
    meta: { dataVersion: "test", computedAt: "2026-01-01T00:00:00.000Z" },
  });
  return { engine, hazard };
}
