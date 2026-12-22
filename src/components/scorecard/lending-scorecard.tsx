/**
 * Lending scorecard for one entity (PRD M3): KPIs, segment table and top 10 districts by ΔECL.
 * Every figure comes from the engine output (METHODOLOGY §6.1–6.3, §6.5, A-27). In the
 * LendingScreen layout (ADR-086): a figures strip, then exposure by band, districts by average
 * PD and ΔECL by horizon, then the ranked districts and the segments as the readable tables.
 */
import { BandBadge } from "@/components/kpi/band-badge";
import { InfoRef } from "@/components/kpi/info-ref";
import { KpiCard } from "@/components/kpi/kpi-card";
import { SegmentTable } from "@/components/scorecard/segment-table";
import { TopDistrictsTable } from "@/components/scorecard/top-districts-table";
import {
  BandDonut,
  HorizonBars,
  PdHistogram,
} from "@/components/scorecard/lending-charts";
import { ENTITY_LABELS, LENDING_CHARTS } from "@/config";
import type { EntityCode, Horizon, Scenario } from "@/config";
import type { DistrictHazard } from "@/data/schemas";
import type { EngineOutput } from "@/engine";
import { ragBand } from "@/engine/hazard";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  bandSlices,
  pdHistogram,
  type HorizonDelta,
} from "@/lib/lending-charts";
import type { SideRuns } from "@/store/use-side-runs";
import {
  lendingKpis,
  segmentRows,
  topDistrictsByDeltaEcl,
} from "@/lib/scorecard";

const TOP_DISTRICTS = LENDING_CHARTS.topDistricts;
const pct = (v: number | null) => (v === null ? "—" : formatPercent(v, 2));

export function LendingScorecard({
  entity,
  output,
  hazard,
  horizons = { status: "idle" },
  scenario = "delayed",
  horizon = "baseline",
}: {
  entity: EntityCode;
  output: EngineOutput;
  hazard: readonly DistrictHazard[] | null;
  /** ΔECL of this entity at each horizon (side runs on the header's scenario). */
  horizons?: SideRuns<readonly HorizonDelta[] | undefined>;
  scenario?: Scenario;
  horizon?: Horizon;
}) {
  const k = lendingKpis(output, entity);
  const segments = segmentRows(output, entity);
  const top = topDistrictsByDeltaEcl(output, entity, hazard, TOP_DISTRICTS);
  const name = ENTITY_LABELS[entity];
  const event = output.meta.mode === "event";
  const panel = "rounded-lg border border-border bg-card";

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={`${entity}-kpis`}>
        <h2 id={`${entity}-kpis`} className="sr-only">
          {name}: headline figures
        </h2>
        <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 [&>div]:bg-card">
          <KpiCard
            strip
            label="Total EAD"
            info={<InfoRef refKey="ead" />}
            value={formatCrore(k.ead)}
            note={`${k.rows.toLocaleString("en-IN")} loans`}
          />
          <KpiCard
            strip
            label="Climate risk score (EWCRS)"
            info={<InfoRef refKey="ewcrs" />}
            value={k.ewcrs === null ? "—" : k.ewcrs.toFixed(1)}
            badge={
              <BandBadge band={k.ewcrs === null ? null : ragBand(k.ewcrs)} />
            }
            note="0–100, EAD-weighted"
          />
          <KpiCard
            strip
            label="Average PD base → climate"
            info={<InfoRef refKey="pd" />}
            value={pct(k.avgPdClimate)}
            note={`from ${pct(k.avgPdBase)} base · EAD-weighted, 12-month`}
          />
          <KpiCard
            strip
            label="Average LGD base → climate"
            info={<InfoRef refKey="lgd" />}
            value={pct(k.avgLgdClimate)}
            note={`from ${pct(k.avgLgdBase)} base · uplift on secured loans only`}
          />
          <KpiCard
            strip
            label="ECL base → climate"
            info={<InfoRef refKey="ecl" />}
            value={formatCrore(k.eclClimate)}
            note={`Base ${formatCrore(k.eclBase)}`}
          />
          <KpiCard
            strip
            label={event ? "ΔECL (event)" : "ΔECL, climate overlay"}
            info={<InfoRef refKey="deltaEcl" />}
            value={formatCrore(k.deltaEcl)}
            note={`${pct(k.deltaEclPct)} of EAD`}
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

      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <section
          aria-labelledby={`${entity}-bands`}
          className={`${panel} flex flex-col gap-3 p-5`}
        >
          <h2 id={`${entity}-bands`} className="text-base font-semibold">
            Exposure by risk band
          </h2>
          <BandDonut slices={bandSlices(output, entity)} />
        </section>
        <div className={`${panel} grid gap-6 p-5 lg:grid-cols-[1.35fr_1fr]`}>
          <section
            aria-labelledby={`${entity}-pd`}
            className="flex min-w-0 flex-col gap-2"
          >
            <div>
              <h2 id={`${entity}-pd`} className="text-base font-semibold">
                Districts by average PD
              </h2>
              <p className="mt-1 flex gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="inline-block size-2.5 rounded-sm"
                    style={{ background: LENDING_CHARTS.baseColour }}
                  />
                  Base
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="inline-block size-2.5 rounded-sm bg-brand"
                  />
                  With climate
                </span>
              </p>
            </div>
            <PdHistogram bins={pdHistogram(output, entity)} />
          </section>
          <section
            aria-labelledby={`${entity}-horizons`}
            className="flex min-w-0 flex-col gap-2"
          >
            <div>
              <h2 id={`${entity}-horizons`} className="text-base font-semibold">
                ΔECL by horizon
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                ₹ crore added to expected credit loss, chronic risk, {scenario}{" "}
                scenario
              </p>
            </div>
            {horizons.status === "ready" && horizons.value ? (
              <HorizonBars
                values={horizons.value}
                scenario={scenario}
                current={event ? "baseline" : horizon}
              />
            ) : horizons.status === "error" ? (
              <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                The horizon runs failed: {horizons.message}
              </p>
            ) : (
              <p
                role="status"
                className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground"
              >
                Running the three horizons…
              </p>
            )}
          </section>
        </div>
      </div>

      <section
        aria-labelledby={`${entity}-districts`}
        className={`${panel} flex flex-col gap-3 p-5`}
      >
        <div>
          <h2 id={`${entity}-districts`} className="text-base font-semibold">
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

      <section
        aria-labelledby={`${entity}-segments`}
        className={`${panel} flex flex-col gap-3 p-5`}
      >
        <h2 id={`${entity}-segments`} className="text-base font-semibold">
          Segments
        </h2>
        <SegmentTable rows={segments} />
      </section>
    </div>
  );
}
