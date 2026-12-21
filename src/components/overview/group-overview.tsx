"use client";
/**
 * M4 Group Overview (PRD M4, ROADMAP 3.3), the landing page: headline KPIs, exposure by
 * entity × RAG band, group hotspots with the entity breakdown, and a hotspot mini-map.
 * Every figure is read from the engine output (METHODOLOGY §6.5, §6.6).
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CONCENTRATION, ILLUSTRATIVE_CLAIMS_LABEL } from "@/config";
import { EntityBandChart } from "@/components/charts/entity-band-chart";
import { BandBadge } from "@/components/kpi/band-badge";
import { KpiCard } from "@/components/kpi/kpi-card";
import { HotspotTable } from "@/components/tables/hotspot-table";
import { formatCrore, formatPercent } from "@/lib/format";
import { entityBandBars, hotspotRows, overviewKpis } from "@/lib/overview";
import { selectOutput } from "@/store/app-store";
import { useAppStore } from "@/store/provider";

// Below the KPIs: Leaflet and the boundary file load after the figures (ADR-049).
const HotspotMiniMap = dynamic(
  () =>
    import("@/components/overview/hotspot-mini-map").then(
      (m) => m.HotspotMiniMap,
    ),
  { ssr: false },
);

export function GroupOverview() {
  const output = useAppStore(selectOutput);
  const running = useAppStore((s) => s.results.status === "running");
  const hazard = useAppStore((s) => s.hazard);
  const horizon = useAppStore((s) => s.horizon);
  const scenario = useAppStore((s) => s.scenario);
  const [selected, setSelected] = useState<string | null>(null);

  const kpis = useMemo(() => (output ? overviewKpis(output) : null), [output]);
  const bars = useMemo(() => (output ? entityBandBars(output) : []), [output]);
  const hotspots = useMemo(
    () => (output ? hotspotRows(output.group.hotspots, hazard) : []),
    [output, hazard],
  );

  const context =
    horizon === "baseline"
      ? "the observed baseline"
      : `${horizon}, ${scenario} scenario`;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs tracking-wide text-muted-foreground">
            Group overview
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Correlated climate exposure across the group
          </h1>
          <p className="text-sm text-muted-foreground">
            Lending and insurance together, for {context}. Change the horizon
            and scenario in the header.
          </p>
        </div>
        <Link
          href="/export"
          className="rounded-md border border-border px-3 py-2 text-sm font-medium"
        >
          Board summary
        </Link>
      </div>

      <p aria-live="polite" className="sr-only">
        {running ? "Updating results…" : ""}
      </p>

      {!kpis || !output ? (
        <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
          Scoring the portfolio…
        </p>
      ) : (
        <>
          <section aria-labelledby="kpi-title">
            <h2 id="kpi-title" className="sr-only">
              Headline figures
            </h2>
            <dl
              className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-4 ${running ? "opacity-60" : ""}`}
            >
              <KpiCard
                label="Group exposure"
                value={formatCrore(kpis.exposure)}
                note={`Lending EAD ${formatCrore(kpis.lendingExposure)} · Insurance SI ${formatCrore(kpis.insuranceExposure)}`}
              />
              <KpiCard
                label="Group climate risk score (EWCRS)"
                value={kpis.ewcrs === null ? "—" : kpis.ewcrs.toFixed(1)}
                badge={<BandBadge band={kpis.band} />}
                note={
                  kpis.unscoredExposure > 0
                    ? `0–100, exposure-weighted. ${formatCrore(kpis.unscoredExposure)} has no score and is left out.`
                    : "0–100, exposure-weighted"
                }
              />
              <KpiCard
                label="Concentration (CI10)"
                value={formatPercent(kpis.ci10)}
                note={`of exposure in the ${CONCENTRATION.ci10DistrictCount} highest-scoring districts`}
              />
              <KpiCard
                label={`Climate loss (${kpis.lossLabel})`}
                value={formatCrore(kpis.loss)}
                note={
                  <>
                    ΔECL {formatCrore(kpis.deltaEcl)} ·{" "}
                    {kpis.insuranceLossLabel} {formatCrore(kpis.insuranceLoss)}.{" "}
                    {kpis.insuranceLossLabel === "AAL" ? "AAL" : "Claims"}:{" "}
                    {ILLUSTRATIVE_CLAIMS_LABEL}
                  </>
                }
              />
            </dl>
            {output.excluded.rows > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                {output.excluded.rows.toLocaleString("en-IN")} rows (
                {formatCrore(output.excluded.exposure)}) are in districts
                without hazard data and are left out of every figure.
              </p>
            )}
            {output.meta.mode === "event" && (
              <p className="mt-3 text-xs text-muted-foreground">
                Event mode: the loss is the event&apos;s. Scores, CI10 and
                hotspots stay on the chronic hazard so they compare across
                modes.
              </p>
            )}
          </section>

          <section
            aria-labelledby="bands-title"
            className="flex flex-col gap-3"
          >
            <div>
              <h2 id="bands-title" className="text-lg font-semibold">
                Exposure by entity and RAG band
              </h2>
              <p className="text-sm text-muted-foreground">
                Each loan or policy is banded by its own segment&apos;s climate
                risk score in its district (Red above 70).
              </p>
            </div>
            <EntityBandChart bars={bars} />
          </section>

          <section
            aria-labelledby="hotspots-title"
            className="flex flex-col gap-3"
          >
            <div>
              <h2 id="hotspots-title" className="text-lg font-semibold">
                Group hotspots ({hotspots.length})
              </h2>
              <p className="text-sm text-muted-foreground">
                Red districts in the top 10% by exposure for at least{" "}
                {CONCENTRATION.hotspotMinEntities} entities: where losses in one
                entity are likely to coincide with losses in another.
              </p>
            </div>
            <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
              <HotspotTable
                rows={hotspots}
                selected={selected}
                onSelect={setSelected}
              />
              <HotspotMiniMap
                rows={hotspots}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
