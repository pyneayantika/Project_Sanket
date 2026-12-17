"use client";
/**
 * Group hotspots (METHODOLOGY §6.5) with the entity breakdown (PRD M4). A tick marks each
 * entity for which the district is in its top decile of exposure (A-24).
 */
import { ENTITIES, ENTITY_LABELS } from "@/config";
import { BandBadge } from "@/components/kpi/band-badge";
import { formatCrore } from "@/lib/format";
import type { HotspotRow } from "@/lib/overview";

export function HotspotTable({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly HotspotRow[];
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
        No group hotspots: no Red district is in the top decile of exposure for
        two or more entities.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">
          Group hotspots, largest exposure first, with exposure by entity. ✓
          marks the entities for which the district is in their top 10% by
          exposure.
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              District
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Group score
            </th>
            {ENTITIES.map((e) => (
              <th key={e} scope="col" className="py-2 pr-3 font-medium">
                {ENTITY_LABELS[e]}
              </th>
            ))}
            <th scope="col" className="py-2 font-medium">
              Total exposure
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isSelected = r.code === selected;
            return (
              <tr
                key={r.code}
                aria-selected={isSelected}
                className={`border-b border-border ${isSelected ? "bg-muted" : ""}`}
              >
                <th scope="row" className="py-2 pr-3 font-normal">
                  <button
                    type="button"
                    onClick={() => onSelect(r.code)}
                    className="text-left underline-offset-2 hover:underline"
                  >
                    <span className="font-medium">{r.name}</span>
                    {r.state && (
                      <span className="block text-xs text-muted-foreground">
                        {r.state}
                      </span>
                    )}
                  </button>
                </th>
                <td className="py-2 pr-3">
                  <span className="mr-2">{r.score.toFixed(1)}</span>
                  <BandBadge band={r.band} />
                </td>
                {r.byEntity.map((e) => (
                  <td key={e.entity} className="py-2 pr-3">
                    {formatCrore(e.exposure)}
                    {e.topDecile && (
                      <span
                        className="ml-1"
                        title="In this entity's top 10% of districts by exposure"
                      >
                        ✓<span className="sr-only"> top 10%</span>
                      </span>
                    )}
                  </td>
                ))}
                <td className="py-2">{formatCrore(r.exposure)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
