/**
 * Exposure by entity × RAG band (PRD M4): plain SVG stacked bars, no chart library (ADR-049).
 * Bars share one ₹ scale so entities compare. Each bar has its band shares in text and the
 * table below repeats every value (RULES §3.10: colour is never the only signal).
 */
import { formatCrore, formatPercent } from "@/lib/format";
import {
  BAR_PART_COLOURS,
  BAR_PART_LABELS,
  BAR_PARTS,
  type EntityBar,
} from "@/lib/overview";

const BAR_HEIGHT = 22;

export function EntityBandChart({ bars }: { bars: readonly EntityBar[] }) {
  const max = Math.max(0, ...bars.map((b) => b.exposure));
  const present = BAR_PARTS.filter((p) => bars.some((b) => b.parts[p] > 0));
  return (
    <figure className="flex flex-col gap-3">
      <ul
        aria-label="Legend"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      >
        {present.map((p) => (
          <li key={p} className="inline-flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block size-2.5 rounded-sm"
              style={{ background: BAR_PART_COLOURS[p] }}
            />
            {BAR_PART_LABELS[p]}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3" aria-hidden>
        {bars.map((b) => (
          <div key={b.entity} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{b.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {formatCrore(b.exposure)}
              </span>
            </div>
            <svg
              width="100%"
              height={BAR_HEIGHT}
              viewBox={`0 0 1000 ${BAR_HEIGHT}`}
              preserveAspectRatio="none"
              className="rounded-sm bg-muted"
            >
              {segments(b, max).map((s) => (
                <rect
                  key={s.part}
                  data-part={s.part}
                  x={s.x}
                  y={0}
                  width={s.width}
                  height={BAR_HEIGHT}
                  fill={BAR_PART_COLOURS[s.part]}
                >
                  <title>
                    {`${b.label}, ${BAR_PART_LABELS[s.part]}: ${formatCrore(b.parts[s.part])} (${formatPercent(b.shares[s.part])})`}
                  </title>
                </rect>
              ))}
            </svg>
            <p className="text-xs text-muted-foreground">
              {b.exposure > 0
                ? BAR_PARTS.filter((p) => b.parts[p] > 0)
                    .map(
                      (p) =>
                        `${BAR_PART_LABELS[p]} ${formatPercent(b.shares[p])}`,
                    )
                    .join(" · ")
                : "No exposure"}
            </p>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        Exposure by entity and RAG band. The table below lists the values.
      </figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Table view
        </summary>
        <table className="mt-2 w-full text-left text-xs tabular-nums">
          <caption className="sr-only">
            Exposure by entity and RAG band, ₹ crore and share of the
            entity&apos;s exposure
          </caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1 pr-2 font-medium">
                Entity
              </th>
              {BAR_PARTS.map((p) => (
                <th key={p} scope="col" className="py-1 pr-2 font-medium">
                  {BAR_PART_LABELS[p]}
                </th>
              ))}
              <th scope="col" className="py-1 font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.entity} className="border-b border-border">
                <th scope="row" className="py-1 pr-2 font-normal">
                  {b.label}
                </th>
                {BAR_PARTS.map((p) => (
                  <td key={p} className="py-1 pr-2">
                    {formatCrore(b.parts[p])} ({formatPercent(b.shares[p])})
                  </td>
                ))}
                <td className="py-1">{formatCrore(b.exposure)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Rectangles in viewBox units (0–1000), Red first, on a scale shared by all bars. */
function segments(bar: EntityBar, max: number) {
  const out: { part: (typeof BAR_PARTS)[number]; x: number; width: number }[] =
    [];
  if (max <= 0) return out;
  let x = 0;
  for (const part of BAR_PARTS) {
    const width = (bar.parts[part] / max) * 1000;
    if (width <= 0) continue;
    out.push({ part, x, width });
    x += width;
  }
  return out;
}

/**
 * Bands by entity, compact (Overview command view, ADR-087): one bar per entity across its
 * own exposure, with the Red share in text. The full chart below has every value in a table.
 */
export function EntityBandRows({ bars }: { bars: readonly EntityBar[] }) {
  return (
    <ul className="flex flex-col gap-2 text-xs">
      {bars.map((b) => {
        const name = BAR_PARTS.filter((p) => b.parts[p] > 0)
          .map((p) => `${BAR_PART_LABELS[p]} ${formatPercent(b.shares[p])}`)
          .join(", ");
        return (
          <li
            key={b.entity}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)_5.5rem] items-center gap-2"
          >
            <span>{b.label}</span>
            <span
              role="img"
              aria-label={`${b.label}: ${name || "no exposure"}`}
              className="flex h-2 overflow-hidden rounded-sm bg-muted"
            >
              {BAR_PARTS.map((p) =>
                b.shares[p] > 0 ? (
                  <i
                    key={p}
                    className="block h-full"
                    style={{
                      width: `${b.shares[p] * 100}%`,
                      background: BAR_PART_COLOURS[p],
                    }}
                  />
                ) : null,
              )}
            </span>
            <span className="text-right text-muted-foreground tabular-nums">
              {b.exposure > 0 ? `${formatPercent(b.shares.red)} Red` : "None"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
