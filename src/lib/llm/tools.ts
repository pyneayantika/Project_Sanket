/**
 * LLM tool definitions and dispatcher (ROADMAP 6.1). Implementations live in
 * `aggregates-query.ts` (pure, no network).
 */
import {
  runAggregateTool,
  type AggregateToolName,
  type AggregatesQueryContext,
} from "@/lib/aggregates-query";

export type {
  AggregatesQueryContext,
  AggregateToolName,
} from "@/lib/aggregates-query";
export {
  getGroupSummary,
  getEntitySummary,
  getTopDistricts,
  getDistrictDetail,
  getEventResult,
  getBacktestSummary,
  getBusinessCase,
  runAggregateTool,
} from "@/lib/aggregates-query";

/** OpenAI-compatible tool list for the chat adapter (ROADMAP 6.2). */
export const AGGREGATE_TOOL_DEFINITIONS = [
  {
    type: "function" as const,
    function: {
      name: "getGroupSummary",
      description:
        "Group-level KPIs: exposure, ΔECL, insurance loss, EWCRS, CI10 and top hotspots. Aggregates only.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getEntitySummary",
      description: "Totals for one entity (NBFC, HFC, or GI).",
      parameters: {
        type: "object",
        properties: {
          entity: { type: "string", enum: ["NBFC", "HFC", "GI"] },
        },
        required: ["entity"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getTopDistricts",
      description:
        "Rank districts by hazard score, ΔECL or exposure. Use peril + min_score for questions like heat Red districts.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", minimum: 1, maximum: 50 },
          entity: { type: "string", enum: ["NBFC", "HFC", "GI"] },
          segment: {
            type: "string",
            enum: [
              "NBFC_MSME",
              "NBFC_2W",
              "NBFC_CONSUMER",
              "HFC_HOME",
              "GI_MOTOR",
              "GI_PROPERTY",
            ],
          },
          peril: { type: "string", enum: ["heat", "rain", "cyclone"] },
          min_score: { type: "number", minimum: 0, maximum: 100 },
          band: { type: "string", enum: ["green", "amber", "red"] },
          sort: { type: "string", enum: ["score", "delta_ecl", "exposure"] },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getDistrictDetail",
      description:
        "One district: totals, entity and segment splits, hazard scores and top score drivers. Give district_code, or district_name when the user names a district; if several match, the result lists candidates.",
      parameters: {
        type: "object",
        properties: {
          district_code: { type: "string" },
          district_name: { type: "string" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getEventResult",
      description: "Event Simulator results for the loaded footprint (if any).",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getBacktestSummary",
      description:
        "Backtest Lab metrics and headline for chronic or acute method.",
      parameters: {
        type: "object",
        properties: {
          method: { type: "string", enum: ["chronic", "acute"] },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getBusinessCase",
      description:
        "Business Case ROI, payback and lever breakdown (if computed).",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
] as const;

export function executeAggregateTool(
  name: string,
  args: Record<string, unknown>,
  ctx: AggregatesQueryContext,
): unknown {
  return runAggregateTool(name as AggregateToolName, args, ctx);
}
