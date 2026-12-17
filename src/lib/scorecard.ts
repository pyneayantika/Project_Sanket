/**
 * Pure helpers for the lending scorecards (PRD M3, ROADMAP 3.4): entity KPIs, the segment
 * table and the top districts by ΔECL with "why this score". Every number is read from the
 * engine output (METHODOLOGY §6.1–6.3, §6.5, A-25, A-27); this module only picks, orders and
 * labels it.
 */
import { ENTITIES, MAP, PERILS, SEGMENTS } from "@/config";
import type { EntityCode, Peril, SegmentCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import type { Totals } from "@/engine/aggregate";
import type { Driver } from "@/engine/explain";

/** Entities with a lending book (NBFC, HFC), in ENTITIES order. */
export const LENDING_ENTITIES: readonly EntityCode[] = ENTITIES.filter((e) =>
  Object.values(SEGMENTS).some((s) => s.entity === e && s.book === "lending"),
);

export type LendingFigures = {
  ead: number;
  ewcrs: number | null;
  eclBase: number;
  eclClimate: number;
  deltaEcl: number;
  /** ΔECL / EAD, 0–1; null when EAD is 0. */
  deltaEclPct: number | null;
  avgPdBase: number | null;
  avgPdClimate: number | null;
  avgLgdBase: number | null;
  avgLgdClimate: number | null;
  /** Rows whose district misses a peril the score uses (§3.4, `partial_hazard`). */
  partialRows: number;
  rows: number;
  unscoredExposure: number;
};

function figures(t: Totals | undefined): LendingFigures {
  const ead = t?.lendingExposure ?? 0;
  const deltaEcl = t?.deltaEcl ?? 0;
  return {
    ead,
    ewcrs: t?.ewcrs ?? null,
    eclBase: t?.eclBase ?? 0,
    eclClimate: t?.eclClimate ?? 0,
    deltaEcl,
    deltaEclPct: ead > 0 ? deltaEcl / ead : null,
    avgPdBase: t?.avgPdBase ?? null,
    avgPdClimate: t?.avgPdClimate ?? null,
    avgLgdBase: t?.avgLgdBase ?? null,
    avgLgdClimate: t?.avgLgdClimate ?? null,
    partialRows: t?.partialRows ?? 0,
    rows: t?.rows ?? 0,
    unscoredExposure: t?.unscoredExposure ?? 0,
  };
}

/** Lending KPIs of one entity (PRD M3). */
export function lendingKpis(
  output: EngineOutput,
  entity: EntityCode,
): LendingFigures {
  return figures(output.byEntity.find((e) => e.entity === entity));
}

export type SegmentRow = LendingFigures & {
  segment: SegmentCode;
  label: string;
};

/** One row per lending segment of the entity, in SEGMENTS order, even with no loans. */
export function segmentRows(
  output: EngineOutput,
  entity: EntityCode,
): SegmentRow[] {
  return (Object.keys(SEGMENTS) as SegmentCode[])
    .filter(
      (s) => SEGMENTS[s].entity === entity && SEGMENTS[s].book === "lending",
    )
    .map((segment) => ({
      segment,
      label: SEGMENTS[segment].label,
      ...figures(output.bySegment.find((r) => r.segment === segment)),
    }));
}

export type SortKey =
  | "label"
  | "ead"
  | "ewcrs"
  | "eclBase"
  | "eclClimate"
  | "deltaEcl"
  | "deltaEclPct"
  | "avgPdBase"
  | "avgPdClimate";
export type SortDir = "asc" | "desc";

/** Sorted copy; missing values (null) always last; ties keep segment order. */
export function sortSegments(
  rows: readonly SegmentRow[],
  key: SortKey,
  dir: SortDir,
): SegmentRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const x = a.row[key];
      const y = b.row[key];
      if (x === null && y === null) return a.i - b.i;
      if (x === null) return 1;
      if (y === null) return -1;
      const c =
        typeof x === "string"
          ? x.localeCompare(y as string)
          : x - (y as number);
      return c !== 0 ? sign * c : a.i - b.i;
    })
    .map(({ row }) => row);
}

export type TopDistrict = {
  code: string;
  name: string;
  state: string;
  ead: number;
  deltaEcl: number;
  deltaEclPct: number | null;
  /** The entity's exposure-weighted score in the district (A-23 over its rows). */
  score: number | null;
  avgPdBase: number | null;
  avgPdClimate: number | null;
  /** "Why this score": contributions to the climate risk score, points and share (A-25). */
  drivers: Driver[];
  partial: boolean;
  /** Perils with no reliable data in the district (§3.4); shown, never as 0. */
  missing: Peril[];
};

/** The entity's top districts by ΔECL, largest first, ties by district code. */
export function topDistrictsByDeltaEcl(
  output: EngineOutput,
  entity: EntityCode,
  hazard: readonly DistrictHazard[] | null,
  count = 10,
): TopDistrict[] {
  const byCode = new Map((hazard ?? []).map((d) => [d.district_code, d]));
  const drivers = output.explainByEntity[entity] ?? {};
  return output.byEntityDistrict
    .filter((r) => r.entity === entity && r.lendingExposure > 0)
    .sort(
      (a, b) =>
        b.deltaEcl - a.deltaEcl || (a.district_code < b.district_code ? -1 : 1),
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
        ead: r.lendingExposure,
        deltaEcl: r.deltaEcl,
        deltaEclPct:
          r.lendingExposure > 0 ? r.deltaEcl / r.lendingExposure : null,
        score: r.ewcrs,
        avgPdBase: r.avgPdBase,
        avgPdClimate: r.avgPdClimate,
        drivers: drivers[r.district_code] ?? [],
        partial: r.partialRows > 0 || missing.length > 0,
        missing,
      };
    });
}

/** "Rain 42.1 pts (55%)" for each driver, largest first. */
export function driverText(drivers: readonly Driver[]): string[] {
  return drivers.map(
    (d) =>
      `${MAP.perilLabels[d.peril]} ${d.points.toFixed(1)} pts (${Math.round(d.share * 100)}%)`,
  );
}
