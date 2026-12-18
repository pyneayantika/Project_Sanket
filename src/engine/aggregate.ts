/**
 * Group aggregation: METHODOLOGY.md §6.5 (roll-ups, group loss, EWCRS, CI10, group hotspots).
 * ROADMAP 2.5. Pure: no React, DOM, fetch, Date.now or randomness.
 *
 * Input is one result row per loan, policy or aggregated row, already scored by `credit.ts`
 * or `insurance.ts`. Money is in rupees. The group district score is the exposure-weighted
 * CRS of the rows in the district (A-23, v0.7); a hotspot's "top decile" is taken among the
 * districts where the entity has exposure (A-24, v0.7).
 */
import { CONCENTRATION } from "@/config";
import type { EntityCode, SegmentCode } from "@/config";
import { ragBand } from "@/engine/hazard";
import type { RagBand } from "@/engine/hazard";

/** One scored exposure. Lending rows leave `insuranceLoss` at 0, insurance rows the ECL fields. */
export type ExposureResult = {
  entity: EntityCode;
  segment: SegmentCode;
  district_code: string;
  /** EAD for lending, sum insured for insurance (§6.5). */
  exposure: number;
  /** Composite score of the row's segment in its district (§3.4), null when no peril has data. */
  crs: number | null;
  /**
   * The same score at the observed baseline, for climate-shifted exposure (§6.6). Left out when
   * the run is itself at baseline: then `crs` is used.
   */
  crsBaseline?: number | null;
  eclBase: number;
  eclClimate: number;
  deltaEcl: number;
  /** Event claims in event mode, AAL in chronic mode (§6.4, PRD M4). */
  insuranceLoss: number;
  partial: boolean;
  /** Lending rows only: the loan's PD and LGD, base and climate (§6.1, §6.2). */
  credit?: CreditRates;
};

export type CreditRates = {
  pdBase: number;
  pdClimate: number;
  lgdBase: number;
  lgdClimate: number;
};

export type Totals = {
  exposure: number;
  /** Exposure of rows without a score; left out of EWCRS. */
  unscoredExposure: number;
  /**
   * Exposure by the RAG band of each row's own CRS (§6.6: SI in Red is SI where CRS_d,seg > 70).
   * Unscored rows are in `unscoredExposure`, so the bands plus it add up to `exposure`.
   */
  exposureByBand: Record<RagBand, number>;
  /** The same split on the baseline score (§6.6: SI_Red(baseline)); unscored rows left out. */
  exposureByBandBaseline: Record<RagBand, number>;
  eclBase: number;
  eclClimate: number;
  deltaEcl: number;
  insuranceLoss: number;
  /** Σ ΔECL + Σ insurance loss (GroupEventLoss in event mode, §6.5). */
  loss: number;
  /** Σ exposure × CRS / Σ exposure over scored rows; null when nothing is scored. */
  ewcrs: number | null;
  band: RagBand | null;
  rows: number;
  partialRows: number;
  /** EAD of the lending rows (the weight of the averages below). */
  lendingExposure: number;
  /** EAD-weighted average PD and LGD over the lending rows (§6.3, A-27); null when EAD is 0. */
  avgPdBase: number | null;
  avgPdClimate: number | null;
  avgLgdBase: number | null;
  avgLgdClimate: number | null;
};

export type DistrictResult = Totals & { district_code: string };
/** Segment and entity roll-ups carry their own CI10 (§6.5 over the subset; PRD M3b by line). */
export type SegmentResult = Totals & {
  segment: SegmentCode;
  concentration: Concentration;
};
export type EntityResult = Totals & {
  entity: EntityCode;
  concentration: Concentration;
};
/** One entity in one district, for entity scorecards (PRD M3: top districts). */
export type EntityDistrictResult = Totals & {
  entity: EntityCode;
  district_code: string;
};
/** One segment in one district, for suggested actions (METHODOLOGY §8). */
export type SegmentDistrictResult = Totals & {
  segment: SegmentCode;
  district_code: string;
};

export type Hotspot = {
  district_code: string;
  /** Group district score (A-23). */
  score: number;
  /** Entities for which the district is in their top decile of exposure (A-24). */
  entities: EntityCode[];
  exposureByEntity: Partial<Record<EntityCode, number>>;
  exposure: number;
};

export type Concentration = {
  /** Share of exposure in the top districts by group score (§6.5). 0 when exposure is 0. */
  ci10: number;
  topDistricts: string[];
};

export type GroupResult = Totals & {
  concentration: Concentration;
  hotspots: Hotspot[];
};

