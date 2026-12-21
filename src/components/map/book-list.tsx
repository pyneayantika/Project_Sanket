"use client";
/**
 * The group's books beside the map (ADR-083): exposure, score and RAG split per segment, all
 * from the engine output (METHODOLOGY §6.5, §6.6). Choosing one draws its exposure circles.
 */
import { InfoRef } from "@/components/kpi/info-ref";
import { BandBadge } from "@/components/kpi/band-badge";
import { MAP, SEGMENTS } from "@/config";
import type { SegmentCode } from "@/config/segments";
import type { EngineOutput } from "@/engine";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  BAR_PART_COLOURS,
  BAR_PART_LABELS,
  BAR_PARTS,
  overviewKpis,
} from "@/lib/overview";

export function BookList({
  output,
  selected,
  onSelect,
}: {
  output: EngineOutput;
  selected: SegmentCode | null;
  onSelect: (segment: SegmentCode | null) => void;
}) {
  const kpis = overviewKpis(output);
  return (
    <section
      aria-labelledby="book-list-title"
      className="flex flex-col gap-3 text-sm"
    >
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border bg-card p-3">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Group risk score <InfoRef refKey="ewcrs" />
          </dt>
          <dd className="flex items-baseline gap-2">
            <span className="text-xl font-semibold tabular-nums">
              {kpis.ewcrs === null ? "—" : kpis.ewcrs.toFixed(1)}
            </span>
            <BandBadge band={kpis.band} />
          </dd>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <dt className="text-xs text-muted-foreground">{kpis.lossLabel}</dt>
          <dd className="text-xl font-semibold tabular-nums">
            {formatCrore(kpis.loss)}
          </dd>
          <dd className="text-xs text-muted-foreground">
            {kpis.insuranceLossLabel} is illustrative
          </dd>
        </div>
      </dl>
      <div>
        <h2 id="book-list-title" className="text-base font-semibold">
          Books
        </h2>
        <p className="text-xs text-muted-foreground">
          Choose one to see its {MAP.bookBubbleCount} largest districts on the
          map.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {output.bySegment.map((s) => {
          const parts = { ...s.exposureByBand, noData: s.unscoredExposure };
          const shown = BAR_PARTS.filter((p) => parts[p] > 0);
          const on = s.segment === selected;
          return (
            <li key={s.segment}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(on ? null : s.segment)}
                className={`flex w-full flex-col gap-2 rounded-lg border p-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-foreground ${
                  on ? "border-brand bg-muted" : "border-border bg-card"
                }`}
              >
                <span className="flex w-full items-start justify-between gap-2">
                  <span className="font-medium">
                    {SEGMENTS[s.segment].label}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                    {s.ewcrs === null ? "—" : s.ewcrs.toFixed(1)}
                    <BandBadge band={s.band} />
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatCrore(s.exposure)}
                </span>
                <span
                  aria-hidden
                  className="flex h-2 w-full gap-px overflow-hidden rounded-sm"
                >
                  {shown.map((p) => (
                    <span
                      key={p}
                      style={{
                        width: `${(parts[p] / s.exposure) * 100}%`,
                        background: BAR_PART_COLOURS[p],
                      }}
                    />
                  ))}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {shown
                    .map(
                      (p) =>
                        `${BAR_PART_LABELS[p]} ${formatPercent(parts[p] / s.exposure)}`,
                    )
                    .join(" · ")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
