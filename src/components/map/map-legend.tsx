import { MAP, RAG } from "@/config";
import type { Peril } from "@/config";
import { noDataLabels } from "@/lib/hazard-map";

function Swatch({ colour }: { colour: string }) {
  return (
    <span
      aria-hidden
      className="inline-block size-3.5 rounded-sm border border-border"
      style={{ backgroundColor: colour }}
    />
  );
}

/** RAG legend for the 0–100 score, plus grey for each peril without reliable data in view. */
export function MapLegend({ missing }: { missing: readonly Peril[] }) {
  const items = [
    { colour: MAP.colours.green, label: `Green: below ${RAG.greenBelow}` },
    {
      colour: MAP.colours.amber,
      label: `Amber: ${RAG.amberMin}–${RAG.amberMax}`,
    },
    { colour: MAP.colours.red, label: `Red: above ${RAG.redAbove}` },
    ...noDataLabels(missing).map((label) => ({
      colour: MAP.colours.noData,
      label,
    })),
  ];
  return (
    <div className="flex flex-col gap-1 text-xs">
      <p className="font-medium">Hazard score (0–100)</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Map legend">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-1.5">
            <Swatch colour={i.colour} />
            {i.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
