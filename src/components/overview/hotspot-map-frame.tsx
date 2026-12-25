/**
 * The Overview map's height and caption, shared by the map and the space held for it while
 * Leaflet loads (ADR-096). With the register under the map, the held space keeps the cards
 * from jumping when the map arrives (CLS). No Leaflet here, so the page can import it.
 */
import { MAP } from "@/config";

export const HOTSPOT_MAP_HEIGHT =
  "h-[520px] xl:h-[calc(100vh-12rem)] xl:min-h-[640px]";

export function HotspotMapCaption() {
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Shading shows lending and insurance exposure together, not hazard; only
      hotspots are Red. {MAP.attribution[0]}
    </p>
  );
}

/** The map's frame while it loads: the same height and caption, so nothing below moves. */
export function HotspotMapLoading({
  text = "Loading the map…",
}: {
  text?: string;
}) {
  return (
    <div>
      <div
        className={`flex ${HOTSPOT_MAP_HEIGHT} w-full items-center justify-center rounded-md border border-border px-6 text-center text-sm text-muted-foreground`}
      >
        {text}
      </div>
      <HotspotMapCaption />
    </div>
  );
}
