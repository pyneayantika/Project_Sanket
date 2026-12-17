/**
 * Insurance scorecard for GI (PRD M3 insurance KPIs, M3b): SI, EWCRS, climate-shifted exposure
 * (SI in Red today vs the selected horizon and scenario, §6.6), AAL or event claims with the
 * illustrative label, lines with their own CI10, and top districts by AAL / claims with
 * "why this score". No PML, EP curves or reinsurance figures (PRD M3b).
 */
import { BandBadge } from "@/components/kpi/band-badge";
import { InfoRef } from "@/components/kpi/info-ref";
import { KpiCard } from "@/components/kpi/kpi-card";
import { EXPLAIN, ILLUSTRATIVE_CLAIMS_LABEL, MAP } from "@/config";
import type { EntityCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import { ragBand } from "@/engine/hazard";
import type { ShiftedExposure } from "@/engine/insurance";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  insuranceKpis,
  insuranceLossLabel,
  lineRows,
  topDistrictsByLoss,
} from "@/lib/insurance-scorecard";
import { driverText } from "@/lib/scorecard";

const TOP_DISTRICTS = 10;

function signedCrore(v: number): string {
  return v > 0 ? `+${formatCrore(v)}` : formatCrore(v);
}

function shiftText(s: ShiftedExposure): string {
  const pct =
    s.deltaPct === null
      ? ""
      : ` (${s.deltaPct > 0 ? "+" : ""}${formatPercent(s.deltaPct)} of SI)`;
  return `${signedCrore(s.delta)}${pct}`;
}

export function InsuranceScorecard({
  entity,
  output,
  hazard,
}: {
  entity: EntityCode;
  output: EngineOutput;
  hazard: readonly DistrictHazard[] | null;
}) {
  const k = insuranceKpis(output, entity);
  const lines = lineRows(output, entity);
  const top = topDistrictsByLoss(output, entity, hazard, TOP_DISTRICTS);
  const lossLabel = insuranceLossLabel(output);
  const { horizon, scenario } = output.meta;
  const atBaseline = horizon === "baseline";
  const target = atBaseline ? "baseline" : `${horizon} ${scenario}`;

  return (
    <div className="flex flex-col gap-8">
      <p className="rounded-md border border-border bg-muted p-3 text-xs">
        {lossLabel}: {ILLUSTRATIVE_CLAIMS_LABEL} No PML, EP curves or
        reinsurance figures.
      </p>

      <section aria-labelledby={`${entity}-kpis`}>
        <h2 id={`${entity}-kpis`} className="sr-only">
          General insurance: headline figures
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total sum insured"
            info={<InfoRef refKey="si" />}
            value={formatCrore(k.si)}
            note={`${k.rows.toLocaleString("en-IN")} policies`}
          />
          <KpiCard
            label="Climate risk score (EWCRS)"
            info={<InfoRef refKey="ewcrs" />}
            value={k.ewcrs === null ? "—" : k.ewcrs.toFixed(1)}
            badge={
              <BandBadge band={k.ewcrs === null ? null : ragBand(k.ewcrs)} />
            }
            note="0–100, SI-weighted"
          />
          <KpiCard
            label={
              atBaseline
                ? "SI in Red districts, baseline"
                : `SI in Red districts, baseline → ${target}`
            }
            info={<InfoRef refKey="siRed" />}
            value={
              atBaseline
                ? formatCrore(k.shifted.redBaseline)
                : `${formatCrore(k.shifted.redBaseline)} → ${formatCrore(k.shifted.red)}`
            }
            note={
              atBaseline
                ? "Choose 2030 or 2050 in the header to see the shift."
                : `Change ${shiftText(k.shifted)}`
            }
          />
          <KpiCard
            label={`${lossLabel} (illustrative)`}
            info={<InfoRef refKey="aal" />}
            value={formatCrore(k.loss)}
            note={`CI10 ${formatPercent(k.ci10)} of SI in the 10 highest-scoring districts`}
          />
        </dl>
        {k.partialRows > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            ⚠ {k.partialRows.toLocaleString("en-IN")} policies are in districts
            with a peril missing (partial hazard): their score and AAL use the
            perils with data only, and the missing peril is never set to 0.
          </p>
        )}
      </section>

      <section
        aria-labelledby={`${entity}-lines`}
        className="flex flex-col gap-3"
      >
        <h2 id={`${entity}-lines`} className="text-lg font-semibold">
          Lines
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="sr-only">
              {atBaseline
                ? `Insurance lines with sum insured, score, SI in Red at baseline, ${lossLabel} and CI10`
                : `Insurance lines with sum insured, score, SI in Red at baseline and for ${target}, ${lossLabel} and CI10`}
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Line
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  SI
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  EWCRS
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  SI in Red, baseline
                </th>
                {!atBaseline && (
                  <>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      SI in Red, {target}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Change
                    </th>
                  </>
                )}
                <th scope="col" className="py-2 pr-3 font-medium">
                  {lossLabel}
                </th>
                <th scope="col" className="py-2 font-medium">
                  <span className="inline-flex items-center gap-1">
                    CI10 <InfoRef refKey="ci10" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.segment} className="border-b border-border">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {l.label}
                  </th>
                  <td className="py-2 pr-3">{formatCrore(l.si)}</td>
                  <td className="py-2 pr-3">
                    {l.ewcrs === null ? "—" : l.ewcrs.toFixed(1)}
                  </td>
                  <td className="py-2 pr-3">
                    {formatCrore(l.shifted.redBaseline)}
                  </td>
                  {!atBaseline && (
                    <>
                      <td className="py-2 pr-3">
                        {formatCrore(l.shifted.red)}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {shiftText(l.shifted)}
                      </td>
                    </>
                  )}
                  <td className="py-2 pr-3">{formatCrore(l.loss)}</td>
                  <td className="py-2">{formatPercent(l.ci10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby={`${entity}-districts`}
        className="flex flex-col gap-3"
      >
        <div>
          <h2 id={`${entity}-districts`} className="text-lg font-semibold">
            Top {TOP_DISTRICTS} districts by {lossLabel}
          </h2>
          <p className="text-sm text-muted-foreground">
            &ldquo;Why this score&rdquo; splits the climate risk score into each
            peril&apos;s points (insurance weights follow the damage ratios). It
            explains the score, not how {lossLabel} divides by peril.
          </p>
        </div>
        {top.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            No scored policies for this entity.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <caption className="sr-only">
                Top districts by {lossLabel}, largest first, with SI in Red and
                what drives the score
              </caption>
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    District
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {lossLabel}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    SI
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {atBaseline
                      ? "SI in Red, baseline"
                      : `SI in Red, baseline → ${target}`}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Score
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
                {top.map((r) => (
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
                    <td className="py-2 pr-3">{formatCrore(r.loss)}</td>
                    <td className="py-2 pr-3">{formatCrore(r.si)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {atBaseline
                        ? formatCrore(r.siRedBaseline)
                        : `${formatCrore(r.siRedBaseline)} → ${formatCrore(r.siRed)}`}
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
        )}
      </section>
    </div>
  );
}
