"use client";
/**
 * Event results (PRD M5, ROADMAP 4.2, ADR-057): group event loss, the footprint waterfall and
 * the split by entity, segment and district; suggested actions (4.3, METHODOLOGY §8). Claims are illustrative (METHODOLOGY §6.6).
 */
import { useMemo, useState } from "react";
import { EventWaterfall } from "@/components/charts";
import { KpiCard } from "@/components/kpi";
import { SuggestedActions } from "@/components/simulator/suggested-actions";
import { ILLUSTRATIVE_CLAIMS_LABEL } from "@/config";
import type { EngineOutput } from "@/engine";
import type { EventSpec } from "@/engine/hazard";
import {
  eventResults,
  type DistrictName,
  type LossRow,
} from "@/lib/event-results";
import { formatCrore, formatPercent } from "@/lib/format";

/** Districts shown before "Show all". */
const DISTRICT_ROWS = 10;

function LossTable({
  title,
  rows,
  firstColumn,
  showExposure,
}: {
  title: string;
  rows: readonly LossRow[];
  firstColumn: string;
  showExposure: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              {firstColumn}
            </th>
            {showExposure && (
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Exposure in footprint
              </th>
            )}
            <th scope="col" className="py-2 pr-3 text-right font-medium">
              ΔECL lending
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">
              Illustrative claims
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">
              Event loss
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-border/60">
              <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                {r.label}
              </th>
              {showExposure && (
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.exposure === null ? "—" : formatCrore(r.exposure)}
                </td>
              )}
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {formatCrore(r.deltaEcl)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {formatCrore(r.claims)}
              </td>
              <td className="py-1.5 pr-3 text-right font-medium tabular-nums">
                {formatCrore(r.loss)}
              </td>
              <td className="py-1.5 text-right tabular-nums">
                {r.share === null ? "—" : formatPercent(r.share)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EventResultsPanel({
  name,
  output,
  event,
  names,
}: {
  name: string;
  output: EngineOutput;
  event: EventSpec;
  names: ReadonlyMap<string, DistrictName>;
}) {
  const footprint = event.footprint;
  const r = useMemo(
    () => eventResults(output, footprint, names),
    [output, footprint, names],
  );
  const [allDistricts, setAllDistricts] = useState(false);
  const districts = allDistricts
    ? r.byDistrict
    : r.byDistrict.slice(0, DISTRICT_ROWS);

  return (
    <section aria-labelledby="event-result" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="event-result" className="text-xl font-semibold">
          {name}: results
        </h2>
        <p className="text-sm text-muted-foreground">
          Losses use the event footprint; outside it the event adds nothing.
          Scores elsewhere in the app stay chronic (METHODOLOGY §6.5).
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Group event loss"
          value={formatCrore(r.groupLoss)}
          note="ΔECL lending + illustrative claims"
        />
        <KpiCard label="ΔECL lending" value={formatCrore(r.deltaEcl)} />
        <KpiCard
          label="Illustrative claims"
          value={formatCrore(r.claims)}
          note={ILLUSTRATIVE_CLAIMS_LABEL}
        />
        <KpiCard
          label="Exposure in the footprint"
          value={formatCrore(r.footprintExposure)}
          note="EAD + sum insured"
        />
      </dl>

      <SuggestedActions output={output} event={event} names={names} />

      <section
        aria-labelledby="waterfall-title"
        className="flex flex-col gap-2"
      >
        <h3 id="waterfall-title" className="text-base font-semibold">
          From today&apos;s expected loss to the event
        </h3>
        <p className="text-sm text-muted-foreground">
          Base ECL is the expected credit loss already on the loans in the
          footprint; the event adds ΔECL and illustrative claims.
        </p>
        <EventWaterfall steps={r.waterfall} />
      </section>

      <section aria-labelledby="by-entity" className="flex flex-col gap-2">
        <h3 id="by-entity" className="text-base font-semibold">
          By entity
        </h3>
        <LossTable
          title="Event loss by entity"
          rows={r.byEntity}
          firstColumn="Entity"
          showExposure
        />
      </section>

      <section aria-labelledby="by-segment" className="flex flex-col gap-2">
        <h3 id="by-segment" className="text-base font-semibold">
          By segment
        </h3>
        <LossTable
          title="Event loss by segment"
          rows={r.bySegment}
          firstColumn="Segment"
          showExposure={false}
        />
      </section>

      <section aria-labelledby="by-district" className="flex flex-col gap-2">
        <h3 id="by-district" className="text-base font-semibold">
          By district ({r.byDistrict.length} with exposure)
        </h3>
        <LossTable
          title="Event loss by district"
          rows={districts}
          firstColumn="District"
          showExposure
        />
        {r.byDistrict.length > DISTRICT_ROWS && (
          <div>
            <button
              type="button"
              onClick={() => setAllDistricts((v) => !v)}
              className="text-sm underline underline-offset-2"
            >
              {allDistricts
                ? `Show the top ${DISTRICT_ROWS}`
                : `Show all ${r.byDistrict.length} districts`}
            </button>
          </div>
        )}
        {r.districtsWithoutExposure > 0 && (
          <p className="text-xs text-muted-foreground">
            {r.districtsWithoutExposure} footprint{" "}
            {r.districtsWithoutExposure === 1
              ? "district has"
              : "districts have"}{" "}
            no group exposure.
          </p>
        )}
      </section>
    </section>
  );
}
