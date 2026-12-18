/**
 * Event comparison (PRD M5, ROADMAP 4.4, ADR-059): one column per saved event, each re-run on
 * the current portfolio, horizon, scenario and assumptions. Pure: no React, no store.
 */
import {
  ENTITIES,
  ENTITY_LABELS,
  MAP,
  type ActionRuleId,
  type EntityCode,
} from "@/config";
import type { EngineOutput } from "@/engine";
import { suggestedActions } from "@/engine/alerts";
import type { EventSpec } from "@/engine/hazard";
import { eventResults } from "@/lib/event-results";
import { intensityLabel } from "@/lib/event";

export type EventSummary = {
  name: string;
  /** e.g. "Cyclone, 85 (Red)" */
  definition: string;
  districts: number;
  footprintExposure: number;
  baseEcl: number;
  deltaEcl: number;
  claims: number;
  groupLoss: number;
  totalWithBase: number;
  lossByEntity: Record<EntityCode, number>;
  actions: ActionRuleId[];
};

const BAND = { green: "Green", amber: "Amber", red: "Red" } as const;

/** The comparison column of one event run (footprint sums as in the results panel). */
export function eventSummary(
  output: EngineOutput,
  event: EventSpec & { name: string },
): EventSummary {
  const r = eventResults(output, event.footprint, new Map());
  const label = intensityLabel(event.peril, event.intensity);
  const lossByEntity = Object.fromEntries(
    ENTITIES.map((e) => [
      e,
      output.byEntity.find((x) => x.entity === e)?.loss ?? 0,
    ]),
  ) as Record<EntityCode, number>;
  return {
    name: event.name,
    definition: `${MAP.perilLabels[event.peril]}, ${event.intensity} (${BAND[label.band]})`,
    districts: new Set(event.footprint).size,
    footprintExposure: r.footprintExposure,
    baseEcl: r.baseEcl,
    deltaEcl: r.deltaEcl,
    claims: r.claims,
    groupLoss: r.groupLoss,
    totalWithBase: r.totalWithBase,
    lossByEntity,
    actions: suggestedActions(output, event).map((a) => a.id),
  };
}

export type CompareRow = {
  key: string;
  label: string;
  kind: "text" | "count" | "rupees";
  values: (string | number)[];
  /** Column with the largest rupee value (ties: first); null for text rows or all zero. */
  largest: number | null;
};

/** Rows of the side-by-side table, one value per event in the order given. */
export function compareRows(summaries: readonly EventSummary[]): CompareRow[] {
  const rupees = (
    key: string,
    label: string,
    f: (s: EventSummary) => number,
  ): CompareRow => {
    const values = summaries.map(f);
    const max = Math.max(0, ...values);
    return {
      key,
      label,
      kind: "rupees",
      values,
      largest: max > 0 ? values.indexOf(max) : null,
    };
  };
  return [
    {
      key: "definition",
      label: "Peril and intensity",
      kind: "text",
      values: summaries.map((s) => s.definition),
      largest: null,
    },
    {
      key: "districts",
      label: "Districts in the footprint",
      kind: "count",
      values: summaries.map((s) => s.districts),
      largest: null,
    },
    rupees("exposure", "Exposure in the footprint", (s) => s.footprintExposure),
    rupees("groupLoss", "Group event loss", (s) => s.groupLoss),
    rupees("deltaEcl", "ΔECL lending", (s) => s.deltaEcl),
    rupees("claims", "Illustrative claims", (s) => s.claims),
    rupees("baseEcl", "Base ECL in the footprint", (s) => s.baseEcl),
    rupees("total", "Expected loss with the event", (s) => s.totalWithBase),
    ...ENTITIES.map((e) =>
      rupees(
        `entity-${e}`,
        `Event loss: ${ENTITY_LABELS[e]}`,
        (s) => s.lossByEntity[e],
      ),
    ),
    {
      key: "actions",
      label: "Suggested actions",
      kind: "count",
      values: summaries.map((s) => s.actions.length),
      largest: null,
    },
  ];
}
