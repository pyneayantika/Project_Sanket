/**
 * Event Simulator logic (PRD M5, ROADMAP 4.1, ADR-056): intensity labels (METHODOLOGY §6.4,
 * A-28), preset footprints, states, footprint editing and the exposure inside a footprint.
 * Pure: no React, no store.
 */
import { EVENT_INTENSITY_LABELS, type EventPreset, type Peril } from "@/config";
import type { Loan, Policy } from "@/data/schemas";
import { ragBand, type EventSpec, type RagBand } from "@/engine/hazard";

/** What the hazard file gives the simulator for each district. */
export type DistrictInfo = {
  district_code: string;
  district_name: string;
  state_name: string;
  scores: { baseline: { observed: Partial<Record<Peril, number | null>> } };
};

export type IntensityLabel = { band: RagBand; category: string };

/** Band (as used by the losses) and the A-28 category for an intensity. */
export function intensityLabel(
  peril: Peril,
  intensity: number,
): IntensityLabel {
  const value = Math.round(intensity);
  const row = EVENT_INTENSITY_LABELS.find(
    (r) => value >= r.min && value <= r.max,
  );
  if (!row)
    throw new RangeError(`event intensity ${intensity} is outside 0–100`);
  return { band: ragBand(value), category: row.label[peril] };
}

/** District codes of a preset, in hazard-file order; listed codes missing from the file are dropped. */
export function presetFootprint(
  preset: EventPreset,
  districts: readonly DistrictInfo[],
): string[] {
  const f = preset.footprint;
  if ("districtCodes" in f) {
    const wanted = new Set(f.districtCodes);
    return districts
      .filter((d) => wanted.has(d.district_code))
      .map((d) => d.district_code);
  }
  const states = new Set(f.states);
  return districts
    .filter((d) => {
      const score = d.scores.baseline.observed[f.peril];
      return states.has(d.state_name) && score != null && score > f.minScore;
    })
    .map((d) => d.district_code);
}

/** States with their district codes, sorted by state name. */
export function statesOf(
  districts: readonly DistrictInfo[],
): { state: string; codes: string[] }[] {
  const by = new Map<string, string[]>();
  for (const d of districts) {
    const codes = by.get(d.state_name) ?? [];
    codes.push(d.district_code);
    by.set(d.state_name, codes);
  }
  return [...by.entries()]
    .map(([state, codes]) => ({ state, codes }))
    .sort((a, b) => a.state.localeCompare(b.state));
}

/** Adds the codes not yet in the footprint, keeping its order. */
export function addToFootprint(
  footprint: readonly string[],
  codes: readonly string[],
): string[] {
  const out = [...footprint];
  const have = new Set(footprint);
  for (const c of codes)
    if (!have.has(c)) {
      have.add(c);
      out.push(c);
    }
  return out;
}

/** Adds the district if absent, removes it if present (map click). */
export function toggleDistrict(
  footprint: readonly string[],
  code: string,
): string[] {
  return footprint.includes(code)
    ? footprint.filter((c) => c !== code)
    : [...footprint, code];
}

export type FootprintExposure = {
  districts: number;
  loans: number;
  ead: number;
  policies: number;
  sumInsured: number;
};

/** Number of rows and exposure (EAD, SI) of a portfolio inside a footprint. */
export function footprintExposure(
  footprint: readonly string[],
  loans: readonly Loan[],
  policies: readonly Policy[],
): FootprintExposure {
  const inside = new Set(footprint);
  const out: FootprintExposure = {
    districts: inside.size,
    loans: 0,
    ead: 0,
    policies: 0,
    sumInsured: 0,
  };
  for (const l of loans)
    if (inside.has(l.district_code)) {
      out.loans += 1;
      out.ead += l.ead_inr;
    }
  for (const p of policies)
    if (inside.has(p.district_code)) {
      out.policies += 1;
      out.sumInsured += p.sum_insured_inr;
    }
  return out;
}

/** A draft event, named for the header chip; `name` is not used by the engine. */
export type NamedEvent = EventSpec & { name: string };

/** True when two events would give the same engine result. */
export function sameEvent(a: EventSpec | null, b: EventSpec | null): boolean {
  if (!a || !b) return a === b;
  if (a.peril !== b.peril || a.intensity !== b.intensity) return false;
  if (a.footprint.length !== b.footprint.length) return false;
  const set = new Set(a.footprint);
  return b.footprint.every((c) => set.has(c));
}