export type AggregateResult = {
  byDistrict: DistrictResult[];
  bySegment: SegmentResult[];
  byEntity: EntityResult[];
  /** Ordered by entity, then district code. */
  byEntityDistrict: EntityDistrictResult[];
  /** Ordered by segment, then district code. */
  bySegmentDistrict: SegmentDistrictResult[];
  group: GroupResult;
};

/** Sums and EWCRS of a set of rows (§6.5). */
export function totals(rows: readonly ExposureResult[]): Totals {
  let exposure = 0;
  let unscoredExposure = 0;
  const exposureByBand: Record<RagBand, number> = {
    green: 0,
    amber: 0,
    red: 0,
  };
  const exposureByBandBaseline: Record<RagBand, number> = {
    green: 0,
    amber: 0,
    red: 0,
  };
  let scored = 0;
  let weighted = 0;
  let eclBase = 0;
  let eclClimate = 0;
  let deltaEcl = 0;
  let insuranceLoss = 0;
  let partialRows = 0;
  let lendingExposure = 0;
  const rate = { pdBase: 0, pdClimate: 0, lgdBase: 0, lgdClimate: 0 };
  for (const r of rows) {
    assertRow(r);
    exposure += r.exposure;
    if (r.crs === null) unscoredExposure += r.exposure;
    else {
      scored += r.exposure;
      weighted += r.exposure * r.crs;
      exposureByBand[ragBand(r.crs)] += r.exposure;
    }
    eclBase += r.eclBase;
    eclClimate += r.eclClimate;
    deltaEcl += r.deltaEcl;
    insuranceLoss += r.insuranceLoss;
    const base = r.crsBaseline === undefined ? r.crs : r.crsBaseline;
    if (base !== null) exposureByBandBaseline[ragBand(base)] += r.exposure;
    if (r.partial) partialRows += 1;
    if (r.credit) {
      lendingExposure += r.exposure;
      rate.pdBase += r.exposure * r.credit.pdBase;
      rate.pdClimate += r.exposure * r.credit.pdClimate;
      rate.lgdBase += r.exposure * r.credit.lgdBase;
      rate.lgdClimate += r.exposure * r.credit.lgdClimate;
    }
  }
  const avg = (sum: number) =>
    lendingExposure > 0 ? sum / lendingExposure : null;
  const ewcrs = scored > 0 ? clampScore(weighted / scored, rows) : null;
  return {
    exposure,
    unscoredExposure,
    exposureByBand,
    exposureByBandBaseline,
    eclBase,
    eclClimate,
    deltaEcl,
    insuranceLoss,
    loss: deltaEcl + insuranceLoss,
    ewcrs,
    band: ewcrs === null ? null : ragBand(ewcrs),
    rows: rows.length,
    partialRows,
    lendingExposure,
    avgPdBase: avg(rate.pdBase),
    avgPdClimate: avg(rate.pdClimate),
    avgLgdBase: avg(rate.lgdBase),
    avgLgdClimate: avg(rate.lgdClimate),
  };
}

/** District, segment, entity and group roll-ups (§6.5). Output order is by key. */
export function aggregate(rows: readonly ExposureResult[]): AggregateResult {
  const byDistrict = groupBy(rows, (r) => r.district_code).map(
    ([district_code, rs]) => ({ district_code, ...totals(rs) }),
  );
  const bySegment = groupBy(rows, (r) => r.segment).map(([segment, rs]) => ({
    segment,
    ...totals(rs),
    concentration: concentrationIndex(rs),
  }));
  const byEntity = groupBy(rows, (r) => r.entity).map(([entity, rs]) => ({
    entity,
    ...totals(rs),
    concentration: concentrationIndex(rs),
  }));
  const byEntityDistrict = groupBy(
    rows,
    (r) => `${r.entity}|${r.district_code}`,
  ).map(([, rs]) => ({
    entity: rs[0]!.entity,
    district_code: rs[0]!.district_code,
    ...totals(rs),
  }));
  const bySegmentDistrict = groupBy(
    rows,
    (r) => `${r.segment}|${r.district_code}`,
  ).map(([, rs]) => ({
    segment: rs[0]!.segment,
    district_code: rs[0]!.district_code,
    ...totals(rs),
  }));
  return {
    byDistrict,
    bySegment,
    byEntity,
    byEntityDistrict,
    bySegmentDistrict,
    group: {
      ...totals(rows),
      concentration: concentrationIndex(rows),
      hotspots: groupHotspots(rows),
    },
  };
}

/**
 * Group district score (A-23): exposure-weighted CRS of the rows in each district. Districts
 * with no scored exposure are left out.
 */
export function districtScores(
  rows: readonly ExposureResult[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const [code, rs] of groupBy(rows, (r) => r.district_code)) {
    const { ewcrs } = totals(rs);
    if (ewcrs !== null) out.set(code, ewcrs);
  }
  return out;
}

