/**
 * Pure query API over engine output for Ask Sanket tool calls (ROADMAP 6.1).
 * Aggregates only: no loan_id, policy_id or row-level fields (ARCHITECTURE.md §9.3).
 */
import { RUPEES_PER_CRORE } from "@/config";
import type {
  EntityCode,
  Horizon,
  Peril,
  Scenario,
  SegmentCode,
} from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import type { BacktestResult } from "@/engine/backtest";
import type { BusinessCaseResult } from "@/engine/business-case";
import { ragBand } from "@/engine/hazard";
import type { RagBand } from "@/engine/hazard";

export type AggregatesQueryContext = {
  engine: EngineOutput;
  hazard?: readonly DistrictHazard[];
  /** Event-mode run for the active footprint (optional). */
  event?: EngineOutput | null;
  backtest?: {
    chronic?: BacktestResult;
    acute?: BacktestResult;
  } | null;
  businessCase?: BusinessCaseResult | null;
};

const MAX_TOP = 50;

function crore(inr: number): number {
  return Math.round((inr / RUPEES_PER_CRORE) * 100) / 100;
}

function hazardIndex(
  hazard: readonly DistrictHazard[] | undefined,
): Map<string, DistrictHazard> {
  return new Map((hazard ?? []).map((d) => [d.district_code, d]));
}

function perilScore(
  district: DistrictHazard,
  peril: Peril,
  horizon: Horizon,
  scenario: Scenario,
): number | null {
  const block =
    horizon === "baseline"
      ? district.scores.baseline.observed
      : district.scores[horizon]?.[scenario];
  if (!block) return null;
  const value = block[peril];
  return value === null || value === undefined ? null : value;
}

function contextLine(ctx: AggregatesQueryContext) {
  const { meta } = ctx.engine;
  return {
    methodology_version: meta.methodologyVersion,
    data_version: meta.dataVersion,
    mode: meta.mode,
    horizon: meta.horizon,
    scenario: meta.scenario,
    custom_assumptions: meta.customAssumptions,
    computed_at: meta.computedAt,
    illustrative_claims: meta.illustrativeClaims,
  };
}

export function getGroupSummary(ctx: AggregatesQueryContext) {
  const g = ctx.engine.group;
  return {
    context: contextLine(ctx),
    exposure_crore: crore(g.exposure),
    unscored_exposure_crore: crore(g.unscoredExposure),
    delta_ecl_crore: crore(g.deltaEcl),
    insurance_loss_crore: crore(g.insuranceLoss),
    group_loss_crore: crore(g.loss),
    ewcrs: g.ewcrs,
    ewcrs_band: g.band,
    exposure_by_band_crore: {
      green: crore(g.exposureByBand.green),
      amber: crore(g.exposureByBand.amber),
      red: crore(g.exposureByBand.red),
    },
    avg_pd_base: g.avgPdBase,
    avg_pd_climate: g.avgPdClimate,
    ci10: g.concentration.ci10,
    hotspot_count: g.hotspots.length,
    hotspots: g.hotspots.slice(0, 10).map((h) => ({
      district_code: h.district_code,
      group_score: h.score,
      exposure_crore: crore(h.exposure),
      entities: h.entities,
    })),
    excluded_rows: ctx.engine.excluded.rows,
    excluded_districts: ctx.engine.excluded.districts,
  };
}

export function getEntitySummary(
  ctx: AggregatesQueryContext,
  args: { entity: EntityCode },
) {
  const row = ctx.engine.byEntity.find((e) => e.entity === args.entity);
  if (!row) {
    return { context: contextLine(ctx), entity: args.entity, found: false };
  }
  return {
    context: contextLine(ctx),
    entity: args.entity,
    found: true,
    exposure_crore: crore(row.exposure),
    delta_ecl_crore: crore(row.deltaEcl),
    insurance_loss_crore: crore(row.insuranceLoss),
    loss_crore: crore(row.loss),
    ewcrs: row.ewcrs,
    band: row.band,
    ci10: row.concentration.ci10,
    top_districts: row.concentration.topDistricts,
    avg_pd_base: row.avgPdBase,
    avg_pd_climate: row.avgPdClimate,
  };
}

