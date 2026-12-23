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
import {
  bandFillOpacity,
  escapeHtml,
  fillColour,
  tooltipHtml,
  type DistrictView,
} from "@/lib/hazard-map";

/** A circle at a district centre (GI sum insured, ADR-052). Tooltip is escaped HTML. */
export type MapBubble = {
  code: string;
  latLng: [number, number];
  radius: number;
  tooltip: string;
  /** Overrides for the Event Simulator's loss circles (ADR-085); default: the bubble look. */
  fill?: string;
  stroke?: string;
  weight?: number;
  fillOpacity?: number;
  /** Plain text shown beside the circle at all times (escaped here). */
  label?: string;
  /**
   * Short text inside the circle (Overview groups and pins, ADR-087). The circle is then a
   * keyboard-focusable marker named by `tooltip` (plain text, escaped here).
   */
  text?: string;
  /** With `text`: drawn as the selected one. */
  selected?: boolean;
};

/** A line over the fills that takes no clicks (Event Simulator arcs, ADR-085). */
export type MapLine = {
  points: readonly (readonly [number, number])[];
  colour: string;
  opacity: number;
};

/** Districts to zoom to, and how long the zoom takes; `seconds: 0` jumps. */
export type MapFocus = {
  codes: readonly string[];
  seconds: number;
  /** Pixels kept clear at the top-left and bottom-right (floating cards). */
  padTopLeft?: [number, number];
  padBottomRight?: [number, number];
};

export type LeafletMapProps = {
  shapes: DistrictShapes;
  views: Map<string, DistrictView>;
  selected: string | null;
  onSelect: (code: string) => void;
  /** Fill per district code; defaults to the view's hazard band colour. */
  colourOf?: (code: string | null) => string;
  /** Fill opacity per district code, with `colourOf`; defaults to MAP.fillOpacity. */
  opacityOf?: (code: string | null) => number;
  /** Tooltip HTML (already escaped); defaults to the hazard tooltip. Empty string: none. */
  tooltipOf?: (code: string) => string;
  /** Tailwind height class; defaults to the full map height. */
  heightClass?: string;
  /** Accessible description; defaults to the hazard map's. */
  label?: string;
  /** Optional circles drawn over the fills; empty or absent draws none. */
  bubbles?: readonly MapBubble[];
  /** "dark" for tabs in the dashboard look (ADR-083); read once, when the map is made. */
  tone?: "light" | "dark";
  /** Lines drawn between the fills and the circles. */
  lines?: readonly MapLine[];
  /** Where the dark map's zoom buttons sit; default bottom left. */
  zoomPosition?: L.ControlPosition;
  /** Zoom to these districts each time a new focus object is passed. */
  focus?: MapFocus | null;
};

type Paint = Pick<
  LeafletMapProps,
  "views" | "selected" | "colourOf" | "opacityOf" | "tone"
>;

function styleFor(
  feature: DistrictShape | undefined,
  { views, selected, colourOf, opacityOf, tone }: Paint,
): L.PathOptions {
  const code = feature?.properties.district_code ?? null;
  const view = code ? views.get(code) : undefined;
  const isSelected = code !== null && code === selected;
  const dark = tone === "dark";
  const lines = dark ? MAP.darkColours : MAP.colours;
  return {
    fillColor: colourOf
      ? colourOf(code)
      : view
        ? fillColour(view)
        : lines.notAnalysed,
    fillOpacity:
      colourOf && opacityOf
        ? opacityOf(code)
        : dark && !colourOf
          ? bandFillOpacity(view)
          : MAP.fillOpacity,
    color: isSelected ? lines.selected : lines.outline,
    weight: isSelected ? 2.5 : 0.4,
  };
}

/**
 * A circular ripple at the clicked point (ADR-095), in place of the browser's focus box
 * around the district. Decoration only: hidden from screen readers, takes no clicks, and
 * not drawn when the user asks for reduced motion.
 */
export function showRipple(map: L.Map, at: L.Point): HTMLElement | null {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
    return null;
  const { durationMs, delayMs, sizePx } = MAP.ripple;
  const el = L.DomUtil.create("div", "sanket-ripple", map.getContainer());
  el.setAttribute("aria-hidden", "true");
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  el.style.setProperty("--ripple-ms", `${durationMs}ms`);
  el.style.setProperty("--ripple-delay", `${delayMs}ms`);
  el.style.setProperty("--ripple-size", `${sizePx}px`);
  window.setTimeout(() => el.remove(), durationMs + delayMs + 100);
  return el;
}

const DEFAULT_LABEL =
  "Map of India's districts coloured by climate hazard score. The table below lists the same values.";

