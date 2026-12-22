/**
 * Scenario Explorer logic (PRD M6, ROADMAP 5.1, ADR-075): the scenario × horizon matrix, the
 * district change between baseline and a chosen scenario, the biggest movers and the A-20
 * heat check. Every number comes from the engine (METHODOLOGY §4, §6.5) or the hazard file;
 * this module only picks, compares and orders. Pure: no React, no store.
 */
import {
  PERILS,
  SCENARIO_EXPLORER,
  SCENARIOS,
  type ChangeBinKey,
  type Horizon,
  type Peril,
  type Scenario,
} from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineInput, EngineOutput } from "@/engine";
import { districtPerilScores, type RagBand } from "@/engine/hazard";

export type FutureHorizon = Exclude<Horizon, "baseline">;
export type ScenarioPoint = { horizon: Horizon; scenario: Scenario };
export type FuturePoint = { horizon: FutureHorizon; scenario: Scenario };

export const FUTURE_HORIZONS: readonly FutureHorizon[] = ["2030", "2050"];

/** At baseline the engine reads observed climatology whatever the scenario (§2). */
export const BASELINE_POINT: ScenarioPoint = {
  horizon: "baseline",
  scenario: SCENARIO_EXPLORER.defaultCompare.scenario,
};

/** Baseline first, then 2030 and 2050 under each scenario: 7 runs. */
export function matrixPoints(): ScenarioPoint[] {
  return [
    BASELINE_POINT,
    ...SCENARIOS.flatMap((scenario) =>
      FUTURE_HORIZONS.map((horizon) => ({ horizon, scenario })),
    ),
  ];
}

/** One chronic engine input per matrix point, on the page's portfolio and assumptions. */
export function matrixInputs(base: EngineInput): EngineInput[] {
  return matrixPoints().map(({ horizon, scenario }) => ({
    ...base,
    context: { mode: "chronic", horizon, scenario },
  }));
}

export type DistrictScore = { score: number | null; exposure: number };

/** What the page keeps of one run: the group figures and each district's group score. */
export type ScenarioSummary = ScenarioPoint & {
  loss: number;
  deltaEcl: number;
  insuranceLoss: number;
  ewcrs: number | null;
  band: RagBand | null;
  districts: Map<string, DistrictScore>;
};

export function summarise(
  output: EngineOutput,
  point: ScenarioPoint,
): ScenarioSummary {
  const { group } = output;
  return {
    ...point,
    loss: group.loss,
    deltaEcl: group.deltaEcl,
    insuranceLoss: group.insuranceLoss,
    ewcrs: group.ewcrs,
    band: group.band,
    districts: new Map(
      output.byDistrict.map((d) => [
        d.district_code,
        { score: d.ewcrs, exposure: d.exposure },
      ]),
    ),
  };
}

/** Outputs in `matrixPoints()` order → one summary each. */
export function summariseAll(outputs: readonly EngineOutput[]) {
  const points = matrixPoints();
  if (outputs.length !== points.length)
    throw new RangeError(
      `expected ${points.length} runs, got ${outputs.length}`,
    );
  return outputs.map((o, i) => summarise(o, points[i]));
}

export const samePoint = (a: ScenarioPoint, b: ScenarioPoint) =>
  a.horizon === b.horizon &&
  (a.horizon === "baseline" || a.scenario === b.scenario);

export function findSummary(
  summaries: readonly ScenarioSummary[],
  point: ScenarioPoint,
): ScenarioSummary {
  const s = summaries.find((x) => samePoint(x, point));
  if (!s) throw new RangeError(`no run for ${point.horizon} ${point.scenario}`);
  return s;
}

export type MatrixCell = ScenarioSummary & {
  /** Group loss minus the baseline group loss (rupees). */
  lossChange: number;
  /** EWCRS minus the baseline EWCRS (score points); null when either is unscored. */
  ewcrsChange: number | null;
};

export type ScenarioMatrix = {
  baseline: ScenarioSummary;
  rows: { scenario: Scenario; cells: Record<FutureHorizon, MatrixCell> }[];
};

export function scenarioMatrix(
  summaries: readonly ScenarioSummary[],
): ScenarioMatrix {
  const baseline = findSummary(summaries, BASELINE_POINT);
  const cell = (point: ScenarioPoint): MatrixCell => {
    const s = findSummary(summaries, point);
    return {
      ...s,
      lossChange: s.loss - baseline.loss,
      ewcrsChange:
        s.ewcrs === null || baseline.ewcrs === null
          ? null
          : s.ewcrs - baseline.ewcrs,
    };
  };
  return {
    baseline,
    rows: SCENARIOS.map((scenario) => ({
      scenario,
      cells: {
        "2030": cell({ horizon: "2030", scenario }),
        "2050": cell({ horizon: "2050", scenario }),
      },
    })),
  };
}

