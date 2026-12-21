"use client";
import { MAP } from "@/config";
import { PerilIcon } from "@/components/map/peril-icon";
import { MAP_PERILS, type MapPeril } from "@/lib/hazard-map";

/** Heat · Rain · Cyclone · All perils (max), as a radio group; a column over wide maps. */
export function PerilToggle({
  value,
  onChange,
}: {
  value: MapPeril;
  onChange: (peril: MapPeril) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1 glass-panel rounded-xl p-1.5 lg:w-24 lg:flex-col">
      <legend className="sr-only">Peril</legend>
      {MAP_PERILS.map((p) => (
        <label
          key={p}
          className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-2 text-xs has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-foreground lg:flex-col lg:px-1 lg:text-center ${
            value === p
              ? "bg-brand font-medium text-brand-foreground"
              : "text-foreground hover:bg-muted"
          }`}
        >
          <input
            type="radio"
            name="peril"
            value={p}
            checked={value === p}
            onChange={() => onChange(p)}
            className="sr-only"
          />
          <PerilIcon peril={p} live={value === p} />
          <span>{MAP.perilLabels[p]}</span>
        </label>
      ))}
    </fieldset>
  );
}