/**
 * CI10 (§6.5): share of exposure in the N districts with the highest group district score.
 * Ties are broken by district code so the result is deterministic. Pass a subset of rows
 * (one entity or line) to get its own CI10.
 */
export function concentrationIndex(
  rows: readonly ExposureResult[],
  count: number = CONCENTRATION.ci10DistrictCount,
): Concentration {
  const scores = districtScores(rows);
  const topDistricts = [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))
    .slice(0, count)
    .map(([code]) => code);
  const top = new Set(topDistricts);
  let total = 0;
  let inTop = 0;
  for (const r of rows) {
    total += r.exposure;
    if (top.has(r.district_code)) inTop += r.exposure;
  }
  return { ci10: total > 0 ? inTop / total : 0, topDistricts };
}

/**
 * Districts in an entity's top decile of exposure (A-24): ranked among the districts where the
 * entity has exposure > 0, the top ceil(10%) are kept, plus any tied with the last one kept.
 */
export function topDecileDistricts(
  rows: readonly ExposureResult[],
  share: number = CONCENTRATION.hotspotTopDecile,
): Set<string> {
  const byDistrict = new Map<string, number>();
  for (const r of rows) {
    assertRow(r);
    byDistrict.set(
      r.district_code,
      (byDistrict.get(r.district_code) ?? 0) + r.exposure,
    );
  }
  const exposed = [...byDistrict.entries()]
    .filter(([, e]) => e > 0)
    .sort((a, b) => b[1] - a[1]);
  if (exposed.length === 0) return new Set();
  const keep = Math.ceil(exposed.length * share);
  const cutoff = exposed[keep - 1]![1];
  return new Set(exposed.filter(([, e]) => e >= cutoff).map(([code]) => code));
}

/**
 * Group hotspots (§6.5): in the top decile of exposure for at least 2 entities and Red on the
 * group district score. Sorted by exposure, largest first.
 */
export function groupHotspots(
  rows: readonly ExposureResult[],
  minEntities: number = CONCENTRATION.hotspotMinEntities,
): Hotspot[] {
  const scores = districtScores(rows);
  const deciles = groupBy(rows, (r) => r.entity).map(
    ([entity, rs]) => [entity, topDecileDistricts(rs)] as const,
  );
  const hotspots: Hotspot[] = [];
  for (const [code, rs] of groupBy(rows, (r) => r.district_code)) {
    const score = scores.get(code);
    if (score === undefined || ragBand(score) !== "red") continue;
    const entities = deciles
      .filter(([, top]) => top.has(code))
      .map(([entity]) => entity);
    if (entities.length < minEntities) continue;
    const exposureByEntity: Partial<Record<EntityCode, number>> = {};
    let exposure = 0;
    for (const r of rs) {
      exposureByEntity[r.entity] =
        (exposureByEntity[r.entity] ?? 0) + r.exposure;
      exposure += r.exposure;
    }
    hotspots.push({
      district_code: code,
      score,
      entities,
      exposureByEntity,
      exposure,
    });
  }
  return hotspots.sort(
    (a, b) =>
      b.exposure - a.exposure || compare(a.district_code, b.district_code),
  );
}

function groupBy<K extends string>(
  rows: readonly ExposureResult[],
  key: (r: ExposureResult) => K,
): [K, ExposureResult[]][] {
  const map = new Map<K, ExposureResult[]>();
  for (const r of rows) {
    const k = key(r);
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return [...map.entries()].sort((a, b) => compare(a[0], b[0]));
}

/** Weighted mean drift guard: keep EWCRS within the range of the scores it averages. */
function clampScore(value: number, rows: readonly ExposureResult[]): number {
  let min = Infinity;
  let max = -Infinity;
  for (const r of rows) {
    if (r.crs === null || r.exposure === 0) continue;
    min = Math.min(min, r.crs);
    max = Math.max(max, r.crs);
  }
  return Math.min(max, Math.max(min, value));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function assertRow(r: ExposureResult): void {
  if (!Number.isFinite(r.exposure) || r.exposure < 0) {
    throw new RangeError(
      `exposure must be a finite number ≥ 0 (${r.district_code})`,
    );
  }
  for (const v of [r.crs, r.crsBaseline]) {
    if (v != null && (!Number.isFinite(v) || v < 0 || v > 100)) {
      throw new RangeError(
        `crs must be between 0 and 100 (${r.district_code})`,
      );
    }
  }
  if (r.credit) {
    for (const [k, v] of Object.entries(r.credit)) {
      if (!Number.isFinite(v) || v < 0 || v > 1) {
        throw new RangeError(
          `${k} must be between 0 and 1 (${r.district_code})`,
        );
      }
    }
  }
}
