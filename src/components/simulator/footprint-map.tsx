"use client";
/**
 * Footprint map for the Event Simulator (ROADMAP 4.1): districts in the footprint are blue,
 * the rest light grey; a click adds or removes a district. The state and district pickers
 * next to it do the same from the keyboard.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo } from "react";
import { MAP } from "@/config";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import type { DistrictInfo } from "@/lib/event";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

function Placeholder({ text }: { text: string }) {
  return (
    <div className="flex h-[480px] w-full items-center justify-center rounded-md border border-border text-sm text-muted-foreground">
      {text}
    </div>
  );
}

const NO_VIEWS = new Map<string, DistrictView>();

export function FootprintMap({
  districts,
  footprint,
  onToggle,
}: {
  districts: readonly DistrictInfo[];
  footprint: readonly string[];
  onToggle: (code: string) => void;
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
      code === null || !byCode.has(code)
        ? MAP.colours.notAnalysed
        : inside.has(code)
          ? MAP.colours.footprint
          : MAP.colours.outsideFootprint,
    [byCode, inside],
  );
  const tooltipOf = useCallback(
    (code: string) => {
      const d = byCode.get(code);
      if (!d) return "";
      const action = inside.has(code)
        ? "In the footprint · click to remove"
        : "Click to add";
      return `<strong>${escapeHtml(d.district_name)}</strong>, ${escapeHtml(d.state_name)}<br>${action}`;
    },
    [byCode, inside],
  );
  const onSelect = useCallback(
    (code: string) => {
      if (byCode.has(code)) onToggle(code);
    },
    [byCode, onToggle],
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
      selected={null}
      onSelect={onSelect}
      colourOf={colourOf}
      tooltipOf={tooltipOf}
      heightClass="h-[480px]"
      label={`Event footprint map: ${footprint.length} districts selected. Click a district to add or remove it; the pickers beside the map do the same.`}
    />
  );
}
