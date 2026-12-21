import type { MapPeril } from "@/lib/hazard-map";

const PATHS: Record<MapPeril, string> = {
  all: "M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
  heat: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z",
  rain: "M7 13a4 4 0 1 1 1-8 5 5 0 0 1 9 2 3 3 0 0 1 0 6zM8 17l-1 3M12 17l-1 3M16 17l-1 3",
  cyclone:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 9c0-4 4-5 8-4M12 15c0 4-4 5-8 4",
};

/** Line icon for a peril; always shown with its name, so it is hidden from screen readers. */
export function PerilIcon({
  peril,
  live = false,
}: {
  peril: MapPeril;
  /** The chosen peril moves in its own way (globals.css). */
  live?: boolean;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`size-5 shrink-0 fill-none stroke-current stroke-[1.6] ${live ? `icon-${peril}` : ""}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[peril]} />
    </svg>
  );
}
