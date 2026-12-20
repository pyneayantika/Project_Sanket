import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import type { AppState } from "@/store/app-store";
import { selectOutput } from "@/store/app-store";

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