export function LeafletMap({
  shapes,
  views,
  selected,
  onSelect,
  colourOf,
  opacityOf,
  tooltipOf,
  heightClass = "h-[560px]",
  label = DEFAULT_LABEL,
  bubbles,
  tone = "light",
  lines,
  focus,
  zoomPosition = "bottomleft",
}: LeafletMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const lineLayer = useRef<L.LayerGroup | null>(null);
  const bubbleLayer = useRef<L.LayerGroup | null>(null);
  // Latest props for the handlers bound once at creation.
  const latest = useRef({
    views,
    selected,
    onSelect,
    colourOf,
    tooltipOf,
    tone,
    zoomPosition,
  });
  useEffect(() => {
    latest.current = {
      views,
      selected,
      onSelect,
      colourOf,
      tooltipOf,
      tone,
      zoomPosition,
    };
  }, [views, selected, onSelect, colourOf, tooltipOf, tone, zoomPosition]);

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
    if (latest.current.tone === "dark")
      map.zoomControl.setPosition(latest.current.zoomPosition);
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
        lyr.on("click", (e) => {
          latest.current.onSelect(code);
          showRipple(map, (e as L.LeafletMouseEvent).containerPoint);
        });
      },
    }).addTo(map);
    layer.current = geo;
    mapRef.current = map;
    lineLayer.current = L.layerGroup().addTo(map);
    bubbleLayer.current = L.layerGroup().addTo(map);
    const bounds = geo.getBounds();
    // No animation: an animated zoom still running when the page is left makes Leaflet
    // read a removed map ("_leaflet_pos" of undefined); seen once during the V-09 e2e run.
    // The dark map has controls along its top edge when wide: start the country below them.
    const top =
      latest.current.tone === "dark" && map.getSize().x >= 640 ? 72 : 0;
    if (bounds.isValid())
      map.fitBounds(bounds, { animate: false, paddingTopLeft: [0, top] });
    return () => {
      layer.current = null;
      lineLayer.current = null;
      bubbleLayer.current = null;
      mapRef.current = null;
      // Stop a running zoom first: Leaflet would read the removed map (see above).
      map.stop();
      map.remove();
    };
  }, [shapes]);

  useEffect(() => {
    layer.current?.setStyle((f) =>
      styleFor(f as unknown as DistrictShape, {
        views,
        selected,
        colourOf,
        opacityOf,
        tone,
      }),
    );
  }, [views, selected, colourOf, opacityOf, tone]);

  useEffect(() => {
    const map = mapRef.current;
    const geo = layer.current;
    if (!map || !geo || !focus) return;
    const wanted = new Set(focus.codes);
    let bounds: L.LatLngBounds | null = null;
    geo.eachLayer((lyr) => {
      const f = (lyr as L.Polygon).feature as unknown as
        DistrictShape | undefined;
      const code = f?.properties.district_code;
      if (!code || (wanted.size > 0 && !wanted.has(code))) return;
      const b = (lyr as L.Polygon).getBounds();
      bounds = bounds
        ? bounds.extend(b)
        : L.latLngBounds(b.getSouthWest(), b.getNorthEast());
    });
    const target = bounds as L.LatLngBounds | null;
    if (!target?.isValid()) return;
    const options = {
      paddingTopLeft: focus.padTopLeft ?? [0, 0],
      paddingBottomRight: focus.padBottomRight ?? [0, 0],
    } satisfies L.FitBoundsOptions;
    map.stop();
    if (focus.seconds > 0)
      map.flyToBounds(target, { ...options, duration: focus.seconds });
    else map.fitBounds(target, { ...options, animate: false });
  }, [focus, shapes]);

  useEffect(() => {
    const group = lineLayer.current;
    if (!group) return;
    group.clearLayers();
    for (const line of lines ?? [])
      L.polyline(line.points as unknown as L.LatLngExpression[], {
        color: line.colour,
        opacity: line.opacity,
        weight: 2,
        interactive: false,
        className: "sanket-arc",
      }).addTo(group);
  }, [lines, shapes]);

  useEffect(() => {
    const group = bubbleLayer.current;
    if (!group) return;
    group.clearLayers();
    const colour =
      tone === "dark" ? MAP.darkColours.bubble : MAP.colours.bubble;
    for (const b of bubbles ?? []) {
      if (b.text !== undefined) {
        const d = b.radius * 2;
        const pin = L.marker(b.latLng, {
          icon: L.divIcon({
            className: `sanket-pin${b.selected ? " sanket-pin-on" : ""}`,
            html: `<span aria-hidden="true">${escapeHtml(b.text)}</span>`,
            iconSize: [d, d],
            iconAnchor: [d / 2, d / 2],
          }),
          keyboard: true,
          title: b.tooltip,
          alt: b.tooltip,
          riseOnHover: true,
        }).on("click keypress", (e) => {
          const key = (e as L.LeafletKeyboardEvent).originalEvent?.key;
          if (e.type === "keypress" && key !== "Enter" && key !== " ") return;
          latest.current.onSelect(b.code);
        });
        if (b.label)
          pin.bindTooltip(escapeHtml(b.label), {
            permanent: true,
            direction: "right",
            offset: [b.radius, 0],
            className: "sanket-node-label",
          });
        pin.addTo(group);
        const el = pin.getElement();
        el?.setAttribute("role", "button");
        el?.setAttribute("aria-label", b.tooltip);
        if (b.selected) el?.setAttribute("aria-pressed", "true");
        continue;
      }
      const marker = L.circleMarker(b.latLng, {
        radius: b.radius,
        color: b.stroke ?? colour,
        weight: b.weight ?? 1,
        opacity: 1,
        fillColor: b.fill ?? colour,
        fillOpacity: b.fillOpacity ?? MAP.bubbleFillOpacity,
        className: "sanket-bubble",
      })
        .bindTooltip(b.label ? escapeHtml(b.label) : b.tooltip, {
          permanent: Boolean(b.label),
          direction: b.label ? "right" : "auto",
          offset: b.label ? [b.radius, 0] : [0, 0],
          className: b.label ? "sanket-node-label" : "",
        })
        .on("click", () => latest.current.onSelect(b.code));
      marker.addTo(group);
    }
  }, [bubbles, shapes, tone]);

  return (
    <div
      ref={container}
      className={`${heightClass} isolate w-full rounded-md border border-border`}
      style={{
        background: (tone === "dark" ? MAP.darkColours : MAP.colours)
          .background,
      }}
      role="region"
      aria-label={label}
    />
  );
}
