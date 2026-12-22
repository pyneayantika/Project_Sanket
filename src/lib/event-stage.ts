/**
 * Event Simulator map in the dashboard look (ADR-085, EventSimulatorScreen): which districts
 * get a loss circle, how large, and the arcs from the selected district to the others hit by
 * the same event. Arcs show the shared event only, not a flow of money or a causal path.
 * Pure: no React, no Leaflet, no store.
 */
import { MAP } from "@/config";
import type { LossRow } from "@/lib/event-results";

type LatLng = [number, number];

export type LossNode = {
  code: string;
  label: string;
  loss: number;
  latLng: LatLng;
  /** Circle diameter in pixels. */
  diameter: number;
  selected: boolean;
};

const CFG = MAP.eventDark;

/**
 * Circles for the `count` largest losses (rows already largest first), plus the selected
 * district when it is not among them. Rows without a centroid or with no loss get none.
 * Diameter grows with √(loss / largest loss), so area follows the loss.
 */
export function lossNodes(
  rows: readonly LossRow[],
  centroids: ReadonlyMap<string, LatLng>,
  selected: string | null,
  count: number = CFG.nodeCount,
): LossNode[] {
  const withPlace = rows.filter((r) => r.loss > 0 && centroids.has(r.key));
  const largest = withPlace[0]?.loss ?? 0;
  if (largest <= 0) return [];
  const shown = withPlace.slice(0, count);
  const extra = withPlace.find((r) => r.key === selected);
  if (extra && !shown.includes(extra)) shown.push(extra);
  return shown.map((r) => ({
    code: r.key,
    label: r.label.split(", ")[0] ?? r.label,
    loss: r.loss,
    latLng: centroids.get(r.key)!,
    diameter:
      CFG.nodeMinDiameter + CFG.nodeDiameterSpan * Math.sqrt(r.loss / largest),
    selected: r.key === selected,
  }));
}

/**
 * A bowed line from `a` to `b` (quadratic Bézier, control point off the midpoint by `bend`
 * of the distance, to the left of the direction of travel on screen).
 */
export function arcPoints(
  a: LatLng,
  b: LatLng,
  bend: number = CFG.arcBend,
  steps: number = CFG.arcSteps,
): LatLng[] {
  const [lat1, lng1] = a;
  const [lat2, lng2] = b;
  const cLat = (lat1 + lat2) / 2 + (lng2 - lng1) * bend;
  const cLng = (lng1 + lng2) / 2 - (lat2 - lat1) * bend;
  const out: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * lat1 + 2 * u * t * cLat + t * t * lat2,
      u * u * lng1 + 2 * u * t * cLng + t * t * lng2,
    ]);
  }
  return out;
}

/** Arcs from the selected node to every other node. */
export function eventArcs(nodes: readonly LossNode[]): LatLng[][] {
  const from = nodes.find((n) => n.selected);
  if (!from) return [];
  return nodes
    .filter((n) => n !== from)
    .map((n) => arcPoints(from.latLng, n.latLng));
}

/** "Cyclone 85/100 · 7 districts". */
export function eventPill(
  peril: string,
  intensity: number,
  districts: number,
): string {
  const name = peril.charAt(0).toUpperCase() + peril.slice(1);
  return `${name} ${intensity}/100 · ${districts.toLocaleString("en-IN")} ${districts === 1 ? "district" : "districts"}`;
}
