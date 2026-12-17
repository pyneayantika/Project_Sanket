import { MAP } from "@/config";
import type { RagBand } from "@/engine/hazard";
import { BAND_LABELS } from "@/lib/overview";

/** RAG band as a coloured dot plus its name, so colour is never the only signal. */
export function BandBadge({ band }: { band: RagBand | null }) {
  const label = band ? BAND_LABELS[band] : "No score";
  const colour = band ? MAP.colours[band] : MAP.colours.noData;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium">
      <span
        aria-hidden
        className="inline-block size-2.5 rounded-full"
        style={{ background: colour }}
      />
      {label}
    </span>
  );
}
