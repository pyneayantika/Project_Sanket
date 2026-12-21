/**
 * Pure helpers for the Group Overview (PRD M4, ROADMAP 3.3): headline KPIs, the entity × RAG
 * bars, the hotspot list and the mini-map colours. Every number comes from the engine output
 * (METHODOLOGY §6.5, §6.6); this module only picks, labels and orders it.
 */
import { ENTITIES, ENTITY_LABELS, MAP, SEGMENTS } from "@/config";
import type { EntityCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import type { Hotspot } from "@/engine/aggregate";
import { ragBand, type RagBand } from "@/engine/hazard";

export const BAND_LABELS: Record<RagBand, string> = {
  green: "Green",
  amber: "Amber",
  red: "Red",
};

export type OverviewKpis = {
  /** EAD + SI (§6.5). */
  exposure: number;
  lendingExposure: number;
  insuranceExposure: number;
  ewcrs: number | null;
  band: RagBand | null;
  ci10: number;
  /** Σ ΔECL + Σ AAL (chronic) or Σ ΔECL + Σ event claims (event), §6.5. */
  loss: number;
  deltaEcl: number;
  insuranceLoss: number;
  /** "AAL" in chronic mode, "event claims" in event mode (§6.4). */
  insuranceLossLabel: string;
  lossLabel: string;
  /** Exposure with no score (no peril with data): left out of EWCRS. */
  unscoredExposure: number;
};

export function overviewKpis(output: EngineOutput): OverviewKpis {
  const { group } = output;
  let lendingExposure = 0;
  let insuranceExposure = 0;
  for (const s of output.bySegment) {
    if (SEGMENTS[s.segment].book === "lending") lendingExposure += s.exposure;
    else insuranceExposure += s.exposure;
  }
  const event = output.meta.mode === "event";
  const insuranceLossLabel = event ? "event claims" : "AAL";
  return {
    exposure: group.exposure,
    lendingExposure,
    insuranceExposure,
    ewcrs: group.ewcrs,
    band: group.band,
    ci10: group.concentration.ci10,
    loss: group.loss,
    deltaEcl: group.deltaEcl,
    insuranceLoss: group.insuranceLoss,
    insuranceLossLabel,
    lossLabel: `ΔECL + ${insuranceLossLabel}`,
    unscoredExposure: group.unscoredExposure,
  };
}

export const BAR_PARTS = ["red", "amber", "green", "noData"] as const;
export type BarPart = (typeof BAR_PARTS)[number];

export const BAR_PART_LABELS: Record<BarPart, string> = {
  ...BAND_LABELS,
  noData: "No score",
};

export const BAR_PART_COLOURS: Record<BarPart, string> = {
  red: MAP.colours.red,
  amber: MAP.colours.amber,
  green: MAP.colours.green,
  noData: MAP.colours.noData,
};

export type EntityBar = {
  entity: EntityCode;
  label: string;
  exposure: number;
  /** Rupees per part; parts add up to `exposure`. */
  parts: Record<BarPart, number>;
  /** Share of the entity's exposure per part, 0–1 (0 when the entity has no exposure). */
  shares: Record<BarPart, number>;
};

/**
 * Exposure by entity × RAG band (PRD M4). A row is banded by its own segment CRS, as for SI in
 * Red (§6.6). Every entity is listed, in ENTITIES order, even with no exposure.
 */
export function entityBandBars(output: EngineOutput): EntityBar[] {
  return ENTITIES.map((entity) => {
    const e = output.byEntity.find((x) => x.entity === entity);
    const parts: Record<BarPart, number> = {
      red: e?.exposureByBand.red ?? 0,
      amber: e?.exposureByBand.amber ?? 0,
      green: e?.exposureByBand.green ?? 0,
      noData: e?.unscoredExposure ?? 0,
    };
    const exposure = e?.exposure ?? 0;
    const shares = Object.fromEntries(
      BAR_PARTS.map((p) => [p, exposure > 0 ? parts[p] / exposure : 0]),
    ) as Record<BarPart, number>;
    return { entity, label: ENTITY_LABELS[entity], exposure, parts, shares };
  });
}

export type HotspotRow = {
  code: string;
  name: string;
  state: string;
  score: number;
  band: RagBand;
  exposure: number;
  /** Every entity, in ENTITIES order, with its exposure in the district (0 if none). */
  byEntity: { entity: EntityCode; exposure: number; topDecile: boolean }[];
};

/** Group hotspots (§6.5) with names; order as the engine gives (largest exposure first). */
export function hotspotRows(
  hotspots: readonly Hotspot[],
  hazard: readonly DistrictHazard[] | null,
): HotspotRow[] {
  const names = new Map(
    (hazard ?? []).map((d) => [d.district_code, d] as const),
  );
  return hotspots.map((h) => {
    const d = names.get(h.district_code);
    return {
      code: h.district_code,
      name: d?.district_name ?? h.district_code,
      state: d?.state_name ?? "",
      score: h.score,
      band: ragBand(h.score),
      exposure: h.exposure,
      byEntity: ENTITIES.map((entity) => ({
        entity,
        exposure: h.exposureByEntity[entity] ?? 0,
        topDecile: h.entities.includes(entity),
      })),
    };
  });
}

/** Mini-map fill: Red for a group hotspot, pale for every other district. */
export function hotspotFill(
  code: string | null,
  hotspots: ReadonlySet<string>,
): string {
  return code !== null && hotspots.has(code)
    ? MAP.colours.red
    : MAP.colours.notAnalysed;
}
