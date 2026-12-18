"use client";
/**
 * Leaflet choropleth without react-leaflet (ADR-047). Created once per boundary set;
 * the view (scores, colours, selection) restyles the existing layer. No basemap tiles,
 * so the page fetches nothing from third-party hosts. Load with next/dynamic, ssr: false.
 */
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MAP } from "@/config";
import type { DistrictShape, DistrictShapes } from "@/data/loaders";
import { fillColour, tooltipHtml, type DistrictView } from "@/lib/hazard-map";

/** A circle at a district centre (GI sum insured, ADR-052). Tooltip is escaped HTML. */
export type MapBubble = {
  code: string;
  latLng: [number, number];
  radius: number;
  tooltip: string;
};

export type LeafletMapProps = {
  shapes: DistrictShapes;
  views: Map<string, DistrictView>;
  selected: string | null;
  onSelect: (code: string) => void;
  /** Fill per district code; defaults to the view's hazard band colour. */
  colourOf?: (code: string | null) => string;
  /** Tooltip HTML (already escaped); defaults to the hazard tooltip. Empty string: none. */
  tooltipOf?: (code: string) => string;
  /** Tailwind height class; defaults to the full map height. */
  heightClass?: string;
  /** Accessible description; defaults to the hazard map's. */
  label?: string;
  /** Optional circles drawn over the fills; empty or absent draws none. */
  bubbles?: readonly MapBubble[];
};

type Paint = Pick<LeafletMapProps, "views" | "selected" | "colourOf">;

function styleFor(
  feature: DistrictShape | undefined,
  { views, selected, colourOf }: Paint,
): L.PathOptions {
  const code = feature?.properties.district_code ?? null;
  const view = code ? views.get(code) : undefined;
  const isSelected = code !== null && code === selected;
  return {
    fillColor: colourOf ? colourOf(code) : fillColour(view),
    fillOpacity: MAP.fillOpacity,
    color: isSelected ? MAP.colours.selected : MAP.colours.outline,
    weight: isSelected ? 2.5 : 0.4,
  };
}

const DEFAULT_LABEL =
  "Map of India's districts coloured by climate hazard score. The table below lists the same values.";

export function LeafletMap({
  shapes,
  views,
  selected,
  onSelect,
  colourOf,
  tooltipOf,
  heightClass = "h-[560px]",
  label = DEFAULT_LABEL,
  bubbles,
}: LeafletMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const bubbleLayer = useRef<L.LayerGroup | null>(null);
  // Latest props for the handlers bound once at creation.
  const latest = useRef({ views, selected, onSelect, colourOf, tooltipOf });
  useEffect(() => {
    latest.current = { views, selected, onSelect, colourOf, tooltipOf };
  }, [views, selected, onSelect, colourOf, tooltipOf]);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      attributionControl: false,
      zoomSnap: 0.25,
      minZoom: 3,
      maxZoom: 10,
      maxBounds: L.latLngBounds(MAP.initialBounds).pad(0.5),
      preferCanvas: false,
    });
    map.fitBounds(MAP.initialBounds);
    const geo = L.geoJSON(shapes as unknown as GeoJSON.FeatureCollection, {
      style: (f) => styleFor(f as unknown as DistrictShape, latest.current),
      onEachFeature: (f, lyr) => {
        const code = (f as unknown as DistrictShape).properties.district_code;
        if (!code) return;
        lyr.bindTooltip(
          () => {
            const { tooltipOf: custom, views: current } = latest.current;
            if (custom) return custom(code);
            const view = current.get(code);
            return view ? tooltipHtml(view) : "";
          },
          { sticky: true },
        );
        lyr.on("click", () => latest.current.onSelect(code));
      },
    }).addTo(map);
    layer.current = geo;
    bubbleLayer.current = L.layerGroup().addTo(map);
    const bounds = geo.getBounds();
    // No animation: an animated zoom still running when the page is left makes Leaflet
    // read a removed map ("_leaflet_pos" of undefined); seen once during the V-09 e2e run.
    if (bounds.isValid()) map.fitBounds(bounds, { animate: false });
    return () => {
      layer.current = null;
      bubbleLayer.current = null;
      map.remove();
    };
  }, [shapes]);

  useEffect(() => {
    layer.current?.setStyle((f) =>
      styleFor(f as unknown as DistrictShape, { views, selected, colourOf }),
    );
  }, [views, selected, colourOf]);

  useEffect(() => {
    const group = bubbleLayer.current;
    if (!group) return;
    group.clearLayers();
    for (const b of bubbles ?? []) {
      L.circleMarker(b.latLng, {
        radius: b.radius,
        color: MAP.colours.bubble,
        weight: 1,
        fillColor: MAP.colours.bubble,
        fillOpacity: MAP.bubbleFillOpacity,
        className: "sanket-bubble",
      })
        .bindTooltip(b.tooltip)
        .on("click", () => latest.current.onSelect(b.code))
        .addTo(group);
    }
  }, [bubbles, shapes]);

  return (
    <div
      ref={container}
      className={`${heightClass} w-full rounded-md border border-border`}
      style={{ background: MAP.colours.background }}
      role="region"
      aria-label={label}
    />
  );
}
