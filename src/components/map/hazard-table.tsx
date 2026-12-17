"use client";
import { useMemo, useState } from "react";
import { MAP, PERILS } from "@/config";
import { formatCrore } from "@/lib/format";
import type { DistrictView, MapPeril } from "@/lib/hazard-map";

const bandLabel = { green: "Green", amber: "Amber", red: "Red" } as const;
const cell = (s: number | null, label: string) =>
  s === null ? label : s.toFixed(1);

/** Table alternative to the map: every district, searchable, highest score first. */
export function HazardTable({
  views,
  peril,
  onSelect,
  giSi,
}: {
  views: Map<string, DistrictView>;
  peril: MapPeril;
  onSelect: (code: string) => void;
  /** GI sum insured per district; the column shows when given and non-empty. */
  giSi?: ReadonlyMap<string, number>;
}) {
  const showSi = (giSi?.size ?? 0) > 0;
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...views.values()]
      .filter(
        (v) =>
          !q ||
          v.name.toLowerCase().includes(q) ||
          v.state.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name),
      );
  }, [views, query]);

  return (
    <div className="flex flex-col gap-2">
      <label className="flex max-w-sm flex-col gap-1 text-xs text-muted-foreground">
        Find a district or state
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
        />
      </label>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {rows.length} districts
      </p>
      <div className="max-h-[480px] overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Hazard scores by district, {MAP.perilLabels[peril]}, highest first
          </caption>
          <thead className="sticky top-0 bg-muted text-left">
            <tr>
              <th scope="col" className="px-3 py-2">
                District
              </th>
              <th scope="col" className="px-3 py-2">
                State
              </th>
              {peril === "all" && (
                <th scope="col" className="px-3 py-2 text-right">
                  {MAP.perilLabels.all}
                </th>
              )}
              <th scope="col" className="px-3 py-2">
                Band
              </th>
              {PERILS.map((p) => (
                <th key={p} scope="col" className="px-3 py-2 text-right">
                  {MAP.perilLabels[p]}
                </th>
              ))}
              <th scope="col" className="px-3 py-2">
                Confidence
              </th>
              {showSi && (
                <th scope="col" className="px-3 py-2 text-right">
                  GI sum insured
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.code} className="border-t border-border">
                <th scope="row" className="px-3 py-1.5 text-left font-normal">
                  <button
                    type="button"
                    className="text-left underline-offset-2 hover:underline"
                    onClick={() => onSelect(v.code)}
                  >
                    {v.name}
                  </button>
                </th>
                <td className="px-3 py-1.5">{v.state}</td>
                {peril === "all" && (
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {v.score === null
                      ? MAP.noDataLabel(v.missing.join(", "))
                      : v.score.toFixed(1)}
                  </td>
                )}
                <td className="px-3 py-1.5">
                  {v.band ? bandLabel[v.band] : "No data"}
                </td>
                {PERILS.map((p) => (
                  <td key={p} className="px-3 py-1.5 text-right tabular-nums">
                    {cell(v.perils[p], MAP.noDataLabel(p))}
                  </td>
                ))}
                <td className="px-3 py-1.5">{v.confidence}</td>
                {showSi && (
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatCrore(giSi?.get(v.code) ?? 0)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
