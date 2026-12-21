import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import type { AppState } from "@/store/app-store";
import { selectOutput } from "@/store/app-store";
import type { DistrictHazard } from "@/data/schemas";

/** Significant digits kept for non-integer numbers sent to `/api/ask` (ADR-081). */
export const ASK_NUMBER_SIGNIFICANT_DIGITS = 7;

/** Package engine aggregates for `/api/ask` (district / segment summaries only). */
export function aggregatesContextFromStore(
  state: AppState,
  extras?: Omit<AggregatesQueryContext, "engine">,
): AggregatesQueryContext | null {
  const engine = selectOutput(state);
  if (!engine || !state.hazard) return null;
  return {
    engine,
    hazard: state.hazard,
    event: extras?.event ?? null,
    backtest: extras?.backtest ?? null,
    businessCase: extras?.businessCase ?? null,
  };
}

/** Hazard row reduced to what the Ask tools read, for the run's horizon and scenario. */
function slimHazardRow(
  h: DistrictHazard,
  horizon: string,
  scenario: string,
): DistrictHazard {
  const scores = h.scores as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const active = scores[horizon]?.[scenario];
  const kept: Record<string, Record<string, unknown>> = {};
  if (scores.baseline) kept.baseline = scores.baseline;
  if (horizon !== "baseline" && active !== undefined) {
    kept[horizon] = { [scenario]: active };
  }
  return {
    district_code: h.district_code,
    district_name: h.district_name,
    state_name: h.state_name,
    scores: kept,
    raw: h.raw,
    confidence: h.confidence,
    partial_hazard: h.partial_hazard,
  } as unknown as DistrictHazard;
}

function roundNumbers<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_k, v: unknown) =>
      typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)
        ? Number(v.toPrecision(ASK_NUMBER_SIGNIFICANT_DIGITS))
        : v,
    ),
  ) as T;
}

/**
 * Shrink the context before it leaves the browser (ADR-081). Keeps every row the
 * Ask tools read; drops what they never read (per-entity explain tables, map centroids,
 * other horizons and scenarios) and trims number precision. Still aggregates only.
 */
export function slimAskContext(
  ctx: AggregatesQueryContext,
): AggregatesQueryContext {
  const { horizon, scenario } = ctx.engine.meta;
  return roundNumbers({
    ...ctx,
    // The Ask tools never read per-entity drivers; they are ~10% of the payload.
    engine: { ...ctx.engine, explainByEntity: {} },
    hazard: ctx.hazard?.map((h) => slimHazardRow(h, horizon, scenario)),
  });
}
