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
import { METHODOLOGY_VERSION } from "@/config";
import type { EntityCode } from "@/config";
import { aggregate } from "@/engine/aggregate";
import type { AggregateResult, ExposureResult } from "@/engine/aggregate";
import { creditLoss, DEFAULT_CREDIT_INPUTS } from "@/engine/credit";
import type { CreditInputs } from "@/engine/credit";
import { explainByDistrict, perilContributions } from "@/engine/explain";
import type { Driver, ExplainRow, Explanation } from "@/engine/explain";
import {
  compositeScore,
  districtPerilScores,
  eventPerilScores,
  indexHazard,
  segmentHazardWeights,
} from "@/engine/hazard";
import type {
  EventSpec,
  HazardWeightInputs,
  PerilScores,
} from "@/engine/hazard";
import {
  annualExpectedLoss,
  DEFAULT_INSURANCE_INPUTS,
  eventClaims,
} from "@/engine/insurance";
import type { InsuranceInputs } from "@/engine/insurance";

export const ENGINE_MODULES = [
  "hazard",
  "credit",
  "insurance",
  "aggregate",
  "event",
  "alerts",
  "explain",
  "backtest",
  "business-case",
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
  /** The same per entity, over that entity's rows only (entity scorecards, PRD M3). */
  explainByEntity: Partial<Record<EntityCode, Record<string, Driver[]>>>;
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

export type ScoredPortfolio = {
  rows: ExposureResult[];
  explainRows: ExplainRow[];
  excluded: Excluded;
};

/**
 * Scores every loan and policy (§6.1–6.4). Chronic mode: losses from the chronic hazard for the
 * context's horizon and scenario (ΔECL, AAL). Event mode: losses from the event footprint (ΔECL
 * with event h_p, event claims). In both modes the row's score and drivers are chronic (A-26).
 * Rows whose district is not in the hazard file are excluded and counted.
 */
export function scoreExposures(
  input: Pick<
    EngineInput,
    "hazard" | "loans" | "policies" | "assumptions" | "context"
  >,
): ScoredPortfolio {
  const assumptions = input.assumptions ?? DEFAULT_ENGINE_ASSUMPTIONS;
  const { mode, horizon, scenario, event } = input.context;
  if (mode === "event" && !event) {
    throw new RangeError(
      "event mode needs an event (peril, intensity, footprint)",
    );
  }
  const hazard = indexHazard(input.hazard);
  const weightInputs = hazardWeightInputs(assumptions);
  const chronic = new Map<string, PerilScores>();
  const explained = new Map<string, Explanation>();
  const chronicScores = (code: string): PerilScores | undefined => {
    let scores = chronic.get(code);
    if (!scores) {
      const district = hazard.get(code);
      if (!district) return undefined;
      scores = districtPerilScores(district, horizon, scenario);
      chronic.set(code, scores);
    }
    return scores;
  };
  // Baseline score of each district and segment, for climate-shifted exposure (§6.6).
  const atBaseline = horizon === "baseline";
  const baselineCrs = new Map<string, number | null>();
  const crsBaseline = (code: string, segment: ExposureResult["segment"]) => {
    const key = `${code}|${segment}`;
    let crs = baselineCrs.get(key);
    if (crs === undefined) {
      const district = hazard.get(code)!;
      crs = compositeScore(
        districtPerilScores(district, "baseline", scenario),
        segmentHazardWeights(segment, weightInputs),
      ).score;
      baselineCrs.set(key, crs);
    }
    return crs;
  };
  const baselineField = (code: string, segment: ExposureResult["segment"]) =>
    atBaseline ? {} : { crsBaseline: crsBaseline(code, segment) };
  const explain = (
    code: string,
    segment: ExposureResult["segment"],
    scores: PerilScores,
  ) => {
    const key = `${code}|${segment}`;
    let e = explained.get(key);
    if (!e) {
      e = perilContributions(
        scores,
        segmentHazardWeights(segment, weightInputs),
      );
      explained.set(key, e);
    }
    return e;
  };

  const rows: ExposureResult[] = [];
  const explainRows: ExplainRow[] = [];
  const excludedDistricts = new Set<string>();
  let excludedRows = 0;
  let excludedExposure = 0;
  const exclude = (code: string, exposure: number) => {
    excludedRows += 1;
    excludedExposure += exposure;
    excludedDistricts.add(code);
  };
  const push = (row: ExposureResult, explanation: Explanation) => {
    rows.push(row);
    explainRows.push({
      district_code: row.district_code,
      exposure: row.exposure,
      explanation,
    });
  };

  for (const loan of input.loans) {
    const scores = chronicScores(loan.district_code);
    if (!scores) {
      exclude(loan.district_code, loan.ead_inr);
      continue;
    }
    const explanation = explain(loan.district_code, loan.segment, scores);
    const lossScores =
      mode === "event" ? eventPerilScores(loan.district_code, event!) : scores;
    const r = creditLoss(loan, lossScores, assumptions.credit);
    push(
      {
        entity: loan.entity,
        segment: loan.segment,
        district_code: loan.district_code,
        exposure: loan.ead_inr,
        crs: explanation.score,
        ...baselineField(loan.district_code, loan.segment),
        eclBase: r.eclBase,
        eclClimate: r.eclClimate,
        deltaEcl: r.deltaEcl,
        insuranceLoss: 0,
        partial: explanation.partial || r.partial,
        credit: {
          pdBase: loan.pd_base,
          pdClimate: r.pdClimate,
          lgdBase: loan.lgd_base,
          lgdClimate: r.lgdClimate,
        },
      },
      explanation,
    );
  }

  for (const policy of input.policies) {
    const scores = chronicScores(policy.district_code);
    if (!scores) {
      exclude(policy.district_code, policy.sum_insured_inr);
      continue;
    }
    const explanation = explain(policy.district_code, policy.segment, scores);
    let loss: number;
    let partial = explanation.partial;
    if (mode === "event") {
      loss = eventClaims(policy, event!, assumptions.insurance).claims;
    } else {
      const aal = annualExpectedLoss(policy, scores, assumptions.insurance);
      loss = aal.aal;
      partial ||= aal.partial;
    }
    push(
      {
        entity: policy.entity,
        segment: policy.segment,
        district_code: policy.district_code,
        exposure: policy.sum_insured_inr,
        crs: explanation.score,
        ...baselineField(policy.district_code, policy.segment),
        eclBase: 0,
        eclClimate: 0,
        deltaEcl: 0,
        insuranceLoss: loss,
        partial,
      },
      explanation,
    );
  }

  return {
    rows,
    explainRows,
    excluded: {
      rows: excludedRows,
      exposure: excludedExposure,
      districts: [...excludedDistricts].sort(),
    },
  };
}

/**
 * Runs the engine (ARCHITECTURE §4): scores every row, rolls up by district, segment, entity and
 * group (§6.5), explains each district's score (A-25) and stamps the methodology version, data
 * version, assumptions state and context. Pure: same input, same output.
 */
export function runEngine(input: EngineInput): EngineOutput {
  const assumptions = input.assumptions ?? DEFAULT_ENGINE_ASSUMPTIONS;
  const scored = scoreExposures({ ...input, assumptions });
  const { mode, horizon, scenario } = input.context;
  return {
    ...aggregate(scored.rows),
    explain: explainByDistrict(scored.explainRows),
    explainByEntity: explainEntities(scored),
    excluded: scored.excluded,
    meta: {
      methodologyVersion: METHODOLOGY_VERSION,
      dataVersion: input.meta.dataVersion,
      customAssumptions: isCustomAssumptions(assumptions),
      computedAt: input.meta.computedAt,
      mode,
      horizon,
      scenario,
      illustrativeClaims: true,
    },
  };
}

/** District drivers per entity: `explainRows[i]` belongs to `rows[i]` (A-25). */
function explainEntities(
  scored: ScoredPortfolio,
): EngineOutput["explainByEntity"] {
  const byEntity = new Map<EntityCode, ExplainRow[]>();
  scored.rows.forEach((r, i) => {
    const list = byEntity.get(r.entity);
    const row = scored.explainRows[i]!;
    if (list) list.push(row);
    else byEntity.set(r.entity, [row]);
  });
  const out: EngineOutput["explainByEntity"] = {};
  for (const entity of [...byEntity.keys()].sort()) {
    out[entity] = explainByDistrict(byEntity.get(entity)!);
  }
  return out;
}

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
