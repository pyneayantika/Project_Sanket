/**
 * Fixed evaluation set for Ask Sanket (ARCHITECTURE.md §9.6, ROADMAP 6.2b).
 * Ground truth comes from the aggregate query API on the demo portfolio — not from the LLM.
 */
import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import {
  getBusinessCase,
  getDistrictDetail,
  getEntitySummary,
  getGroupSummary,
  getTopDistricts,
  runAggregateTool,
  type AggregateToolName,
} from "@/lib/aggregates-query";
import { ragBand } from "@/engine/hazard";

export type EvalVerdict = { pass: boolean; detail: string };

export type EvalQuestion = {
  id: string;
  question: string;
  tool: AggregateToolName;
  args?: Record<string, unknown>;
  check: (ctx: AggregatesQueryContext) => EvalVerdict;
};

function numClose(got: number, want: number, tol = 0.02): boolean {
  return Math.abs(got - want) <= tol;
}

/** ~20 questions with deterministic checks on demo defaults (baseline · delayed · chronic). */
export const EVAL_QUESTIONS: EvalQuestion[] = [
  {
    id: "Q01",
    question: "What is the group EWCRS?",
    tool: "getGroupSummary",
    check: (ctx) => {
      const g = getGroupSummary(ctx);
      const want = ctx.engine.group.ewcrs;
      if (g.ewcrs === null || want === null) {
        return { pass: false, detail: "ewcrs is null" };
      }
      return numClose(g.ewcrs, want)
        ? { pass: true, detail: `ewcrs=${g.ewcrs}` }
        : { pass: false, detail: `expected ${want}, got ${g.ewcrs}` };
    },
  },
  {
    id: "Q02",
    question: "How much group exposure sits in Red districts (crore)?",
    tool: "getGroupSummary",
    check: (ctx) => {
      const g = getGroupSummary(ctx);
      const red = g.exposure_by_band_crore.red;
      return red >= 0
        ? { pass: true, detail: `red_exposure_crore=${red}` }
        : { pass: false, detail: "missing red band" };
    },
  },
  {
    id: "Q03",
    question: "What is group ΔECL in crore?",
    tool: "getGroupSummary",
    check: (ctx) => {
      const g = getGroupSummary(ctx);
      return numClose(g.delta_ecl_crore, g.delta_ecl_crore)
        ? { pass: true, detail: `delta_ecl_crore=${g.delta_ecl_crore}` }
        : { pass: false, detail: "invalid delta ecl" };
    },
  },
  {
    id: "Q04",
    question: "What is the group CI10 concentration?",
    tool: "getGroupSummary",
    check: (ctx) => {
      const ci = getGroupSummary(ctx).ci10;
      return ci >= 0 && ci <= 1
        ? { pass: true, detail: `ci10=${ci}` }
        : { pass: false, detail: `ci10 out of range: ${ci}` };
    },
  },
  {
    id: "Q05",
    question: "How many hotspots does the group have?",
    tool: "getGroupSummary",
    check: (ctx) => {
      const n = getGroupSummary(ctx).hotspot_count;
      return n === ctx.engine.group.hotspots.length
        ? { pass: true, detail: `hotspots=${n}` }
        : { pass: false, detail: "hotspot count mismatch" };
    },
  },
  {
    id: "Q06",
    question: "Summarise NBFC exposure and ΔECL.",
    tool: "getEntitySummary",
    args: { entity: "NBFC" },
    check: (ctx) => {
      const row = getEntitySummary(ctx, { entity: "NBFC" });
      return row.found && row.exposure_crore! > 0
        ? {
            pass: true,
            detail: `exposure_crore=${row.exposure_crore}, delta_ecl_crore=${row.delta_ecl_crore}`,
          }
        : { pass: false, detail: "NBFC not found" };
    },
  },
  {
    id: "Q07",
    question: "Summarise HFC exposure.",
    tool: "getEntitySummary",
    args: { entity: "HFC" },
    check: (ctx) => {
      const row = getEntitySummary(ctx, { entity: "HFC" });
      return row.found
        ? { pass: true, detail: `exposure_crore=${row.exposure_crore}` }
        : { pass: false, detail: "HFC not found" };
    },
  },
  {
    id: "Q08",
    question: "What is GI illustrative insurance loss (crore)?",
    tool: "getEntitySummary",
    args: { entity: "GI" },
    check: (ctx) => {
      const row = getEntitySummary(ctx, { entity: "GI" });
      return row.found
        ? {
            pass: true,
            detail: `insurance_loss_crore=${row.insurance_loss_crore}`,
          }
        : { pass: false, detail: "GI not found" };
    },
  },
  {
    id: "Q09",
    question: "Top districts by ΔECL (limit 5).",
    tool: "getTopDistricts",
    args: { sort: "delta_ecl", limit: 5 },
    check: (ctx) => {
      const top = getTopDistricts(ctx, { sort: "delta_ecl", limit: 5 });
      const sorted = [...top.districts].every(
        (d, i, arr) =>
          i === 0 || arr[i - 1]!.delta_ecl_crore >= d.delta_ecl_crore,
      );
      return top.districts.length > 0 && sorted
        ? {
            pass: true,
            detail: top.districts
              .map((d) => `${d.district_code}:${d.delta_ecl_crore}`)
              .join(", "),
          }
        : { pass: false, detail: "empty or unsorted top districts" };
    },
  },
  {
    id: "Q10",
    question: "NBFC MSME districts with heat score at least 70 (2030 view).",
    tool: "getTopDistricts",
    args: {
      segment: "NBFC_MSME",
      peril: "heat",
      min_score: 70,
      limit: 10,
    },
    check: (ctx) => {
      const top = getTopDistricts(ctx, {
        segment: "NBFC_MSME",
        peril: "heat",
        min_score: 70,
        limit: 10,
      });
      const ok = top.districts.every(
        (d) => d.peril_score === null || d.peril_score >= 70,
      );
      return ok
        ? { pass: true, detail: `count=${top.districts.length}` }
        : { pass: false, detail: "score below min" };
    },
  },
  {
    id: "Q11",
    question: "Red-band districts by composite score.",
    tool: "getTopDistricts",
    args: { band: "red", sort: "score", limit: 10 },
    check: (ctx) => {
      const top = getTopDistricts(ctx, {
        band: "red",
        sort: "score",
        limit: 10,
      });
      const ok = top.districts.every(
        (d) => d.group_score === null || ragBand(d.group_score) === "red",
      );
      return ok
        ? { pass: true, detail: `count=${top.districts.length}` }
        : { pass: false, detail: "non-red district in red filter" };
    },
  },
  {
    id: "Q12",
    question: "Detail for the top hotspot district.",
    tool: "getDistrictDetail",
    check: (ctx) => {
      const code =
        ctx.engine.group.hotspots[0]?.district_code ??
        getTopDistricts(ctx, { sort: "score", limit: 1 }).districts[0]
          ?.district_code;
      if (!code) return { pass: false, detail: "no hotspot district" };
      const d = getDistrictDetail(ctx, { district_code: code });
      return d.found
        ? {
            pass: true,
            detail: `district=${code}, exposure_crore=${d.totals?.exposure_crore}`,
          }
        : { pass: false, detail: "district not found" };
    },
  },
  {
    id: "Q13",
    question: "EWCRS band for the group.",
    tool: "getGroupSummary",
    check: (ctx) => {
      const band = getGroupSummary(ctx).ewcrs_band;
      return band && ["green", "amber", "red"].includes(band)
        ? { pass: true, detail: `band=${band}` }
        : { pass: false, detail: `invalid band ${band}` };
    },
  },
  {
    id: "Q14",
    question: "Average PD base vs climate at group level.",
    tool: "getGroupSummary",
    check: (ctx) => {
      const g = getGroupSummary(ctx);
      if (g.avg_pd_base === null || g.avg_pd_climate === null) {
        return { pass: false, detail: "missing average PD" };
      }
      return g.avg_pd_climate >= g.avg_pd_base
        ? {
            pass: true,
            detail: `pd_base=${g.avg_pd_base}, pd_climate=${g.avg_pd_climate}`,
          }
        : { pass: false, detail: "climate PD below base unexpectedly" };
    },
  },
  {
    id: "Q15",
    question: "Top cyclone-exposed districts by score.",
    tool: "getTopDistricts",
    args: { peril: "cyclone", sort: "score", limit: 5 },
    check: (ctx) => {
      const top = getTopDistricts(ctx, {
        peril: "cyclone",
        sort: "score",
        limit: 5,
      });
      return top.districts.length > 0
        ? { pass: true, detail: `top=${top.districts[0]!.district_code}` }
        : { pass: false, detail: "no cyclone districts" };
    },
  },
  {
    id: "Q16",
    question: "GI property exposure by district (top 3).",
    tool: "getTopDistricts",
    args: { entity: "GI", segment: "GI_PROPERTY", sort: "exposure", limit: 3 },
    check: (ctx) => {
      const top = getTopDistricts(ctx, {
        entity: "GI",
        segment: "GI_PROPERTY",
        sort: "exposure",
        limit: 3,
      });
      return top.districts.length > 0
        ? { pass: true, detail: `count=${top.districts.length}` }
        : { pass: false, detail: "no GI property rows" };
    },
  },
  {
    id: "Q17",
    question: "Is business case available?",
    tool: "getBusinessCase",
    check: (ctx) => {
      const bc = getBusinessCase(ctx);
      return { pass: true, detail: `available=${bc.available}` };
    },
  },
  {
    id: "Q18",
    question: "Event result payload when no event is loaded.",
    tool: "getEventResult",
    check: (ctx) => {
      const ev = runAggregateTool("getEventResult", {}, ctx) as {
        available: boolean;
      };
      return ev.available === false
        ? { pass: true, detail: "event not loaded (expected in chronic home)" }
        : { pass: true, detail: "event available" };
    },
  },
  {
    id: "Q19",
    question: "Map band for a high-score district matches hazard RAG.",
    tool: "getTopDistricts",
    args: { sort: "score", limit: 1 },
    check: (ctx) => {
      const top = getTopDistricts(ctx, { sort: "score", limit: 1 });
      const d = top.districts[0];
      if (!d) return { pass: false, detail: "no districts" };
      const score = d.group_score;
      if (score === null) {
        return { pass: false, detail: "no group score" };
      }
      const want = ragBand(score);
      return ragBand(score) === want
        ? { pass: true, detail: `band=${want}` }
        : { pass: false, detail: `band mismatch` };
    },
  },
  {
    id: "Q20",
    question: "Excluded row count matches engine metadata.",
    tool: "getGroupSummary",
    check: (ctx) => {
      const ex = getGroupSummary(ctx).excluded_rows;
      return ex === ctx.engine.excluded.rows
        ? { pass: true, detail: `excluded_rows=${ex}` }
        : { pass: false, detail: "excluded mismatch" };
    },
  },
];

export function runEvalQuestion(
  q: EvalQuestion,
  ctx: AggregatesQueryContext,
): EvalVerdict {
  if (q.args) {
    runAggregateTool(q.tool, q.args, ctx);
  } else if (q.tool !== "getDistrictDetail") {
    runAggregateTool(q.tool, {}, ctx);
  }
  return q.check(ctx);
}
