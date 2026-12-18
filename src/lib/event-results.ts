/**
 * Event results (PRD M5, ROADMAP 4.2, ADR-057): the waterfall (footprint base ECL → + ΔECL
 * lending → + illustrative claims → total expected loss in the footprint) and the group event
 * loss split by entity, segment and district (METHODOLOGY §6.5). Pure: no React, no store.
 */
import {
  ENTITY_LABELS,
  SEGMENTS,
  type EntityCode,
  type SegmentCode,
} from "@/config";
import type { EngineOutput } from "@/engine";

export type WaterfallStep = {
  key: "base" | "deltaEcl" | "claims" | "total";
  label: string;
  /** Rupees this step adds (the total: the whole amount). */
  value: number;
  /** Where the bar starts and ends on the ₹ axis. */
  from: number;
  to: number;
};

export type LossRow = {
  key: string;
  label: string;
  /** EAD + SI inside the footprint; null where the engine has no footprint split (segments). */
  exposure: number | null;
  deltaEcl: number;
  claims: number;
  loss: number;
  /** Share of the group event loss, 0–1; null when the group loss is 0. */
  share: number | null;
};

export type EventResults = {
  baseEcl: number;
  deltaEcl: number;
  claims: number;
  /** GroupEventLoss = Σ ΔECL + Σ claims (§6.5). */
  groupLoss: number;
  /** Base ECL + group event loss: expected loss in the footprint with the event. */
  totalWithBase: number;
  footprintExposure: number;
  waterfall: WaterfallStep[];
  byEntity: LossRow[];
  bySegment: LossRow[];
  /** Footprint districts where the group has exposure, largest loss first, then by code. */
  byDistrict: LossRow[];
  /** Footprint districts where the group has no exposure (no row in `byDistrict`). */
  districtsWithoutExposure: number;
};

export type DistrictName = { district_name: string; state_name: string };

const share = (loss: number, total: number) =>
  total > 0 ? loss / total : null;

const byLoss = (a: LossRow, b: LossRow) =>
  b.loss - a.loss || a.key.localeCompare(b.key);

/**
 * Builds the results of an event run. Outside the footprint the event hazard is 0, so ΔECL and
 * claims there are 0 and the footprint sums equal the group sums; the base ECL is taken over
 * the footprint districts only.
 */
export function eventResults(
  output: EngineOutput,
  footprint: readonly string[],
  names: ReadonlyMap<string, DistrictName>,
): EventResults {
  const inside = new Set(footprint);
  const districts = output.byDistrict.filter((d) =>
    inside.has(d.district_code),
  );
  const sum = (f: (d: (typeof districts)[number]) => number) =>
    districts.reduce((s, d) => s + f(d), 0);

  const baseEcl = sum((d) => d.eclBase);
  const deltaEcl = output.group.deltaEcl;
  const claims = output.group.insuranceLoss;
  const groupLoss = output.group.loss;
  const total = groupLoss;

  const entityExposure = new Map<EntityCode, number>();
  for (const r of output.byEntityDistrict)
    if (inside.has(r.district_code))
      entityExposure.set(
        r.entity,
        (entityExposure.get(r.entity) ?? 0) + r.exposure,
      );

  return {
    baseEcl,
    deltaEcl,
    claims,
    groupLoss,
    totalWithBase: baseEcl + groupLoss,
    footprintExposure: sum((d) => d.exposure),
    districtsWithoutExposure: inside.size - districts.length,
    waterfall: [
      {
        key: "base",
        label: "Base ECL in the footprint",
        value: baseEcl,
        from: 0,
        to: baseEcl,
      },
      {
        key: "deltaEcl",
        label: "+ ΔECL lending",
        value: deltaEcl,
        from: baseEcl,
        to: baseEcl + deltaEcl,
      },
      {
        key: "claims",
        label: "+ Illustrative claims",
        value: claims,
        from: baseEcl + deltaEcl,
        to: baseEcl + deltaEcl + claims,
      },
      {
        key: "total",
        label: "Expected loss with the event",
        value: baseEcl + groupLoss,
        from: 0,
        to: baseEcl + groupLoss,
      },
    ],
    byEntity: output.byEntity
      .map((e) => ({
        key: e.entity,
        label: ENTITY_LABELS[e.entity],
        exposure: entityExposure.get(e.entity) ?? 0,
        deltaEcl: e.deltaEcl,
        claims: e.insuranceLoss,
        loss: e.loss,
        share: share(e.loss, total),
      }))
      .sort(byLoss),
    bySegment: output.bySegment
      .map((s) => ({
        key: s.segment,
        label: SEGMENTS[s.segment as SegmentCode].label,
        exposure: null,
        deltaEcl: s.deltaEcl,
        claims: s.insuranceLoss,
        loss: s.loss,
        share: share(s.loss, total),
      }))
      .sort(byLoss),
    byDistrict: districts
      .map((d) => {
        const n = names.get(d.district_code);
        return {
          key: d.district_code,
          label: n ? `${n.district_name}, ${n.state_name}` : d.district_code,
          exposure: d.exposure,
          deltaEcl: d.deltaEcl,
          claims: d.insuranceLoss,
          loss: d.loss,
          share: share(d.loss, total),
        };
      })
      .sort(byLoss),
  };
}
