/**
 * Board summary content (PRD M11, ROADMAP 4.5, ADR-060). Page 1: the chronic headline for the
 * current horizon and scenario (KPIs, entities, top hotspots). Page 2: the event in use, if any
 * (results, top districts, suggested actions). Pure: picks and orders engine numbers only.
 */
import { ENTITIES, ENTITY_LABELS, EXPORTS, MAP } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import { suggestedActions, type SuggestedAction } from "@/engine/alerts";
import type { EventSpec, RagBand } from "@/engine/hazard";
import { intensityLabel } from "@/lib/event";
import {
  eventResults,
  type DistrictName,
  type EventResults,
  type LossRow,
} from "@/lib/event-results";
import {
  BAND_LABELS,
  hotspotRows,
  overviewKpis,
  type HotspotRow,
  type OverviewKpis,
} from "@/lib/overview";

export type BoardEntityRow = {
  label: string;
  exposure: number;
  /** Share of the entity's exposure in Red, 0–1; null with no exposure. */
  redShare: number | null;
  ewcrs: number | null;
  band: RagBand | null;
  deltaEcl: number;
  insuranceLoss: number;
  loss: number;
};

export type BoardEvent = {
  name: string;
  /** e.g. "Cyclone, intensity 85 (Red: Very severe cyclonic storm), 7 districts" */
  definition: string;
  results: EventResults;
  topDistricts: LossRow[];
  actions: SuggestedAction[];
  /** District names of each action, first few only. */
  actionDistricts: string[][];
};

export type BoardData = {
  kpis: OverviewKpis;
  entities: BoardEntityRow[];
  hotspots: HotspotRow[];
  hotspotCount: number;
  event: BoardEvent | null;
};

export function boardData(
  chronic: EngineOutput,
  hazard: readonly DistrictHazard[],
  event: { output: EngineOutput; spec: EventSpec & { name?: string } } | null,
): BoardData {
  const entities = ENTITIES.map((entity): BoardEntityRow => {
    const e = chronic.byEntity.find((x) => x.entity === entity);
    const exposure = e?.exposure ?? 0;
    return {
      label: ENTITY_LABELS[entity],
      exposure,
      redShare: exposure > 0 ? (e?.exposureByBand.red ?? 0) / exposure : null,
      ewcrs: e?.ewcrs ?? null,
      band: e?.band ?? null,
      deltaEcl: e?.deltaEcl ?? 0,
      insuranceLoss: e?.insuranceLoss ?? 0,
      loss: e?.loss ?? 0,
    };
  });
  const allHotspots = hotspotRows(chronic.group.hotspots, hazard);
  return {
    kpis: overviewKpis(chronic),
    entities,
    hotspots: allHotspots.slice(0, EXPORTS.boardHotspots),
    hotspotCount: allHotspots.length,
    event: event ? boardEvent(event.output, event.spec, hazard) : null,
  };
}

function boardEvent(
  output: EngineOutput,
  spec: EventSpec & { name?: string },
  hazard: readonly DistrictHazard[],
): BoardEvent {
  const names = new Map<string, DistrictName>(
    hazard.map((d) => [d.district_code, d]),
  );
  const results = eventResults(output, spec.footprint, names);
  const label = intensityLabel(spec.peril, spec.intensity);
  const districts = new Set(spec.footprint).size;
  const actions = suggestedActions(output, spec);
  return {
    name: spec.name ?? "Custom event",
    definition: `${MAP.perilLabels[spec.peril]}, intensity ${spec.intensity} (${BAND_LABELS[label.band]}: ${label.category}), ${districts} ${districts === 1 ? "district" : "districts"}`,
    results,
    topDistricts: results.byDistrict.slice(0, EXPORTS.boardEventDistricts),
    actions,
    actionDistricts: actions.map((a) =>
      a.districts
        .slice(0, EXPORTS.boardEventDistricts)
        .map(
          (d) => names.get(d.district_code)?.district_name ?? d.district_code,
        ),
    ),
  };
}
