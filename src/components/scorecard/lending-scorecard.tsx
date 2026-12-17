/**
 * Lending scorecard for one entity (PRD M3): KPIs, segment table and top 10 districts by ΔECL.
 * Every figure comes from the engine output (METHODOLOGY §6.1–6.3, §6.5, A-27).
 */
import { BandBadge } from "@/components/kpi/band-badge";
import { InfoRef } from "@/components/kpi/info-ref";
import { KpiCard } from "@/components/kpi/kpi-card";
import { SegmentTable } from "@/components/scorecard/segment-table";
import { TopDistrictsTable } from "@/components/scorecard/top-districts-table";
import { ENTITY_LABELS } from "@/config";
import type { EntityCode } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import { ragBand } from "@/engine/hazard";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  lendingKpis,
  segmentRows,
  topDistrictsByDeltaEcl,
} from "@/lib/scorecard";

const TOP_DISTRICTS = 10;
const pct = (v: number | null) => (v === null ? "—" : formatPercent(v, 2));

export function LendingScorecard({
  entity,
  output,
  hazard,
}: {
  entity: EntityCode;
  output: EngineOutput;
  hazard: readonly DistrictHazard[] | null;
}) {
  const k = lendingKpis(output, entity);
  const segments = segmentRows(output, entity);
  const top = topDistrictsByDeltaEcl(output, entity, hazard, TOP_DISTRICTS);
  const name = ENTITY_LABELS[entity];
  const event = output.meta.mode === "event";

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby={`${entity}-kpis`}>
        <h2 id={`${entity}-kpis`} className="sr-only">
          {name}: headline figures
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total EAD"
            info={<InfoRef refKey="ead" />}
            value={formatCrore(k.ead)}
            note={`${k.rows.toLocaleString("en-IN")} loans`}
          />
          <KpiCard
            label="Climate risk score (EWCRS)"
            info={<InfoRef refKey="ewcrs" />}
            value={k.ewcrs === null ? "—" : k.ewcrs.toFixed(1)}
            badge={
              <BandBadge band={k.ewcrs === null ? null : ragBand(k.ewcrs)} />
            }
            note="0–100, EAD-weighted"
          />
          <KpiCard
            label="ECL base → climate"
            info={<InfoRef refKey="ecl" />}
            value={formatCrore(k.eclClimate)}
            note={`Base ${formatCrore(k.eclBase)}`}
          />
          <KpiCard
            label={event ? "ΔECL (event)" : "ΔECL, climate overlay"}
            info={<InfoRef refKey="deltaEcl" />}
            value={formatCrore(k.deltaEcl)}
            note={`${pct(k.deltaEclPct)} of EAD`}
          />
          <KpiCard
            label="Average PD base → climate"
            info={<InfoRef refKey="pd" />}
            value={`${pct(k.avgPdBase)} → ${pct(k.avgPdClimate)}`}
            note="EAD-weighted, 12-month"
          />
          <KpiCard
            label="Average LGD base → climate"
            info={<InfoRef refKey="lgd" />}
            value={`${pct(k.avgLgdBase)} → ${pct(k.avgLgdClimate)}`}
            note="EAD-weighted; uplift on secured loans only"
          />
        </dl>
        {k.partialRows > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            ⚠ {k.partialRows.toLocaleString("en-IN")} loans are in districts
            with a peril missing (partial hazard): their score and PD uplift use
            the perils with data only, and the missing peril is never set to 0.
          </p>
        )}
        {event && (
          <p className="mt-3 text-xs text-muted-foreground">
            Event mode: ΔECL and climate PD use the event footprint; scores and
            drivers stay on the chronic hazard.
          </p>
        )}
      </section>

      <section
        aria-labelledby={`${entity}-segments`}
        className="flex flex-col gap-3"
      >
        <h2 id={`${entity}-segments`} className="text-lg font-semibold">
          Segments
        </h2>
        <SegmentTable rows={segments} />
      </section>

      <section
        aria-labelledby={`${entity}-districts`}
        className="flex flex-col gap-3"
      >
        <div>
          <h2 id={`${entity}-districts`} className="text-lg font-semibold">
            Top {TOP_DISTRICTS} districts by ΔECL
          </h2>
          <p className="text-sm text-muted-foreground">
            &ldquo;Why this score&rdquo; splits the climate risk score into each
            peril&apos;s points. It explains the score, not how ΔECL divides by
            peril.
          </p>
        </div>
        <TopDistrictsTable rows={top} />
      </section>
    </div>
  );
}
