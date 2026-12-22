/**
 * Charts of the Entities tab in the LendingScreen layout (ADR-086): exposure by risk band,
 * districts by average PD (base and climate) and ΔECL by horizon. Every figure is read from
 * engine outputs (METHODOLOGY §6.1–6.3, A-27); this module only groups and orders them.
 * Pure: no React, no store.
 */
import {
  HORIZONS,
  LENDING_CHARTS,
  type Horizon,
  type Scenario,
} from "@/config";
import type { EntityCode } from "@/config";
import type { EngineInput, EngineOutput } from "@/engine";
import type { RagBand } from "@/engine/hazard";

export type BandSlice = {
  key: RagBand | "noData";
  exposure: number;
  /** Share of the entity's exposure, 0–1; 0 when the entity has none. */
  share: number;
};

/** Exposure by the RAG band of each row's score, Red first, then no score (§6.6). */
export function bandSlices(
  output: EngineOutput,
  entity: EntityCode,
): BandSlice[] {
  const t = output.byEntity.find((e) => e.entity === entity);
  const parts: [BandSlice["key"], number][] = [
    ["red", t?.exposureByBand.red ?? 0],
    ["amber", t?.exposureByBand.amber ?? 0],
    ["green", t?.exposureByBand.green ?? 0],
    ["noData", t?.unscoredExposure ?? 0],
  ];
  const total = parts.reduce((s, [, v]) => s + v, 0);
  return parts.map(([key, exposure]) => ({
    key,
    exposure,
    share: total > 0 ? exposure / total : 0,
  }));
}

export type PdBin = {
  /** Lower edge of the bin, a rate in [0, 1]. */
  from: number;
  /** Upper edge; null for the last, open bin. */
  to: number | null;
  base: number;
  climate: number;
};

/**
 * Districts where the entity lends, counted by their EAD-weighted average PD (A-27), once on
 * the base PD and once with climate. Bins of `width`; the last bin is open-ended.
 */
export function pdHistogram(
  output: EngineOutput,
  entity: EntityCode,
  width: number = LENDING_CHARTS.pdBinWidth,
  bins: number = LENDING_CHARTS.pdBins,
): PdBin[] {
  const out: PdBin[] = Array.from({ length: bins }, (_, i) => ({
    from: i * width,
    to: i === bins - 1 ? null : (i + 1) * width,
    base: 0,
    climate: 0,
  }));
  // Round before flooring so 0.03 / 0.01 lands in bin 3, not 2.
  const binOf = (pd: number) =>
    Math.min(bins - 1, Math.max(0, Math.floor(+(pd / width).toFixed(9))));
  for (const d of output.byEntityDistrict) {
    if (d.entity !== entity || d.lendingExposure <= 0) continue;
    if (d.avgPdBase !== null) out[binOf(d.avgPdBase)]!.base++;
    if (d.avgPdClimate !== null) out[binOf(d.avgPdClimate)]!.climate++;
  }
  return out;
}

/** The chronic runs behind "ΔECL by horizon": every horizon, on the header's scenario. */
export function horizonInputs(
  base: EngineInput,
  scenario: Scenario,
): EngineInput[] {
  return HORIZONS.map((horizon) => ({
    ...base,
    context: { mode: "chronic" as const, horizon, scenario },
  }));
}

export type HorizonDelta = { horizon: Horizon; deltaEcl: number };

/** ΔECL of each lending entity at each horizon, from the outputs of `horizonInputs`. */
export function deltaEclByHorizon(
  outputs: readonly EngineOutput[],
  entities: readonly EntityCode[],
): Map<EntityCode, HorizonDelta[]> {
  return new Map(
    entities.map((entity) => [
      entity,
      outputs.map((o, i) => ({
        horizon: HORIZONS[i]!,
        deltaEcl: o.byEntity.find((e) => e.entity === entity)?.deltaEcl ?? 0,
      })),
    ]),
  );
}
