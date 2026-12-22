"use client";
/**
 * Change layer (PRD M6, ADR-075, ADR-088): each district coloured by how much the group district
 * score moves from baseline to the chosen scenario, on the dark full-height map of the
 * HazardMapScreen layout. Dark where the group has no exposure. The legend floats over the map
 * top right and `controls` (the comparison picker) top left. Reuses the hazard map's Leaflet
 * layer; no basemap, nothing fetched off-site.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { MAP, SCENARIO_EXPLORER } from "@/config";
import type { DistrictView } from "@/lib/hazard-map";
import { escapeHtml } from "@/lib/hazard-map";
import {
  binColour,
  changeBin,
  changeColour,
  type DistrictChange,
} from "@/lib/scenario-explorer";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <MapPlaceholder text="Loading the map…" /> },
);

export const CHANGE_MAP_HEIGHT =
  "h-[560px] xl:h-[calc(100vh-12rem)] xl:min-h-[680px]";
const NO_VIEWS = new Map<string, DistrictView>();

export function MapPlaceholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${CHANGE_MAP_HEIGHT} w-full items-center justify-center rounded-md border border-dashed border-border px-6 text-center text-sm text-muted-foreground`}
    >
      {text}
    </div>
  );
}

export const signed = (x: number, digits = 1) =>
  `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(digits)}`;

export function ChangeMap({
  changes,
  names,
  label,
  controls,
}: {
  changes: ReadonlyMap<string, DistrictChange>;
  /** District code → "District, State". */
  names: ReadonlyMap<string, string>;
  /** "2050 · Hothouse" */
  label: string;
  /** Floats over the map, top left (the comparison picker). */
  controls?: ReactNode;
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const colourOf = useCallback(
    (code: string | null) => changeColour(changes, code, true),
    [changes],
  );
  const tooltipOf = useCallback(
    (code: string) => {
      const name = escapeHtml(names.get(code) ?? code);
      const c = changes.get(code);
      if (!c) return `<strong>${name}</strong><br>No group exposure`;
      return `<strong>${name}</strong><br>Group score ${c.baseline.toFixed(1)} → ${c.selected.toFixed(1)} (${escapeHtml(signed(c.change))})`;
    },
    [changes, names],
  );
  const counts = useMemo(() => {
    const c = new Map<string, number>(
      SCENARIO_EXPLORER.changeBins.map((b) => [b.key, 0]),
    );
    for (const ch of changes.values()) {
      const key = changeBin(ch.change);
      c.set(key, c.get(key)! + 1);
    }
    return c;
  }, [changes]);
  const description = SCENARIO_EXPLORER.changeBins
    .map((b) => `${counts.get(b.key)} ${b.label.toLowerCase()}`)
    .join(", ");

  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex flex-col gap-2">
        {controls && (
          <div className="z-10 lg:absolute lg:top-3 lg:left-3">{controls}</div>
        )}
        <div className="z-10 rounded-lg border border-border bg-card p-3 lg:absolute lg:top-3 lg:right-3 lg:w-60">
          <p className="text-sm font-semibold">Change in group score</p>
          <p className="text-xs text-muted-foreground">
            Baseline → {label}, score points
          </p>
          <ul
            aria-label="Change in group score, score points"
            className="mt-2 flex flex-col gap-1 text-xs"
          >
            {SCENARIO_EXPLORER.changeBins.map((b) => (
              <li key={b.key} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block size-3 rounded-sm"
                  style={{ background: binColour(b.key, true) }}
                />
                <span className="flex-1">{b.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {counts.get(b.key)}
                </span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block size-3 rounded-sm border border-border"
                style={{ background: SCENARIO_EXPLORER.dark.noExposure }}
              />
              <span className="flex-1">No group exposure</span>
            </li>
          </ul>
        </div>
        {boundariesLoad.status === "error" ? (
          <MapPlaceholder text="The map could not be loaded. The table below lists the biggest movers." />
        ) : boundaries ? (
          <LeafletMap
            shapes={boundaries}
            views={NO_VIEWS}
            selected={null}
            onSelect={() => {}}
            colourOf={colourOf}
            tooltipOf={tooltipOf}
            heightClass={CHANGE_MAP_HEIGHT}
            tone="dark"
            zoomPosition="bottomright"
            label={`Map of India's districts coloured by the change in group score from baseline to ${label}: ${description}. The table below lists the biggest movers.`}
          />
        ) : (
          <MapPlaceholder text="Loading the map…" />
        )}
      </div>
      <p className="text-xs text-muted-foreground">{MAP.attribution[0]}</p>
    </div>
  );
}
