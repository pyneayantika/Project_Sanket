/**
 * Charts of the Entities tab in the LendingScreen layout (ADR-086): exposure by risk band,
 * districts by average PD and ΔECL by horizon. Plain SVG, no chart library. Grey is the base
 * case and the tab accent the climate case; band colours are the RAG set. Each chart carries
 * its values in a table for screen readers (RULES §3.10); the tables below the charts repeat
 * the entity's figures.
 */
import { LENDING_CHARTS, MAP, type Horizon, type Scenario } from "@/config";
import { BAND_LABELS } from "@/lib/overview";
import { formatCrore, formatPercent } from "@/lib/format";
import type { BandSlice, HorizonDelta, PdBin } from "@/lib/lending-charts";

const SLICE_COLOUR: Record<BandSlice["key"], string> = {
  red: MAP.colours.red,
  amber: MAP.colours.amber,
  green: MAP.colours.green,
  noData: MAP.colours.noData,
};
const sliceLabel = (k: BandSlice["key"]) =>
  k === "noData" ? "No score" : BAND_LABELS[k];

export function BandDonut({ slices }: { slices: readonly BandSlice[] }) {
  const total = slices.reduce((s, x) => s + x.exposure, 0);
  const R = 88;
  const C = 2 * Math.PI * R;
  const shown = slices.filter((s) => s.exposure > 0);
  const lengths = shown.map((s) => (s.exposure / total) * C);
  const starts = lengths.map((_, i) =>
    lengths.slice(0, i).reduce((a, b) => a + b, 0),
  );
  return (
    <figure className="flex flex-col gap-3">
      <svg
        viewBox="0 0 240 240"
        className="mx-auto w-full max-w-60"
        aria-hidden
      >
        <circle
          cx={120}
          cy={120}
          r={R}
          fill="none"
          strokeWidth={34}
          className="stroke-muted"
        />
        {shown.map((s, i) => (
          <circle
            key={s.key}
            data-band={s.key}
            cx={120}
            cy={120}
            r={R}
            fill="none"
            stroke={SLICE_COLOUR[s.key]}
            strokeWidth={34}
            strokeDasharray={`${Math.max(0, lengths[i]! - (shown.length > 1 ? 2 : 0))} ${C}`}
            strokeDashoffset={-starts[i]!}
            transform="rotate(-90 120 120)"
          />
        ))}
        <text
          x={120}
          y={116}
          textAnchor="middle"
          className="fill-foreground text-[13px] font-semibold tabular-nums"
        >
          {formatCrore(total)}
        </text>
        <text
          x={120}
          y={134}
          textAnchor="middle"
          className="fill-muted-foreground text-[12px]"
        >
          exposure
        </text>
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {slices
          .filter((s) => s.key !== "noData" || s.exposure > 0)
          .map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block size-2.5 rounded-sm"
                style={{ background: SLICE_COLOUR[s.key] }}
              />
              {sliceLabel(s.key)} {formatPercent(s.share)}
            </li>
          ))}
      </ul>
      <div className="sr-only">
        <table>
          <caption>Exposure by risk band</caption>
          <tbody>
            {slices.map((s) => (
              <tr key={s.key}>
                <th scope="row">{sliceLabel(s.key)}</th>
                <td>{formatCrore(s.exposure)}</td>
                <td>{formatPercent(s.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

const binLabel = (b: PdBin) =>
  b.to === null
    ? `${formatPercent(b.from, 0)} or more`
    : `${formatPercent(b.from, 0)} to ${formatPercent(b.to, 0)}`;

/** Two to four round ticks up to at least `max`. */
function ticks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = 0; v <= max + step / 2; v += step) out.push(v);
  return out;
}

export function PdHistogram({ bins }: { bins: readonly PdBin[] }) {
  const W = 500;
  const H = 240;
  const L = 40;
  const T = 12;
  const B = 44;
  const top = Math.max(1, ...bins.flatMap((b) => [b.base, b.climate]));
  const tk = ticks(top);
  const max = tk.at(-1)!;
  const plot = H - T - B;
  const y = (v: number) => T + plot - (v / max) * plot;
  const slot = (W - L - 8) / bins.length;
  const bar = slot * 0.34;
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        aria-hidden
        data-testid="pd-histogram"
      >
        {tk.map((t) => (
          <g key={t}>
            <line
              x1={L}
              x2={W - 4}
              y1={y(t)}
              y2={y(t)}
              className="stroke-border"
            />
            <text
              x={L - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[12px] tabular-nums"
            >
              {t}
            </text>
          </g>
        ))}
        {bins.map((b, i) => {
          const x = L + 4 + i * slot + slot / 2;
          return (
            <g key={i} data-bin={i}>
              <rect
                x={x - bar - 1}
                y={y(b.base)}
                width={bar}
                height={y(0) - y(b.base)}
                fill={LENDING_CHARTS.baseColour}
                rx={1.5}
              />
              <rect
                x={x + 1}
                y={y(b.climate)}
                width={bar}
                height={y(0) - y(b.climate)}
                className="fill-brand"
                rx={1.5}
              />
              {i % 2 === 0 && (
                <text
                  x={L + 4 + i * slot}
                  y={H - B + 16}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[12px]"
                >
                  {formatPercent(b.from, 0)}
                </text>
              )}
            </g>
          );
        })}
        <text
          x={(W + L) / 2}
          y={H - 8}
          textAnchor="middle"
          className="fill-muted-foreground text-[12px]"
        >
          Average PD of the district&apos;s loans
        </text>
      </svg>
      <div className="sr-only">
        <table>
          <caption>Districts by average PD</caption>
          <thead>
            <tr>
              <th scope="col">Average PD</th>
              <th scope="col">Districts, base</th>
              <th scope="col">Districts, with climate</th>
            </tr>
          </thead>
          <tbody>
            {bins.map((b, i) => (
              <tr key={i}>
                <th scope="row">{binLabel(b)}</th>
                <td>{b.base}</td>
                <td>{b.climate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

const SCENARIO_NAME: Record<Scenario, string> = {
  orderly: "orderly",
  delayed: "delayed",
  hothouse: "hothouse",
};

export const horizonLabel = (h: Horizon, scenario: Scenario) =>
  h === "baseline" ? "Baseline" : `${h} ${SCENARIO_NAME[scenario]}`;

export function HorizonBars({
  values,
  scenario,
  current,
}: {
  values: readonly HorizonDelta[];
  scenario: Scenario;
  /** The header's horizon: its bar takes the accent. */
  current: Horizon;
}) {
  const W = 360;
  const H = 240;
  const T = 30;
  const B = 34;
  const max = Math.max(0, ...values.map((v) => v.deltaEcl));
  const plot = H - T - B;
  const y = (v: number) =>
    T + plot - (max > 0 ? (Math.max(0, v) / max) * plot : 0);
  const gap = 16;
  const bw = (W - gap * (values.length + 1)) / values.length;
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        aria-hidden
        data-testid="horizon-bars"
      >
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-border" />
        {values.map((v, i) => {
          const x = gap + i * (bw + gap);
          const on = v.horizon === current;
          return (
            <g
              key={v.horizon}
              data-horizon={v.horizon}
              data-current={on || undefined}
            >
              <rect
                x={x}
                y={y(v.deltaEcl)}
                width={bw}
                height={Math.max(1, y(0) - y(v.deltaEcl))}
                className={on ? "fill-brand" : "fill-muted"}
                rx={2}
              />
              <text
                x={x + bw / 2}
                y={y(v.deltaEcl) - 8}
                textAnchor="middle"
                className="fill-foreground text-[12px] font-semibold tabular-nums"
              >
                {formatCrore(v.deltaEcl)}
              </text>
              <text
                x={x + bw / 2}
                y={H - B + 18}
                textAnchor="middle"
                className="fill-muted-foreground text-[12px]"
              >
                {horizonLabel(v.horizon, scenario)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="sr-only">
        <table>
          <caption>ΔECL by horizon</caption>
          <tbody>
            {values.map((v) => (
              <tr key={v.horizon}>
                <th scope="row">{horizonLabel(v.horizon, scenario)}</th>
                <td>{formatCrore(v.deltaEcl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
