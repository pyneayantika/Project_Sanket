/**
 * Pure helpers for the insurance scorecard and exposure layer (PRD M3 insurance KPIs, M3b,
 * ROADMAP 3.4b): SI, EWCRS, SI in Red today vs the selected horizon and scenario (§6.6),
 * AAL or event claims, CI10 by line, top districts by insurance loss, and the map's SI bubbles.
 * Every number comes from the engine output; this module only picks, orders and labels it.
 */
import { PERILS, SEGMENTS } from "@/config";
import type { EntityCode, Peril, SegmentCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import type { Concentration, Totals } from "@/engine/aggregate";
import type { Driver } from "@/engine/explain";
import {
  climateShiftedExposure,
  type ShiftedExposure,
} from "@/engine/insurance";

/** "AAL" in chronic mode, "Event claims" in event mode (§6.4). */
export function insuranceLossLabel(output: EngineOutput): string {
  return output.meta.mode === "event" ? "Event claims" : "AAL";
}

export type InsuranceFigures = {
  si: number;
  ewcrs: number | null;
  shifted: ShiftedExposure;
  /** AAL (chronic) or event claims (event), illustrative (§6.4, §6.6). */
  loss: number;
  ci10: number;
  topDistricts: string[];
  partialRows: number;
  rows: number;
  unscoredExposure: number;
};

const EMPTY_BANDS = { red: 0, amber: 0, green: 0 };

function figures(
  t: (Totals & { concentration: Concentration }) | undefined,
): InsuranceFigures {
  return {
    si: t?.exposure ?? 0,
    ewcrs: t?.ewcrs ?? null,
    shifted: climateShiftedExposure(
      t ?? {
        exposure: 0,
        exposureByBand: EMPTY_BANDS,
        exposureByBandBaseline: EMPTY_BANDS,
      },
    ),
    loss: t?.insuranceLoss ?? 0,
    ci10: t?.concentration.ci10 ?? 0,
    topDistricts: t?.concentration.topDistricts ?? [],
    partialRows: t?.partialRows ?? 0,
    rows: t?.rows ?? 0,
    unscoredExposure: t?.unscoredExposure ?? 0,
  };
}

/** The insurance book of an entity (GI). */
export function insuranceKpis(
  output: EngineOutput,
  entity: EntityCode,
): InsuranceFigures {
  return figures(output.byEntity.find((e) => e.entity === entity));
}

export type LineRow = InsuranceFigures & {
  segment: SegmentCode;
  label: string;
};

/** One row per insurance line of the entity (motor, property), in SEGMENTS order. */
export function lineRows(output: EngineOutput, entity: EntityCode): LineRow[] {
  return (Object.keys(SEGMENTS) as SegmentCode[])
    .filter(
      (s) => SEGMENTS[s].entity === entity && SEGMENTS[s].book === "insurance",
    )
    .map((segment) => ({
      segment,
      label: SEGMENTS[segment].label,
      ...figures(output.bySegment.find((r) => r.segment === segment)),
    }));
}

export type LossDistrict = {
  code: string;
  name: string;
  state: string;
  si: number;
  loss: number;
  score: number | null;
  /** The district's SI in Red under the selected horizon and scenario, and at baseline. */
  siRed: number;
  siRedBaseline: number;
  drivers: Driver[];
  partial: boolean;
  missing: Peril[];
};

/** The entity's top districts by AAL or event claims, largest first, ties by code. */
export function topDistrictsByLoss(
  output: EngineOutput,
  entity: EntityCode,
  hazard: readonly DistrictHazard[] | null,
  count = 10,
): LossDistrict[] {
  const byCode = new Map((hazard ?? []).map((d) => [d.district_code, d]));
  const drivers = output.explainByEntity[entity] ?? {};
  return output.byEntityDistrict
    .filter((r) => r.entity === entity && r.exposure > 0)
    .sort(
      (a, b) =>
        b.insuranceLoss - a.insuranceLoss ||
        (a.district_code < b.district_code ? -1 : 1),
    )
    .slice(0, count)
    .map((r) => {
      const d = byCode.get(r.district_code);
      const missing = d
        ? PERILS.filter((p) => d.excluded_perils[p] !== undefined)
        : [];
      return {
        code: r.district_code,
        name: d?.district_name ?? r.district_code,
        state: d?.state_name ?? "",
        si: r.exposure,
        loss: r.insuranceLoss,
        score: r.ewcrs,
        siRed: r.exposureByBand.red,
        siRedBaseline: r.exposureByBandBaseline.red,
        drivers: drivers[r.district_code] ?? [],
        partial: r.partialRows > 0 || missing.length > 0,
        missing,
      };
    });
}

export type SiBubble = {
  code: string;
  /** [lat, lng] for Leaflet. */
  latLng: [number, number];
  si: number;
  /** Pixels; area proportional to SI, the largest district at `maxRadius`. */
  radius: number;
};

/**
 * Map bubbles for sum insured by district (PRD M3b). Area ∝ SI. Districts with no SI or no
 * centroid are left out.
 */
export function siBubbles(
  siByDistrict: ReadonlyMap<string, number>,
  hazard: readonly DistrictHazard[],
  maxRadius = 18,
): SiBubble[] {
  const max = Math.max(0, ...siByDistrict.values());
  if (max <= 0) return [];
  const out: SiBubble[] = [];
  for (const d of hazard) {
    const si = siByDistrict.get(d.district_code) ?? 0;
    if (si <= 0 || !d.centroid) continue;
    const [lng, lat] = d.centroid;
    out.push({
      code: d.district_code,
      latLng: [lat, lng],
      si,
      radius: maxRadius * Math.sqrt(si / max),
    });
  }
  return out.sort((a, b) => b.si - a.si || (a.code < b.code ? -1 : 1));
}
