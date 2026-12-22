/**
 * Business Case charts (PRD M13) in the LendingScreen style (ADR-090): annual benefit by lever
 * (bars in the tab's accent, a lever that is off in grey) and the 3-year cumulative net
 * position (positive years in the accent, the build year's cost in grey below zero). Plain
 * SVG (ADR-049). Values are printed beside the bars; the lever table under the charts and the
 * screen-reader table here repeat them, so colour is never the only signal (RULES §3.10).
 */
import type { BusinessCaseResult } from "@/engine/business-case";
import type { LeverRow } from "@/lib/business-case-view";
import { formatCrore } from "@/lib/format";

const BAR = 22;

export function BenefitChart({ rows }: { rows: readonly LeverRow[] }) {
  const max = Math.max(0, ...rows.map((r) => r.inr));
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5" aria-hidden>
        {rows.map((r) => (
          <div
            key={r.lever}
            className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6rem] items-center gap-3 text-sm"
          >
            <span
              className={`truncate ${r.enabled ? "" : "text-muted-foreground"}`}
            >
              {r.code} {r.label}
            </span>
            <svg
              width="100%"
              height={BAR}
              viewBox={`0 0 1000 ${BAR}`}
              preserveAspectRatio="none"
              className="rounded-sm bg-muted/40"
            >
              {r.inr > 0 && (
                <rect
                  data-lever={r.lever}
                  x={0}
                  y={0}
                  width={max > 0 ? (1000 * r.inr) / max : 0}
                  height={BAR}
                  className={r.enabled ? "fill-brand" : "fill-muted"}
                />
              )}
            </svg>
            <span className="text-right font-semibold tabular-nums">
              {r.enabled ? formatCrore(r.inr) : "off"}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        Annual benefit by lever. The lever table below lists the values.
      </figcaption>
    </figure>
  );
}

const W = 600;
const H = 260;
const PAD = 28;
/** Room under the lowest bar for its value label and the year labels. */
const BOTTOM = 48;

/** "−₹0.50 cr" rather than "₹-0.50 cr". */
export const signedCrore = (v: number) =>
  v < 0 ? `−${formatCrore(-v)}` : formatCrore(v);

/** Cumulative net position at the end of years 0 (build) to 3. */
export function CumulativeChart({ result }: { result: BusinessCaseResult }) {
  const values = result.cumulativeInr;
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = hi - lo || 1;
  const y = (v: number) => PAD + ((hi - v) / span) * (H - PAD - BOTTOM);
  const slot = (W - 2 * PAD) / values.length;
  const barW = slot * 0.62;
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" aria-hidden>
        <line
          x1={PAD}
          x2={W - PAD}
          y1={y(0)}
          y2={y(0)}
          className="stroke-border"
        />
        {values.map((v, i) => {
          const x = PAD + slot * i + (slot - barW) / 2;
          const top = Math.min(y(v), y(0));
          const h = Math.max(1, Math.abs(y(v) - y(0)));
          return (
            <g key={i}>
              <rect
                data-year={i}
                x={x}
                y={top}
                width={barW}
                height={h}
                rx={2}
                className={v < 0 ? "fill-muted-foreground" : "fill-brand"}
              />
              <text
                x={x + barW / 2}
                y={v < 0 ? top + h + 16 : top - 8}
                textAnchor="middle"
                className="fill-foreground text-[13px] font-semibold tabular-nums"
              >
                {signedCrore(v)}
              </text>
              <text
                x={x + barW / 2}
                y={H - 6}
                textAnchor="middle"
                className="fill-muted-foreground text-[12px]"
              >
                {i === 0 ? "Build" : `Year ${i}`}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        Cumulative net position over three years. The table lists the values.
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>
            Cumulative net position, ₹ crore: one-time cost at build, then net
            annual benefit added each year
          </caption>
          <thead>
            <tr>
              <th scope="col">End of</th>
              <th scope="col">Cumulative net</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i}>
                <th scope="row">{i === 0 ? "Build (year 0)" : `Year ${i}`}</th>
                <td>{signedCrore(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
