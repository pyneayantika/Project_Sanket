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

export type LeafletMapProps = {
  shapes: DistrictShapes;
  views: Map<string, DistrictView>;
  selected: string | null;
  onSelect: (code: string) => void;
};

function styleFor(
  feature: DistrictShape | undefined,
  views: Map<string, DistrictView>,
  selected: string | null,
): L.PathOptions {
  const code = feature?.properties.district_code ?? null;
  const view = code ? views.get(code) : undefined;
  const isSelected = code !== null && code === selected;
  return {
    fillColor: fillColour(view),
    fillOpacity: MAP.fillOpacity,
    color: isSelected ? MAP.colours.selected : MAP.colours.outline,
    weight: isSelected ? 2.5 : 0.4,
  };
}

export function LeafletMap({
  shapes,
  views,
  selected,
  onSelect,
}: LeafletMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  // Latest props for the handlers bound once at creation.
  const latest = useRef({ views, selected, onSelect });
  useEffect(() => {
    latest.current = { views, selected, onSelect };
  }, [views, selected, onSelect]);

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
      style: (f) =>
        styleFor(
          f as unknown as DistrictShape,
          latest.current.views,
          latest.current.selected,
        ),
      onEachFeature: (f, lyr) => {
        const code = (f as unknown as DistrictShape).properties.district_code;
        if (!code) return;
        lyr.bindTooltip(
          () => {
            const view = latest.current.views.get(code);
            return view ? tooltipHtml(view) : "";
          },
          { sticky: true },
        );
        lyr.on("click", () => latest.current.onSelect(code));
      },
    }).addTo(map);
    layer.current = geo;
    const bounds = geo.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds);
    return () => {
      layer.current = null;
      map.remove();
    };
  }, [shapes]);

  useEffect(() => {
    layer.current?.setStyle((f) =>
      styleFor(f as unknown as DistrictShape, views, selected),
    );
  }, [views, selected]);

  return (
    <div
      ref={container}
      className="h-[560px] w-full rounded-md border border-border"
      style={{ background: MAP.colours.background }}
      role="img"
      aria-label="Map of India's districts coloured by climate hazard score. The table below lists the same values."
    />
  );
}