export type TopDistrictsArgs = {
  limit?: number;
  entity?: EntityCode;
  segment?: SegmentCode;
  /** Sort districts by this peril's hazard score (needs `hazard` on the context). */
  peril?: Peril;
  /** Minimum hazard score, e.g. 70 for Red (METHODOLOGY §3.4). */
  min_score?: number;
  /** RAG band on the district group score when `peril` is omitted. */
  band?: RagBand;
  sort?: "score" | "delta_ecl" | "exposure";
};

export function getTopDistricts(
  ctx: AggregatesQueryContext,
  args: TopDistrictsArgs = {},
) {
  const limit = Math.min(Math.max(args.limit ?? 10, 1), MAX_TOP);
  const idx = hazardIndex(ctx.hazard);
  const { horizon, scenario } = ctx.engine.meta;
  let districtCodes: Set<string>;
  if (args.entity) {
    districtCodes = new Set(
      ctx.engine.byEntityDistrict
        .filter((r) => r.entity === args.entity)
        .map((r) => r.district_code),
    );
  } else {
    districtCodes = new Set(ctx.engine.byDistrict.map((d) => d.district_code));
  }
  if (args.segment) {
    const seg = new Set(
      ctx.engine.bySegmentDistrict
        .filter((r) => r.segment === args.segment)
        .map((r) => r.district_code),
    );
    for (const code of [...districtCodes]) {
      if (!seg.has(code)) districtCodes.delete(code);
    }
  }

  type Row = {
    district_code: string;
    district_name: string | null;
    state_name: string | null;
    sort_value: number;
    group_score: number | null;
    peril_score: number | null;
    exposure_crore: number;
    delta_ecl_crore: number;
  };

  const rows: Row[] = [];
  for (const code of districtCodes) {
    const dist = ctx.engine.byDistrict.find((d) => d.district_code === code);
    const hazardRow = idx.get(code);
    const pScore =
      args.peril && hazardRow
        ? perilScore(hazardRow, args.peril, horizon, scenario)
        : null;
    if (args.min_score !== undefined) {
      const score = pScore ?? dist?.ewcrs;
      if (score === null || score === undefined || score < args.min_score) {
        continue;
      }
    }
    if (args.band && dist?.ewcrs != null && ragBand(dist.ewcrs) !== args.band) {
      continue;
    }
    const sortValue =
      args.sort === "delta_ecl"
        ? (dist?.deltaEcl ?? 0)
        : args.sort === "exposure"
          ? (dist?.exposure ?? 0)
          : (pScore ?? dist?.ewcrs ?? 0);
    rows.push({
      district_code: code,
      district_name: hazardRow?.district_name ?? null,
      state_name: hazardRow?.state_name ?? null,
      sort_value: sortValue,
      group_score: dist?.ewcrs ?? null,
      peril_score: pScore,
      exposure_crore: crore(dist?.exposure ?? 0),
      delta_ecl_crore: crore(dist?.deltaEcl ?? 0),
    });
  }

  rows.sort((a, b) => b.sort_value - a.sort_value);
  return {
    context: contextLine(ctx),
    filters: args,
    districts: rows.slice(0, limit).map((row) => {
      const { sort_value, ...rest } = row;
      void sort_value;
      return rest;
    }),
  };
}

export function getDistrictDetail(
  ctx: AggregatesQueryContext,
  args: { district_code: string },
) {
  const code = args.district_code;
  const dist = ctx.engine.byDistrict.find((d) => d.district_code === code);
  const hazardRow = hazardIndex(ctx.hazard).get(code);
  const entities = ctx.engine.byEntityDistrict
    .filter((r) => r.district_code === code)
    .map((r) => ({
      entity: r.entity,
      exposure_crore: crore(r.exposure),
      delta_ecl_crore: crore(r.deltaEcl),
      ewcrs: r.ewcrs,
    }));
  const segments = ctx.engine.bySegmentDistrict
    .filter((r) => r.district_code === code)
    .map((r) => ({
      segment: r.segment,
      exposure_crore: crore(r.exposure),
      delta_ecl_crore: crore(r.deltaEcl),
    }));
  const drivers = ctx.engine.explain[code] ?? [];
  return {
    context: contextLine(ctx),
    district_code: code,
    district_name: hazardRow?.district_name ?? null,
    state_name: hazardRow?.state_name ?? null,
    found: Boolean(dist || hazardRow),
    totals: dist
      ? {
          exposure_crore: crore(dist.exposure),
          delta_ecl_crore: crore(dist.deltaEcl),
          insurance_loss_crore: crore(dist.insuranceLoss),
          group_score: dist.ewcrs,
          band: dist.band,
        }
      : null,
    hazard_scores: hazardRow?.scores ?? null,
    hazard_raw: hazardRow?.raw ?? null,
    confidence: hazardRow?.confidence ?? null,
    partial_hazard: hazardRow?.partial_hazard ?? null,
    entities,
    segments,
    drivers: drivers.slice(0, 5),
  };
}

