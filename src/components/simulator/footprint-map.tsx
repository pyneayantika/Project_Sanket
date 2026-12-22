"use client";
/**
 * Event map (ROADMAP 4.1, ADR-085, EventSimulatorScreen): the footprint in the tab accent, the
 * rest as land; the map zooms to the event. Once the event has run, circles sized by event loss
 * mark the largest losses and arcs join the selected district to the others hit by the same
 * event (not a flow of money). While setting up, a click adds or removes a district; the
 * pickers in the side panel do the same from the keyboard.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo } from "react";
import { MAP } from "@/config";
import type {
  MapBubble,
  MapFocus,
  MapLine,
} from "@/components/map/leaflet-map";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import type { DistrictInfo } from "@/lib/event";
import { eventArcs, type LossNode } from "@/lib/event-stage";
import { formatCrore } from "@/lib/format";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

const HEIGHT = "h-[520px] lg:h-[760px]";

function Placeholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${HEIGHT} w-full items-center justify-center rounded-md border border-border text-sm text-muted-foreground`}
    >
      {text}
    </div>
  );
}

const NO_VIEWS = new Map<string, DistrictView>();
const DARK = MAP.eventDark;

export function FootprintMap({
  districts,
  footprint,
  onToggle,
  editing,
  nodes = [],
  selected = null,
  onSelect,
  focus = null,
}: {
  districts: readonly DistrictInfo[];
  footprint: readonly string[];
  onToggle: (code: string) => void;
  /** Setting up: clicks add or remove districts. Otherwise a click picks a district. */
  editing: boolean;
  nodes?: readonly LossNode[];
  selected?: string | null;
  onSelect?: (code: string) => void;
  focus?: MapFocus | null;
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const byCode = useMemo(
    () => new Map(districts.map((d) => [d.district_code, d])),
    [districts],
  );
  const inside = useMemo(() => new Set(footprint), [footprint]);
  const colourOf = useCallback(
    (code: string | null) =>
      code !== null && inside.has(code) ? DARK.accent : DARK.land,
    [inside],
  );
  const opacityOf = useCallback(
    (code: string | null) =>
      code !== null && inside.has(code)
        ? DARK.footprintOpacity
        : DARK.landOpacity,
    [inside],
  );
  const tooltipOf = useCallback(
    (code: string) => {
      const d = byCode.get(code);
      if (!d) return "";
      const where = inside.has(code)
        ? "In the footprint"
        : "Outside the footprint";
      const hint = editing
        ? inside.has(code)
          ? " · click to remove"
          : " · click to add"
        : "";
      return `<strong>${escapeHtml(d.district_name)}</strong>, ${escapeHtml(d.state_name)}<br>${where}${hint}`;
    },
    [byCode, inside, editing],
  );
  const onClick = useCallback(
    (code: string) => {
      if (!byCode.has(code)) return;
      if (editing) onToggle(code);
      else onSelect?.(code);
    },
    [byCode, editing, onToggle, onSelect],
  );
  const bubbles: MapBubble[] = useMemo(
    () =>
      nodes.map((n) => ({
        code: n.code,
        latLng: n.latLng,
        radius: n.diameter / 2,
        tooltip: `${escapeHtml(n.label)}<br>Event loss ${formatCrore(n.loss)}`,
        label: n.label,
        fill: n.selected ? DARK.nodeSelected : DARK.accent,
        stroke: DARK.nodeOutline,
        weight: 2,
        fillOpacity: 1,
      })),
    [nodes],
  );
  const lines: MapLine[] = useMemo(
    () =>
      eventArcs(nodes).map((points) => ({
        points,
        colour: DARK.accent,
        opacity: DARK.arcOpacity,
      })),
    [nodes],
  );

  if (boundariesLoad.status === "error")
    return (
      <Placeholder
        text={`The map could not be drawn (${boundariesLoad.error.message}). Use the state and district pickers.`}
      />
    );
  if (!boundaries) return <Placeholder text="Loading the map…" />;
  return (
    <LeafletMap
      shapes={boundaries}
      views={NO_VIEWS}
      selected={editing ? null : selected}
      onSelect={onClick}
      colourOf={colourOf}
      opacityOf={opacityOf}
      tooltipOf={tooltipOf}
      heightClass={HEIGHT}
      tone="dark"
      zoomPosition="topright"
      bubbles={bubbles}
      lines={lines}
      focus={focus}
      label={
        editing
          ? `Event footprint map: ${footprint.length} districts selected. Click a district to add or remove it; the pickers in the side panel do the same.`
          : `Event map: ${footprint.length} districts in the footprint. Circles mark the largest event losses; lines join the selected district to the others hit by the same event. The tables below have the same values.`
      }
    />
  );
}
