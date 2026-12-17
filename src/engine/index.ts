/**
 * Engine entry point: `runEngine(input): output` per ARCHITECTURE.md §4. ROADMAP 2.7.
 * Pure: no React, DOM, fetch, Date.now or randomness (the caller passes `computedAt`).
 */
import type {
  EngineContext,
  DistrictHazard,
  Loan,
  Policy,
} from "@/data/schemas";
import type { AggregateResult } from "@/engine/aggregate";
import { DEFAULT_CREDIT_INPUTS } from "@/engine/credit";
import type { CreditInputs } from "@/engine/credit";
import type { Driver } from "@/engine/explain";
import type { EventSpec, HazardWeightInputs } from "@/engine/hazard";
import { DEFAULT_INSURANCE_INPUTS } from "@/engine/insurance";
import type { InsuranceInputs } from "@/engine/insurance";

export const ENGINE_MODULES = [
  "hazard",
  "credit",
  "insurance",
  "aggregate",
  "event",
  "alerts",
  "explain",
] as const;

/** Every editable coefficient (Assumptions Panel, M8): β, γ, caps, damage ratios, frequencies. */
export type EngineAssumptions = {
  credit: CreditInputs;
  insurance: InsuranceInputs;
};

export const DEFAULT_ENGINE_ASSUMPTIONS: EngineAssumptions = {
  credit: DEFAULT_CREDIT_INPUTS,
  insurance: DEFAULT_INSURANCE_INPUTS,
};

export type EngineInput = {
  hazard: readonly DistrictHazard[];
  loans: readonly Loan[];
  policies: readonly Policy[];
  /** Defaults merged with user overrides; omitted means the defaults. */
  assumptions?: EngineAssumptions;
  /** `event` is required in event mode (§6.1). */
  context: EngineContext & { event?: EventSpec };
  /** Stamped on the output; the caller supplies the time so the engine stays pure. */
  meta: { dataVersion: string; computedAt: string };
};

/** Rows whose district is not in the hazard file: left out of every total and reported (ARCHITECTURE §5). */
export type Excluded = {
  rows: number;
  exposure: number;
  /** District codes, sorted. */
  districts: string[];
};

export type EngineOutput = AggregateResult & {
  /** District drivers: contributions to the climate risk score (A-25), never rupees. */
  explain: Record<string, Driver[]>;
  excluded: Excluded;
  meta: {
    methodologyVersion: string;
    dataVersion: string;
    customAssumptions: boolean;
    computedAt: string;
    mode: EngineContext["mode"];
    horizon: EngineContext["horizon"];
    scenario: EngineContext["scenario"];
    /** Claims and AAL are illustrative, not a catastrophe model (METHODOLOGY §6.6). */
    illustrativeClaims: true;
  };
};

/** Composite weights for every segment from the credit and insurance assumptions (§3.4, A-21). */
export function hazardWeightInputs(a: EngineAssumptions): HazardWeightInputs {
  return { beta: a.credit.beta, damageRatios: a.insurance.damageRatios };
}

/** True when any assumption differs from the defaults (stamps "custom assumptions", RULES §7). */
export function isCustomAssumptions(a: EngineAssumptions): boolean {
  return !deepEqual(a, DEFAULT_ENGINE_ASSUMPTIONS);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null
  ) {
    return false;
  }
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return ka.every((k) =>
    deepEqual(
      (a as Record<string, unknown>)[k],
      (b as Record<string, unknown>)[k],
    ),
  );
}
