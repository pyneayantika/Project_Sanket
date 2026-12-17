"use client";
/** Segment × KPIs, sortable by any column (PRD M3). Missing values sort last and show "—". */
import { useMemo, useState } from "react";
import { InfoRef } from "@/components/kpi/info-ref";
import type { MethodologyRefKey } from "@/config";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  sortSegments,
  type SegmentRow,
  type SortDir,
  type SortKey,
} from "@/lib/scorecard";

type Column = {
  key: SortKey;
  label: string;
  info?: MethodologyRefKey;
  render: (r: SegmentRow) => string;
};

const pct = (v: number | null, digits = 2) =>
  v === null ? "—" : formatPercent(v, digits);

const COLUMNS: Column[] = [
  { key: "label", label: "Segment", render: (r) => r.label },
  { key: "ead", label: "EAD", info: "ead", render: (r) => formatCrore(r.ead) },
  {
    key: "ewcrs",
    label: "EWCRS",
    info: "ewcrs",
    render: (r) => (r.ewcrs === null ? "—" : r.ewcrs.toFixed(1)),
  },
  {
    key: "avgPdBase",
    label: "PD base",
    info: "pd",
    render: (r) => pct(r.avgPdBase),
  },
  {
    key: "avgPdClimate",
    label: "PD climate",
    info: "pd",
    render: (r) => pct(r.avgPdClimate),
  },
  {
    key: "eclBase",
    label: "ECL base",
    info: "ecl",
    render: (r) => formatCrore(r.eclBase),
  },
  {
    key: "eclClimate",
    label: "ECL climate",
    info: "ecl",
    render: (r) => formatCrore(r.eclClimate),
  },
  {
    key: "deltaEcl",
    label: "ΔECL",
    info: "deltaEcl",
    render: (r) => formatCrore(r.deltaEcl),
  },
  {
    key: "deltaEclPct",
    label: "ΔECL % of EAD",
    info: "deltaEcl",
    render: (r) => pct(r.deltaEclPct),
  },
];

export function SegmentTable({ rows }: { rows: readonly SegmentRow[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: "deltaEcl",
    dir: "desc",
  });
  const sorted = useMemo(
    () => sortSegments(rows, sort.key, sort.dir),
    [rows, sort],
  );
  const toggle = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "label" ? "asc" : "desc" },
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">
          Segments with EAD, score, average PD, ECL and ΔECL. Column headers
          sort the table.
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            {COLUMNS.map((c) => {
              const active = sort.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={
                    active
                      ? sort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className="py-2 pr-3 font-medium whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggle(c.key)}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      {c.label}
                      <span aria-hidden>
                        {active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                    {c.info && <InfoRef refKey={c.info} />}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.segment} className="border-b border-border">
              {COLUMNS.map((c, i) =>
                i === 0 ? (
                  <th key={c.key} scope="row" className="py-2 pr-3 font-normal">
                    {c.render(r)}
                    {r.partialRows > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {r.partialRows.toLocaleString("en-IN")} loans with
                        partial hazard
                      </span>
                    )}
                  </th>
                ) : (
                  <td key={c.key} className="py-2 pr-3 whitespace-nowrap">
                    {c.render(r)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