export function getEventResult(ctx: AggregatesQueryContext) {
  const event = ctx.event;
  if (!event) {
    return {
      context: contextLine(ctx),
      available: false,
      reason: "No event run is loaded. Run the Event Simulator first.",
    };
  }
  return {
    context: contextLine(ctx),
    available: true,
    mode: event.meta.mode,
    group_loss_crore: crore(event.group.loss),
    delta_ecl_crore: crore(event.group.deltaEcl),
    insurance_loss_crore: crore(event.group.insuranceLoss),
    by_entity: event.byEntity.map((e) => ({
      entity: e.entity,
      loss_crore: crore(e.loss),
      delta_ecl_crore: crore(e.deltaEcl),
      insurance_loss_crore: crore(e.insuranceLoss),
    })),
    top_districts_by_loss: [...event.byDistrict]
      .sort((a, b) => b.loss - a.loss)
      .slice(0, 10)
      .map((d) => ({
        district_code: d.district_code,
        loss_crore: crore(d.loss),
        exposure_crore: crore(d.exposure),
      })),
  };
}

export function getBacktestSummary(
  ctx: AggregatesQueryContext,
  args: { method?: "chronic" | "acute" } = {},
) {
  const method = args.method ?? "acute";
  const result =
    method === "chronic" ? ctx.backtest?.chronic : ctx.backtest?.acute;
  if (!result) {
    return {
      context: contextLine(ctx),
      available: false,
      method,
      reason: "Backtest has not been run for this method.",
    };
  }
  return {
    context: contextLine(ctx),
    available: true,
    method: result.method,
    headline: result.headline,
    metrics: result.metrics,
    by_segment: result.bySegment,
    no_hazard_districts: result.noHazard,
    cutoff: result.cutoff,
  };
}

export function getBusinessCase(ctx: AggregatesQueryContext) {
  const bc = ctx.businessCase;
  if (!bc) {
    return {
      context: contextLine(ctx),
      available: false,
      reason: "Business case has not been computed.",
    };
  }
  return {
    context: contextLine(ctx),
    available: true,
    annual_benefit_crore: crore(bc.annualBenefitInr),
    net_annual_crore: crore(bc.netAnnualInr),
    payback_months: bc.paybackMonths,
    roi_3yr: bc.roi3yr,
    preventable_share: bc.preventableShare,
    backtest_link: bc.link,
    levers: bc.levers,
    cumulative_crore: bc.cumulativeInr.map(crore) as [
      number,
      number,
      number,
      number,
    ],
  };
}

export type AggregateToolName =
  | "getGroupSummary"
  | "getEntitySummary"
  | "getTopDistricts"
  | "getDistrictDetail"
  | "getEventResult"
  | "getBacktestSummary"
  | "getBusinessCase";

export function runAggregateTool(
  name: AggregateToolName,
  args: Record<string, unknown>,
  ctx: AggregatesQueryContext,
): unknown {
  switch (name) {
    case "getGroupSummary":
      return getGroupSummary(ctx);
    case "getEntitySummary":
      return getEntitySummary(ctx, args as { entity: EntityCode });
    case "getTopDistricts":
      return getTopDistricts(ctx, args as TopDistrictsArgs);
    case "getDistrictDetail":
      return getDistrictDetail(ctx, args as { district_code: string });
    case "getEventResult":
      return getEventResult(ctx);
    case "getBacktestSummary":
      return getBacktestSummary(ctx, args as { method?: "chronic" | "acute" });
    case "getBusinessCase":
      return getBusinessCase(ctx);
    default:
      throw new RangeError(`Unknown aggregate tool: ${name as string}`);
  }
}
