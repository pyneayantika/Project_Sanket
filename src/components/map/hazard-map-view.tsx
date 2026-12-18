"use client";
/**
 * M1 Hazard Map (PRD M1, ROADMAP 3.2): choropleth with peril toggle, legend, tooltip,
 * side panel for a clicked district, table alternative and source attribution.
 * Follows the horizon and scenario in the header.
 */
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { MAP } from "@/config";
import { DistrictPanel } from "@/components/map/district-panel";
import { HazardTable } from "@/components/map/hazard-table";
import { MapLegend } from "@/components/map/map-legend";
import { PerilToggle } from "@/components/map/peril-toggle";
import {
  districtViews,
  escapeHtml,
  exposureByDistrict,
  greyPerils,
  type MapPeril,
} from "@/lib/hazard-map";
import { siBubbles } from "@/lib/insurance-scorecard";
import { formatCrore } from "@/lib/format";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  {
    ssr: false,
    loading: () => <MapPlaceholder text="Loading the map…" />,
  },
);

function MapPlaceholder({ text }: { text: string }) {
  return (
    <div className="flex h-[560px] w-full items-center justify-center rounded-md border border-border text-sm text-muted-foreground">
      {text}
    </div>
  );
}

export function HazardMapView() {
  const hazard = useAppStore((s) => s.hazard);
  const portfolio = useAppStore((s) => s.upload ?? s.demo);
  const horizon = useAppStore((s) => s.horizon);
  const scenario = useAppStore((s) => s.scenario);
  const results = useAppStore((s) => s.results);
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);

  const [peril, setPeril] = useState<MapPeril>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [showSi, setShowSi] = useState(false);

  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const views = useMemo(
    () =>
      hazard ? districtViews(hazard, horizon, scenario, peril) : new Map(),
    [hazard, horizon, scenario, peril],
  );
  const exposure = useMemo(
    () =>
      portfolio
        ? exposureByDistrict(portfolio.loans, portfolio.policies)
        : new Map(),
    [portfolio],
  );
  const giSi = useMemo(() => {
    const out = new Map<string, number>();
    for (const [code, e] of exposure) {
      const si = e.byEntity.GI ?? 0;
      if (si > 0) out.set(code, si);
    }
    return out;
  }, [exposure]);
  const bubbles = useMemo(
    () =>
      showSi && hazard
        ? siBubbles(giSi, hazard, MAP.bubbleMaxRadius).map((b) => ({
            code: b.code,
            latLng: b.latLng,
            radius: b.radius,
            tooltip: `${escapeHtml(views.get(b.code)?.name ?? b.code)}<br>GI sum insured ${formatCrore(b.si)}`,
          }))
        : [],
    [showSi, hazard, giSi, views],
  );
  const output =
    results.status === "ready"
      ? results.output
      : results.status === "idle"
        ? null
        : results.previous;
  const groupScores = useMemo(
    () =>
      new Map(output?.byDistrict.map((d) => [d.district_code, d.ewcrs]) ?? []),
    [output],
  );
  const missing = useMemo(() => greyPerils(views.values()), [views]);
  const withoutShape = useMemo(() => {
    if (!boundaries) return 0;
    const shaped = new Set(
      boundaries.features.map((f) => f.properties.district_code),
    );
    return [...views.keys()].filter((c) => !shaped.has(c)).length;
  }, [boundaries, views]);

  const selectedView = selected ? views.get(selected) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Hazard map</h1>
        <p className="text-sm text-muted-foreground">
          District hazard scores (0–100) for{" "}
          {horizon === "baseline"
            ? "the observed baseline"
            : `${horizon}, ${scenario} scenario`}
          . Change the horizon and scenario in the header.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <PerilToggle value={peril} onChange={setPeril} />
          {giSi.size > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={showSi}
                onChange={(e) => setShowSi(e.target.checked)}
              />
              Show GI sum insured
              <span className="text-xs text-muted-foreground">
                (circle area ∝ sum insured)
              </span>
            </label>
          )}
        </div>
        <MapLegend missing={missing} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-2">
          {boundariesLoad.status === "error" ? (
            <MapPlaceholder
              text={`The map could not be drawn (${boundariesLoad.error.message}). The table below has the same values.`}
            />
          ) : boundaries && hazard ? (
            <LeafletMap
              shapes={boundaries}
              views={views}
              selected={selected}
              onSelect={setSelected}
              bubbles={bubbles}
            />
          ) : (
            <MapPlaceholder text="Loading the map…" />
          )}
          <footer className="flex flex-col gap-1 text-xs text-muted-foreground">
            {withoutShape > 0 && (
              <p>
                {withoutShape} districts have no boundary of their own yet and
                appear in the table only (values from their parent district).
                Pale grey areas are outline only.
              </p>
            )}
            {MAP.attribution.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </footer>
        </div>
        <aside aria-label="Selected district">
          {selectedView ? (
            <DistrictPanel
              view={selectedView}
              exposure={exposure.get(selectedView.code)}
              groupScore={
                output
                  ? (groupScores.get(selectedView.code) ?? null)
                  : undefined
              }
              onClose={() => setSelected(null)}
            />
          ) : (
            <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
              Click a district on the map, or a name in the table, to see its
              scores and the group&apos;s exposure there.
            </p>
          )}
        </aside>
      </div>

      <section
        aria-labelledby="hazard-table-title"
        className="flex flex-col gap-2"
      >
        <h2 id="hazard-table-title" className="text-lg font-semibold">
          Table view
        </h2>
        {hazard ? (
          <HazardTable
            views={views}
            peril={peril}
            onSelect={setSelected}
            giSi={giSi}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Loading data…</p>
        )}
      </section>
    </div>
  );
}
