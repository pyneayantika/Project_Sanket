/**
 * The entity's top districts by ΔECL with "why this score" (PRD M3): each peril's contribution
 * to the climate risk score in points and %, never rupees (METHODOLOGY §3.4, A-25). Districts
 * with a missing peril carry the partial-hazard flag and name the peril.
 */
import { InfoRef } from "@/components/kpi/info-ref";
import { BandBadge } from "@/components/kpi/band-badge";
import { EXPLAIN, MAP } from "@/config";
import { ragBand } from "@/engine/hazard";
import { formatCrore, formatPercent } from "@/lib/format";
import { driverText, type TopDistrict } from "@/lib/scorecard";

const pct = (v: number | null) => (v === null ? "—" : formatPercent(v, 2));

export function TopDistrictsTable({ rows }: { rows: readonly TopDistrict[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
        No scored loans for this entity.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">
          Top {rows.length} districts by ΔECL, largest first, with the
          entity&apos;s score and what drives it.
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              District
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              <span className="inline-flex items-center gap-1">
                ΔECL <InfoRef refKey="deltaEcl" />
              </span>
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              EAD
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              <span className="inline-flex items-center gap-1">
                PD base → climate <InfoRef refKey="pd" />
              </span>
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              <span className="inline-flex items-center gap-1">
                Score <InfoRef refKey="ewcrs" />
              </span>
            </th>
            <th scope="col" className="py-2 font-medium">
              <span className="inline-flex items-center gap-1">
                Why this score: {EXPLAIN.label.toLowerCase()}{" "}
                <InfoRef refKey="crs" />
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className="border-b border-border align-top">
              <th scope="row" className="py-2 pr-3 font-normal">
                <span className="font-medium">{r.name}</span>
                {r.state && (
                  <span className="block text-xs text-muted-foreground">
                    {r.state}
                  </span>
                )}
                {r.partial && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    ⚠ Partial hazard
                    {r.missing.length > 0 &&
                      `: ${r.missing.map((p) => MAP.noDataLabel(p).toLowerCase()).join(", ")}`}
                  </span>
                )}
              </th>
              <td className="py-2 pr-3 whitespace-nowrap">
                {formatCrore(r.deltaEcl)}
                <span className="block text-xs text-muted-foreground">
                  {pct(r.deltaEclPct)} of EAD
                </span>
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {formatCrore(r.ead)}
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {pct(r.avgPdBase)} → {pct(r.avgPdClimate)}
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {r.score === null ? (
                  "—"
                ) : (
                  <>
                    <span className="mr-2">{r.score.toFixed(1)}</span>
                    <BandBadge band={ragBand(r.score)} />
                  </>
                )}
              </td>
              <td className="py-2">
                {r.drivers.length === 0 ? (
                  "—"
                ) : (
                  <ul className="flex flex-col gap-0.5 text-xs">
                    {driverText(r.drivers).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
