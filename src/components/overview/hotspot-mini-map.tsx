"use client";
/**
 * Mini-map of group hotspots (PRD M4). Leaflet and the boundary file load only once this
 * component mounts, below the KPIs (ADR-049); the hotspot table carries the same list.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo } from "react";
import { MAP } from "@/config";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import { hotspotFill, type HotspotRow } from "@/lib/overview";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

const HEIGHT = "h-[320px]";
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

export function HotspotMiniMap({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly HotspotRow[];
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const byCode = useMemo(() => new Map(rows.map((r) => [r.code, r])), [rows]);
  const codes = useMemo(() => new Set(byCode.keys()), [byCode]);
  const colourOf = useCallback(
    (code: string | null) => hotspotFill(code, codes),
    [codes],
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
  const tooltipOf = useCallback(
    (code: string) => {
      const r = byCode.get(code);
      const name = escapeHtml(r?.name ?? names.get(code) ?? code);
      return r
        ? `<strong>${name}</strong><br>Group hotspot · score ${r.score.toFixed(1)}`
        : `<strong>${name}</strong><br>Not a group hotspot`;
    },
    [byCode, names],
  );
  const select = useCallback(
    (code: string) => {
      if (codes.has(code)) onSelect(code);
    },
    [codes, onSelect],
  );

  return (
    <div className="flex flex-col gap-2">
      {boundariesLoad.status === "error" ? (
        <Placeholder
          text={`The map could not be drawn (${boundariesLoad.error.message}). The table lists the same hotspots.`}
        />
      ) : boundaries ? (
        <LeafletMap
          shapes={boundaries}
          views={NO_VIEWS}
          selected={selected}
          onSelect={select}
          colourOf={colourOf}
          tooltipOf={tooltipOf}
          heightClass={HEIGHT}
          label={`Map of India with the ${rows.length} group hotspot districts in red. The table lists the same districts.`}
        />
      ) : (
        <Placeholder text="Loading the map…" />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-sm"
            style={{ background: MAP.colours.red }}
          />
          Group hotspot
        </span>
        <Link href="/map" className="underline underline-offset-2">
          Open the hazard map
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">{MAP.attribution[0]}</p>
    </div>
  );
}
