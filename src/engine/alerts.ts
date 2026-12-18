/**
 * Suggested actions: METHODOLOGY.md §8 (rule-based, not advice). ROADMAP 4.3, ADR-058.
 *
 * Event mode: the peril score that drives the losses is the event intensity inside the footprint
 * and 0 elsewhere (§6.1), so "peril Red in a district" means the event peril, intensity in the
 * Red band (> 70, §3.4), district in the footprint. A peril rule then needs group exposure in one
 * of its segments in that district. The hotspot rule fires for each §6.5 group hotspot (chronic
 * scores, A-26) inside the footprint. Pure: no React, DOM, fetch or clock.
 */
import {
  SUGGESTED_ACTIONS,
  type ActionRule,
  type ActionRuleId,
  type PerilActionRule,
} from "@/config";
import type { AggregateResult } from "@/engine/aggregate";
import { ragBand, type EventSpec } from "@/engine/hazard";

export type ActionDistrict = {
  district_code: string;
  /** EAD + SI of the rule's segments in the district (the whole group for a hotspot). */
  exposure: number;
  /** ΔECL of those rows. */
  deltaEcl: number;
  /** Event claims of those rows. */
  claims: number;
};

export type SuggestedAction = {
  id: ActionRuleId;
  trigger: string;
  action: string;
  /** Districts where the rule fired: largest exposure first, then by code. */
  districts: ActionDistrict[];
  exposure: number;
  deltaEcl: number;
  claims: number;
  /** Initial event reserve basis (§8: "using Claims_event"); null when the rule sets none. */
  reserve: number | null;
};

/** Footprint districts where the event peril is Red; empty for any other peril. */
export function redEventDistricts(
  event: EventSpec,
  peril: EventSpec["peril"],
): Set<string> {
  if (event.peril !== peril || ragBand(event.intensity) !== "red")
    return new Set();
  return new Set(event.footprint);
}

const byExposure = (a: ActionDistrict, b: ActionDistrict) =>
  b.exposure - a.exposure || (a.district_code < b.district_code ? -1 : 1);

function perilDistricts(
  output: AggregateResult,
  event: EventSpec,
  rule: PerilActionRule,
): ActionDistrict[] {
  const red = new Set(
    rule.perils.flatMap((p) => [...redEventDistricts(event, p)]),
  );
  if (red.size === 0) return [];
  const segments = new Set(rule.segments);
  const map = new Map<string, ActionDistrict>();
  for (const r of output.bySegmentDistrict) {
    if (!segments.has(r.segment) || !red.has(r.district_code)) continue;
    if (r.exposure <= 0) continue;
    const d = map.get(r.district_code) ?? {
      district_code: r.district_code,
      exposure: 0,
      deltaEcl: 0,
      claims: 0,
    };
    d.exposure += r.exposure;
    d.deltaEcl += r.deltaEcl;
    d.claims += r.insuranceLoss;
    map.set(r.district_code, d);
  }
  return [...map.values()];
}

function hotspotDistricts(
  output: AggregateResult,
  event: EventSpec,
): ActionDistrict[] {
  const inside = new Set(event.footprint);
  const loss = new Map(output.byDistrict.map((d) => [d.district_code, d]));
  return output.group.hotspots
    .filter((h) => inside.has(h.district_code))
    .map((h) => ({
      district_code: h.district_code,
      exposure: h.exposure,
      deltaEcl: loss.get(h.district_code)?.deltaEcl ?? 0,
      claims: loss.get(h.district_code)?.insuranceLoss ?? 0,
    }));
}

/**
 * The §8 actions an event triggers, in the order of the rules. Rules that fire in no district
 * are left out.
 */
export function suggestedActions(
  output: AggregateResult,
  event: EventSpec,
  rules: readonly ActionRule[] = SUGGESTED_ACTIONS,
): SuggestedAction[] {
  const actions: SuggestedAction[] = [];
  for (const rule of rules) {
    const districts = (
      rule.kind === "peril"
        ? perilDistricts(output, event, rule)
        : hotspotDistricts(output, event)
    ).sort(byExposure);
    if (districts.length === 0) continue;
    const sum = (f: (d: ActionDistrict) => number) =>
      districts.reduce((s, d) => s + f(d), 0);
    const claims = sum((d) => d.claims);
    actions.push({
      id: rule.id,
      trigger: rule.trigger,
      action: rule.action,
      districts,
      exposure: sum((d) => d.exposure),
      deltaEcl: sum((d) => d.deltaEcl),
      claims,
      reserve: rule.kind === "peril" && rule.reserveFromClaims ? claims : null,
    });
  }
  return actions;
}
