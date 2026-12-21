/**
 * Event waterfall (PRD M5, ROADMAP 4.2, ADR-057): base ECL in the footprint → + ΔECL lending →
 * + illustrative claims → expected loss with the event. Plain SVG, no chart library (PO,
 * 2026-12-18). Values are printed on the chart and repeated in the table (RULES §3.10).
 */
import { EVENT_WATERFALL_COLOURS } from "@/config";
import type { WaterfallStep } from "@/lib/event-results";
import { formatCrore } from "@/lib/format";

const W = 640;
const H = 260;
const TOP = 28;
const BOTTOM = 52;
const GAP = 28;
/** Under each bar; the table below has the full names. */
const SHORT: Record<WaterfallStep["key"], string> = {
  base: "Base ECL",
  deltaEcl: "+ ΔECL",
  claims: "+ Claims",
  total: "With event",
};

export function EventWaterfall({ steps }: { steps: readonly WaterfallStep[] }) {
  const max = Math.max(0, ...steps.map((s) => s.to));
  const plot = H - TOP - BOTTOM;
  const y = (v: number) => TOP + plot - (max > 0 ? (v / max) * plot : 0);
  const barW = (W - GAP * (steps.length + 1)) / steps.length;

  return (
    <figure className="flex flex-col gap-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-3xl"
        aria-hidden
        data-testid="event-waterfall"
      >
        <line
          x1={GAP / 2}
          x2={W - GAP / 2}
          y1={y(0)}
          y2={y(0)}
          stroke="currentColor"
          strokeOpacity={0.3}
        />
        {steps.map((s, i) => {
          const x = GAP + i * (barW + GAP);
          const top = y(s.to);
          const height = Math.max(y(s.from) - top, s.value > 0 ? 1 : 0);
          const next = steps[i + 1];
          return (
            <g key={s.key} data-step={s.key}>
              <rect
                x={x}
                y={top}
                width={barW}
                height={height}
                fill={EVENT_WATERFALL_COLOURS[s.key]}
                rx={8}
                className="fill-up"
              />
              {next && next.key !== "total" && (
                <line
                  x1={x + barW}
                  x2={x + barW + GAP}
                  y1={top}
                  y2={top}
                  stroke="currentColor"
                  strokeOpacity={0.4}
                  strokeDasharray="3 3"
                />
              )}
              <text
                x={x + barW / 2}
                y={top - 8}
                textAnchor="middle"
                className="fill-foreground text-[13px] tabular-nums"
              >
                {formatCrore(s.value)}
              </text>
              <text
                x={x + barW / 2}
                y={H - BOTTOM + 20}
                textAnchor="middle"
                className="fill-muted-foreground text-[13px]"
              >
                {SHORT[s.key]}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="w-full max-w-md text-sm">
        <caption className="sr-only">Waterfall values</caption>
        <tbody>
          {steps.map((s) => (
            <tr
              key={s.key}
              className={
                s.key === "total" ? "border-t border-border font-medium" : ""
              }
            >
              <th scope="row" className="py-1 pr-4 text-left font-normal">
                <span
                  aria-hidden
                  className="mr-2 inline-block size-2.5 rounded-sm"
                  style={{ background: EVENT_WATERFALL_COLOURS[s.key] }}
                />
                {s.label}
              </th>
              <td className="py-1 text-right tabular-nums">
                {formatCrore(s.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