export type DistrictChange = {
  code: string;
  baseline: number;
  selected: number;
  /** Selected minus baseline group district score (score points). */
  change: number;
  exposure: number;
};

/** Districts with a group score in both runs (A-23), keyed by code. */
export function districtChanges(
  baseline: ScenarioSummary,
  selected: ScenarioSummary,
): Map<string, DistrictChange> {
  const out = new Map<string, DistrictChange>();
  for (const [code, sel] of selected.districts) {
    const base = baseline.districts.get(code);
    if (sel.score === null || base?.score == null) continue;
    out.set(code, {
      code,
      baseline: base.score,
      selected: sel.score,
      change: sel.score - base.score,
      exposure: sel.exposure,
    });
  }
  return out;
}

/** The change-layer bin for a change in score points (config bins, lowest first). */
export function changeBin(change: number): ChangeBinKey {
  for (const bin of SCENARIO_EXPLORER.changeBins)
    if (bin.below === null || change < bin.below) return bin.key;
  /* c8 ignore next */
  throw new Error("unreachable: the last change bin has no bound");
}

/** The colour of a change bin; on the dark map "little change" is darker (ADR-088). */
export function binColour(key: ChangeBinKey, dark = false): string {
  if (dark && key === "flat") return SCENARIO_EXPLORER.dark.flat;
  return SCENARIO_EXPLORER.changeBins.find((b) => b.key === key)!.colour;
}

export function changeColour(
  changes: ReadonlyMap<string, DistrictChange>,
  code: string | null,
  dark = false,
): string {
  const c = code ? changes.get(code) : undefined;
  if (!c)
    return dark
      ? SCENARIO_EXPLORER.dark.noExposure
      : SCENARIO_EXPLORER.noExposureColour;
  return binColour(changeBin(c.change), dark);
}

export type PerilChange = { peril: Peril; change: number };

export type Mover = DistrictChange & {
  name: string;
  state: string;
  /** The peril whose hazard score rose most (null when no peril has data in both). */
  driver: PerilChange | null;
};

/** The peril whose hazard score rises most from baseline to `point` (hazard file). */
export function perilDriver(
  district: DistrictHazard,
  point: FuturePoint,
): PerilChange | null {
  const base = districtPerilScores(district, "baseline", point.scenario);
  const sel = districtPerilScores(district, point.horizon, point.scenario);
  let best: PerilChange | null = null;
  for (const peril of PERILS) {
    const b = base[peril];
    const s = sel[peril];
    if (b == null || s == null) continue;
    const change = s - b;
    if (best === null || change > best.change) best = { peril, change };
  }
  return best;
}

/** The `n` districts whose group score rises most; ties by district code. */
export function biggestMovers(
  changes: ReadonlyMap<string, DistrictChange>,
  hazard: readonly DistrictHazard[],
  point: FuturePoint,
  n: number = SCENARIO_EXPLORER.moversCount,
): Mover[] {
  const byCode = new Map(hazard.map((d) => [d.district_code, d]));
  return [...changes.values()]
    .sort((a, b) => b.change - a.change || a.code.localeCompare(b.code))
    .slice(0, n)
    .map((c) => {
      const d = byCode.get(c.code);
      return {
        ...c,
        name: d?.district_name ?? c.code,
        state: d?.state_name ?? "",
        driver: d ? perilDriver(d, point) : null,
      };
    });
}

export type HeatInversion = {
  /** Districts where the 2050 heat score is lower under hothouse than orderly (A-20). */
  count: number;
  /** Largest gap, in score points. */
  maxPoints: number;
  /** States with such districts, most first, then by name. */
  states: { state: string; count: number }[];
};

/** The A-20 check, computed from the hazard file rather than typed in. */
export function heatInversion(
  hazard: readonly DistrictHazard[],
): HeatInversion {
  let count = 0;
  let maxPoints = 0;
  const states = new Map<string, number>();
  for (const d of hazard) {
    const orderly = districtPerilScores(d, "2050", "orderly").heat;
    const hothouse = districtPerilScores(d, "2050", "hothouse").heat;
    if (orderly == null || hothouse == null || hothouse >= orderly) continue;
    count++;
    maxPoints = Math.max(maxPoints, orderly - hothouse);
    states.set(d.state_name, (states.get(d.state_name) ?? 0) + 1);
  }
  return {
    count,
    maxPoints,
    states: [...states]
      .map(([state, n]) => ({ state, count: n }))
      .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state)),
  };
}
