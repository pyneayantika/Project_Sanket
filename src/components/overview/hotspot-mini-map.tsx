"use client";
/**
 * Overview command map (PRD M4, ADR-087, GroupOverviewScreen). Districts are shaded by group
 * exposure in the tab accent (not hazard); only group hotspots are Red. Hotspots are grouped by
 * state until a group or a register row is chosen; the map then zooms in to numbered pins that
 * match the register, and "Show all India" zooms back out. Leaflet and the boundary file load
 * only once this component mounts, after the figures (ADR-049); the register lists the same
 * hotspots.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo } from "react";
import { MAP } from "@/config";
import type { MapBubble, MapFocus } from "@/components/map/leaflet-map";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import { formatCrore } from "@/lib/format";
import {
  exposureOpacity,
  GROUP_PREFIX,
  hotspotGroups,
  overviewNodes,
  type HotspotRow,
  type LatLng,
} from "@/lib/overview";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

const HEIGHT = "h-[520px] xl:h-[calc(100vh-12rem)] xl:min-h-[640px]";
const NO_VIEWS = new Map<string, DistrictView>();
const DARK = MAP.overviewDark;

function Placeholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${HEIGHT} w-full items-center justify-center rounded-md border border-border px-6 text-center text-sm text-muted-foreground`}
    >
      {text}
    </div>
  );
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export function HotspotMiniMap({
  rows,
  selected,
  onSelect,
  openState = null,
  onOpen = () => {},
  moved = false,
  exposure,
}: {
  rows: readonly HotspotRow[];
  selected: string | null;
  /** A hotspot was picked on the map (district or pin). */
  onSelect: (code: string) => void;
  /** The state whose hotspots are shown as pins; null shows India with state groups. */
  openState?: string | null;
  onOpen?: (state: string | null) => void;
  /** False until a group is first opened: India keeps the map's own first fit. */
  moved?: boolean;
  /** Group exposure per district, for the shading. */
  exposure?: { byCode: ReadonlyMap<string, number>; largest: number };
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  const hazard = useAppStore((s) => s.hazard);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const byCode = useMemo(() => new Map(rows.map((r) => [r.code, r])), [rows]);
  const centroids = useMemo(
    () =>
      new Map<string, LatLng>(
        (hazard ?? []).flatMap((d) =>
          d.centroid
            ? [[d.district_code, [d.centroid[1], d.centroid[0]]] as const]
            : [],
        ),
      ),
    [hazard],
  );
  const names = useMemo(
    () =>
      new Map(
        (boundaries?.features ?? []).map((f) => [
          f.properties.district_code,
          f.properties.district_name,
        ]),
      ),
    [boundaries],
  );

  const colourOf = useCallback(
    (code: string | null) =>
      code !== null && byCode.has(code) ? DARK.hotspot : DARK.accent,
    [byCode],
  );
  const opacityOf = useCallback(
    (code: string | null) => {
      if (code !== null && byCode.has(code)) return DARK.hotspotOpacity;
      if (code === null || !exposure) return DARK.exposureOpacityMin;
      return exposureOpacity(exposure.byCode.get(code) ?? 0, exposure.largest);
    },
    [byCode, exposure],
  );
  const tooltipOf = useCallback(
    (code: string) => {
      const r = byCode.get(code);
      const name = escapeHtml(r?.name ?? names.get(code) ?? code);
      if (r)
        return `<strong>${name}</strong><br>Group hotspot · score ${r.score.toFixed(1)}`;
      const x = exposure?.byCode.get(code) ?? 0;
      return x > 0
        ? `<strong>${name}</strong><br>${formatCrore(x)} group exposure`
        : `<strong>${name}</strong><br>No group exposure`;
    },
    [byCode, names, exposure],
  );

  const groups = useMemo(() => hotspotGroups(rows), [rows]);
  const select = useCallback(
    (code: string) => {
      if (code.startsWith(GROUP_PREFIX)) {
        onOpen(code.slice(GROUP_PREFIX.length));
        return;
      }
      if (byCode.has(code)) onSelect(code);
    },
    [byCode, onOpen, onSelect],
  );

  const bubbles: MapBubble[] = useMemo(
    () =>
      overviewNodes(rows, centroids, openState, selected).map((n) => ({
        code: n.code,
        latLng: n.latLng,
        radius: n.diameter / 2,
        tooltip: n.tooltip,
        text: n.text,
        label: n.label,
        selected: n.selected,
      })),
    [rows, centroids, openState, selected],
  );

  // A new focus object zooms (0.6 s, or a jump with reduced motion).
  const focus: MapFocus | null = useMemo(() => {
    if (!moved) return null;
    const seconds = reducedMotion() ? 0 : DARK.zoomSeconds;
    const codes =
      openState === null
        ? []
        : (groups.find((g) => g.state === openState)?.codes ?? []);
    return {
      codes,
      seconds,
      padTopLeft: [60, 60],
      padBottomRight: [60, 60],
    };
  }, [moved, openState, groups]);

  return (
    <div className="relative">
      {boundariesLoad.status === "error" ? (
        <Placeholder
          text={`The map could not be drawn (${boundariesLoad.error.message}). The register lists the same hotspots.`}
        />
      ) : boundaries ? (
        <LeafletMap
          shapes={boundaries}
          views={NO_VIEWS}
          selected={selected}
          onSelect={select}
          colourOf={colourOf}
          opacityOf={opacityOf}
          tooltipOf={tooltipOf}
          heightClass={HEIGHT}
          tone="dark"
          zoomPosition="bottomright"
          bubbles={bubbles}
          focus={focus}
          label={`Map of India shaded by group exposure, with the ${rows.length} group hotspot districts in red${openState ? `; showing ${openState}` : ", grouped by state"}. The register lists the same districts.`}
        />
      ) : (
        <Placeholder text="Loading the map…" />
      )}
      {openState !== null && (
        <button
          type="button"
          onClick={() => onOpen(null)}
          className="absolute top-3 left-3 z-[500] rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium"
        >
          Show all India
        </button>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Shading shows lending and insurance exposure together, not hazard; only
        hotspots are Red. {MAP.attribution[0]}
      </p>
    </div>
  );
}
