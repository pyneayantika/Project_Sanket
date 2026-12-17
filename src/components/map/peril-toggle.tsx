"use client";
import { MAP } from "@/config";
import { MAP_PERILS, type MapPeril } from "@/lib/hazard-map";

/** Heat · Rain · Cyclone · All perils (max), as a radio group. */
export function PerilToggle({
  value,
  onChange,
}: {
  value: MapPeril;
  onChange: (peril: MapPeril) => void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">Peril</legend>
      {MAP_PERILS.map((p) => (
        <label
          key={p}
          className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
            value === p
              ? "border-brand bg-brand text-white"
              : "border-border bg-background text-foreground"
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
          {MAP.perilLabels[p]}
        </label>
      ))}
    </fieldset>
  );
}
