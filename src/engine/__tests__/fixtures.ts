/** Shared engine test fixtures: hazard records, loans and policies. Synthetic only. */
import type { DistrictHazard, Loan, Policy } from "@/data/schemas";

export type Set3 = {
  heat: number | null;
  rain: number | null;
  cyclone: number | null;
};

/** A hazard record: `base` at baseline, `future` for every 2030 / 2050 scenario. */
export const districtHazard = (
  code: string,
  base: Set3,
  future: Set3 = base,
): DistrictHazard => ({
  district_code: code,
  district_name: `District ${code}`,
  state_name: "Test State",
  centroid: [80, 20],
  scores: {
    baseline: { observed: base },
    "2030": { orderly: future, delayed: future, hothouse: future },
    "2050": { orderly: future, delayed: future, hothouse: future },
  },
  raw: {
    heat: { baseline: 1, unit: "days/year" },
    rain: { baseline: 1, unit: "days/year" },
    cyclone: { baseline: 0.1, unit: "tracks/year" },
  },
  confidence: "high",
  inherited_from: null,
  on_lgd_master: true,
  exceeds_baseline: { heat: false, rain: false, cyclone: false },
  partial_hazard:
    base.rain === null || base.heat === null || base.cyclone === null,
  excluded_perils: {},
});

export const loan = (over: Partial<Loan> = {}): Loan => ({
  loan_id: "L1",
  entity: "NBFC",
  segment: "NBFC_MSME",
  district_code: "101",
  ead_inr: 1e7,
  pd_base: 0.05,
  lgd_base: 0.45,
  secured: false,
  collateral_insured: false,
  ...over,
});

export const policy = (over: Partial<Policy> = {}): Policy => ({
  policy_id: "P1",
  entity: "GI",
  segment: "GI_PROPERTY",
  district_code: "101",
  sum_insured_inr: 5e7,
  ...over,
});
