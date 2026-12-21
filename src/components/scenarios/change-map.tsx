"use client";
/**
 * Change layer (PRD M6, ADR-075): each district coloured by how much the group district score
 * moves from baseline to the chosen scenario. Grey where the group has no exposure. Reuses the
 * hazard map's Leaflet layer with its own colours; no basemap, nothing fetched off-site.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo } from "react";
import { useLook } from "@/components/layout/look";
import { SCENARIO_EXPLORER } from "@/config";
import type { DistrictView } from "@/lib/hazard-map";
import { escapeHtml, modeColour } from "@/lib/hazard-map";
import {
  changeBin,
  changeColour,
  type DistrictChange,
} from "@/lib/scenario-explorer";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

const HEIGHT = "h-[440px]";
const NO_VIEWS = new Map<string, DistrictView>();

function Placeholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${HEIGHT} w-full items-center justify-center rounded-md border border-border text-center text-sm text-muted-foreground`}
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
}: {
  changes: ReadonlyMap<string, DistrictChange>;
  /** District code → "District, State". */
  names: ReadonlyMap<string, string>;
  /** "2050 · Hothouse" */
  label: string;
}) {
  const { dark } = useLook();
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const colourOf = useCallback(
    (code: string | null) => changeColour(changes, code),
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
      <ul
        aria-label="Change in group score, score points"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        {SCENARIO_EXPLORER.changeBins.map((b) => (
          <li key={b.key} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block size-3 rounded-sm border border-border"
              style={{ background: modeColour(b.colour, dark) }}
            />
            {b.label} ({counts.get(b.key)})
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block size-3 rounded-sm border border-border"
            style={{ background: SCENARIO_EXPLORER.noExposureColour }}
          />
          No group exposure
        </li>
      </ul>
      {boundariesLoad.status === "error" ? (
        <Placeholder text="The map could not be loaded. The table below lists the biggest movers." />
      ) : boundaries ? (
        <LeafletMap
          shapes={boundaries}
          views={NO_VIEWS}
          selected={null}
          onSelect={() => {}}
          colourOf={colourOf}
          tooltipOf={tooltipOf}
          heightClass={HEIGHT}
          label={`Map of India's districts coloured by the change in group score from baseline to ${label}: ${description}. The table below lists the biggest movers.`}
        />
      ) : (
        <Placeholder text="Loading the map…" />
      )}
    </div>
  );
}
