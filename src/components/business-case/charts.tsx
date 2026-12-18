/**
 * Business Case charts (PRD M13): annual benefit by lever (bars) and the 3-year cumulative net
 * position. Plain SVG (ADR-049). Values are printed beside the bars and repeated in a table, so
 * colour is never the only signal (RULES §3.10).
 */
import { BUSINESS_CASE_COLOURS } from "@/config";
import type { BusinessCaseResult } from "@/engine/business-case";
import type { LeverRow } from "@/lib/business-case-view";
import { formatCrore, formatPercent } from "@/lib/format";

const BAR = 20;

export function BenefitChart({ rows }: { rows: readonly LeverRow[] }) {
  const max = Math.max(0, ...rows.map((r) => r.inr));
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-col gap-2" aria-hidden>
        {rows.map((r) => (
          <div
            key={r.lever}
            className="grid grid-cols-[10rem_1fr_7rem] items-center gap-2 text-sm"
          >
            <span className={r.enabled ? "" : "text-muted-foreground"}>
              {r.code} {r.label}
            </span>
            <svg
              width="100%"
              height={BAR}
              viewBox={`0 0 1000 ${BAR}`}
              preserveAspectRatio="none"
              className="rounded-sm bg-muted"
            >
              {r.inr > 0 && (
                <rect
                  data-lever={r.lever}
                  x={0}
                  y={0}
                  width={max > 0 ? (1000 * r.inr) / max : 0}
                  height={BAR}
                  fill={BUSINESS_CASE_COLOURS[r.lever]}
                />
              )}
            </svg>
            <span className="text-right tabular-nums">
              {r.enabled ? formatCrore(r.inr) : "off"}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        Annual benefit by lever. The table below lists the values.
      </figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Table view
        </summary>
        <table className="mt-2 w-full text-left text-xs tabular-nums">
          <caption className="sr-only">
            Annual benefit by lever, ₹ crore and share of the total
          </caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1 pr-2 font-medium">
                Lever
              </th>
              <th scope="col" className="py-1 pr-2 font-medium">
                On
              </th>
              <th scope="col" className="py-1 pr-2 text-right font-medium">
                Annual benefit
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.lever} className="border-b border-border">
                <th scope="row" className="py-1 pr-2 font-normal">
                  {r.code} {r.label}
                </th>
                <td className="py-1 pr-2">{r.enabled ? "Yes" : "No"}</td>
                <td className="py-1 pr-2 text-right">{formatCrore(r.inr)}</td>
                <td className="py-1 text-right">{formatPercent(r.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

const W = 600;
const H = 240;
const PAD = 28;
/** Room under the lowest bar for its value label and the year labels. */
const BOTTOM = 48;

/** "−₹0.50 cr" rather than "₹-0.50 cr". */
const signedCrore = (v: number) =>
  v < 0 ? `−${formatCrore(-v)}` : formatCrore(v);

/** Cumulative net position at the end of years 0 (build) to 3. */
export function CumulativeChart({ result }: { result: BusinessCaseResult }) {
  const values = result.cumulativeInr;
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = hi - lo || 1;
  const y = (v: number) => PAD + ((hi - v) / span) * (H - PAD - BOTTOM);
  const slot = (W - 2 * PAD) / values.length;
  const barW = slot * 0.55;
  return (
    <figure className="flex flex-col gap-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-2xl"
        aria-hidden
      >
        <line
          x1={PAD}
          x2={W - PAD}
          y1={y(0)}
          y2={y(0)}
          stroke="currentColor"
          strokeOpacity={0.4}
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
                fill={
                  v < 0
                    ? BUSINESS_CASE_COLOURS.negative
                    : BUSINESS_CASE_COLOURS.positive
                }
              />
              <text
                x={x + barW / 2}
                y={v < 0 ? top + h + 14 : top - 6}
                textAnchor="middle"
                className="fill-current text-[12px]"
              >
                {signedCrore(v)}
              </text>
              <text
                x={x + barW / 2}
                y={H - 6}
                textAnchor="middle"
                className="fill-current text-[12px] opacity-70"
              >
                {i === 0 ? "Build" : `Year ${i}`}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        Cumulative net position over three years. The table below lists the
        values.
      </figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Table view
        </summary>
        <table className="mt-2 w-full max-w-md text-left text-xs tabular-nums">
          <caption className="sr-only">
            Cumulative net position, ₹ crore: one-time cost at build, then net
            annual benefit added each year
          </caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1 pr-2 font-medium">
                End of
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Cumulative net
              </th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i} className="border-b border-border">
                <th scope="row" className="py-1 pr-2 font-normal">
                  {i === 0 ? "Build (year 0)" : `Year ${i}`}
                </th>
                <td className="py-1 text-right">{signedCrore(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
