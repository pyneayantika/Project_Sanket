/**
 * Pure helpers for the hazard map (PRD M1, ROADMAP 3.2): what score and colour each
 * district gets for a peril view, what the tooltip and table say, and how much the group
 * holds there. No DOM, no Leaflet, so all of it is unit-tested.
 */
import { MAP, PERILS, RAG, SEGMENTS } from "@/config";
import type { Horizon, Peril, Scenario } from "@/config";
import type { EntityCode } from "@/config/segments";
import type { DistrictHazard, Loan, Policy } from "@/data/schemas";
import {
  allPerilsScore,
  districtPerilScores,
  ragBand,
  type RagBand,
} from "@/engine/hazard";

export type MapPeril = Peril | "all";
export const MAP_PERILS: readonly MapPeril[] = ["all", ...PERILS];

export type DistrictView = {
  code: string;
  name: string;
  state: string;
  /** Score for the selected view; null when no peril in it has reliable data. */
  score: number | null;
  band: RagBand | null;
  /** Each peril's score; null where excluded (ADR-023). */
  perils: Record<Peril, number | null>;
  /** Perils with no reliable data, among those the view uses. */
  missing: Peril[];
  confidence: DistrictHazard["confidence"];
  raw: DistrictHazard["raw"];
  inheritedFrom: string[] | null;
};

export function districtView(
  d: DistrictHazard,
  horizon: Horizon,
  scenario: Scenario,
  peril: MapPeril,
): DistrictView {
  const scores = districtPerilScores(d, horizon, scenario);
  const perils = Object.fromEntries(
    PERILS.map((p) => [p, scores[p] ?? null]),
  ) as Record<Peril, number | null>;
  let score: number | null;
  let missing: Peril[];
  if (peril === "all") {
    const all = allPerilsScore(scores);
    score = all.score;
    missing = all.missing;
  } else {
    score = perils[peril];
    missing = score === null ? [peril] : [];
  }
  return {
    code: d.district_code,
    name: d.district_name,
    state: d.state_name,
    score,
    band: score === null ? null : ragBand(score),
    perils,
    missing,
    confidence: d.confidence,
    raw: d.raw,
    inheritedFrom: d.inherited_from,
  };
}

/** Every district for the view, keyed by LGD code. */
export function districtViews(
  hazard: readonly DistrictHazard[],
  horizon: Horizon,
  scenario: Scenario,
  peril: MapPeril,
): Map<string, DistrictView> {
  return new Map(
    hazard.map((d) => [
      d.district_code,
      districtView(d, horizon, scenario, peril),
    ]),
  );
}

/** The colour to draw in the current mode; band colours are the same in both. */
export function modeColour(colour: string, dark: boolean): string {
  return dark ? (MAP.darkSwap[colour] ?? colour) : colour;
}

/** Fill colour: band colour, or grey when there is no reliable data (never green for 0). */
export function fillColour(view: DistrictView | undefined): string {
  if (!view) return MAP.colours.notAnalysed;
  return view.band === null ? MAP.colours.noData : MAP.colours[view.band];
}

/**
 * Fill opacity on the hazard map (ADR-084): rises with the score inside its band, so the band
 * still gives the colour and a stronger fill means a higher score.
 */
export function bandFillOpacity(view: DistrictView | undefined): number {
  const { min, max } = MAP.bandOpacity;
  if (!view || view.score === null || view.band === null) return min;
  const [from, to] = {
    green: [0, RAG.amberMin],
    amber: [RAG.amberMin, RAG.amberMax],
    red: [RAG.redAbove, 100],
  }[view.band] as [number, number];
  return min + (max - min) * ((view.score - from) / (to - from));
}

/**
 * Perils whose missing data leaves a district grey in this view. In "All perils" a
 * district with one peril missing still takes the max of the others, so it is not grey.
 */
export function greyPerils(views: Iterable<DistrictView>): Peril[] {
  const set = new Set<Peril>();
  for (const v of views) {
    if (v.score === null) for (const p of v.missing) set.add(p);
  }
  return PERILS.filter((p) => set.has(p));
}

/** "No reliable rain data" (and so on) for each missing peril, in peril order. */
export function noDataLabels(missing: readonly Peril[]): string[] {
  return PERILS.filter((p) => missing.includes(p)).map((p) =>
    MAP.noDataLabel(p),
  );
}

const fmtScore = (s: number | null) => (s === null ? "—" : s.toFixed(0));
const fmtRaw = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Tooltip lines (plain text): district, state, each peril's score and raw metric, confidence. */
export function tooltipLines(view: DistrictView): string[] {
  const lines = [`${view.name}, ${view.state}`];
  for (const p of PERILS) {
    const label = MAP.perilLabels[p];
    if (view.perils[p] === null) {
      lines.push(`${label}: ${MAP.noDataLabel(p)}`);
      continue;
    }
    const raw = view.raw[p];
    const rawText = raw
      ? ` (${fmtRaw(raw.baseline)} ${raw.unit}, baseline)`
      : "";
    lines.push(`${label}: ${fmtScore(view.perils[p])}${rawText}`);
  }
  lines.push(`Confidence: ${view.confidence}`);
  if (view.inheritedFrom) {
    lines.push(`Values from parent district ${view.inheritedFrom.join(", ")}`);
  }
  return lines;
}

/** Tooltip as HTML for Leaflet, every value escaped. */
export function tooltipHtml(view: DistrictView): string {
  const [title, ...rest] = tooltipLines(view);
  return [
    `<strong>${escapeHtml(title!)}</strong>`,
    ...rest.map(escapeHtml),
  ].join("<br>");
}

export type DistrictExposure = {
  total: number;
  byEntity: Partial<Record<EntityCode, number>>;
  /** Segments by exposure, largest first. */
  segments: { segment: keyof typeof SEGMENTS; exposure: number }[];
};

/** Group exposure (EAD for loans, SI for policies) per district, by entity and segment. */
export function exposureByDistrict(
  loans: readonly Loan[],
  policies: readonly Policy[],
): Map<string, DistrictExposure> {
  const acc = new Map<
    string,
    {
      total: number;
      byEntity: Map<EntityCode, number>;
      bySeg: Map<keyof typeof SEGMENTS, number>;
    }
  >();
  const add = (
    code: string,
    entity: EntityCode,
    segment: keyof typeof SEGMENTS,
    amount: number,
  ) => {
    let a = acc.get(code);
    if (!a) {
      a = { total: 0, byEntity: new Map(), bySeg: new Map() };
      acc.set(code, a);
    }
    a.total += amount;
    a.byEntity.set(entity, (a.byEntity.get(entity) ?? 0) + amount);
    a.bySeg.set(segment, (a.bySeg.get(segment) ?? 0) + amount);
  };
  for (const l of loans) add(l.district_code, l.entity, l.segment, l.ead_inr);
  for (const p of policies)
    add(p.district_code, p.entity, p.segment, p.sum_insured_inr);
  const out = new Map<string, DistrictExposure>();
  for (const [code, a] of acc) {
    out.set(code, {
      total: a.total,
      byEntity: Object.fromEntries(a.byEntity),
      segments: [...a.bySeg]
        .map(([segment, exposure]) => ({ segment, exposure }))
        .sort(
          (x, y) =>
            y.exposure - x.exposure || x.segment.localeCompare(y.segment),
        ),
    });
  }
  return out;
}
