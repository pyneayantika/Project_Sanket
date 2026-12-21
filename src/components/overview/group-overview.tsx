"use client";
/**
 * M4 Group Overview (PRD M4, ROADMAP 3.3), the landing page. Direction A (ADR-083): an insight
 * headline (where the Red exposure sits), the climate loss as the lead figure, then the other
 * KPIs, exposure by entity × RAG band, the highest scores, and the group hotspots with a
 * mini-map. Every figure is read from the engine output (METHODOLOGY §6.5, §6.6).
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CONCENTRATION, ILLUSTRATIVE_CLAIMS_LABEL, MAP } from "@/config";
import { EntityBandChart } from "@/components/charts/entity-band-chart";
import { BandBadge } from "@/components/kpi/band-badge";
import { KpiCard } from "@/components/kpi/kpi-card";
import { HotspotTable } from "@/components/tables/hotspot-table";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  entityBandBars,
  hotspotRows,
  overviewHeadline,
  overviewKpis,
  redExposureInsight,
  topDistrictsByScore,
} from "@/lib/overview";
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

/** How many of the highest-scoring districts the Overview lists. */
const TOP_SCORES = 5;

const card =
  "rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(20_32_43/0.04)]";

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
  const top = useMemo(
    () => (output ? topDistrictsByScore(output, hazard, TOP_SCORES) : []),
    [output, hazard],
  );
  const headline = useMemo(() => {
    if (!output) return null;
    const first = hotspots[0];
    return overviewHeadline(
      redExposureInsight(output),
      first ? first.name : null,
    );
  }, [output, hotspots]);

  const context =
    horizon === "baseline"
      ? "Observed baseline"
      : `${horizon} · ${scenario[0]!.toUpperCase()}${scenario.slice(1)} scenario`;
  const lossShare =
    kpis && kpis.loss > 0
      ? Math.min(1, Math.max(0, kpis.deltaEcl / kpis.loss))
      : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-3xl flex-col gap-2">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Group overview · {context}
          </p>
          {/* Two lines reserved, so the page does not move when the headline arrives (4.6). */}
          <h1 className="min-h-[4.5rem] font-serif text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-[2rem] sm:leading-[1.15]">
            {headline
              ? headline.headline
              : "Correlated climate exposure across the group"}
          </h1>
          <p className="min-h-10 text-sm leading-5 text-muted-foreground">
            {headline
              ? headline.detail
              : "Lending and insurance together. Change the horizon and scenario in the header."}
          </p>
        </div>
        <Link
          href="/export"
          className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted"
        >
          Board summary
        </Link>
      </div>

      <p aria-live="polite" className="sr-only">
        {running ? "Updating results…" : ""}
      </p>

      {!kpis || !output ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
          Scoring the portfolio…
        </p>
      ) : (
        <>
          <section aria-labelledby="kpi-title">
            <h2 id="kpi-title" className="sr-only">
              Headline figures
            </h2>
            <dl
              className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.45fr_1fr_1fr_1fr] ${running ? "opacity-60" : ""}`}
            >
              <div className="sm:col-span-2 xl:col-span-1">
                <KpiCard
                  tone="lead"
                  label={`Climate loss (${kpis.lossLabel})`}
                  value={formatCrore(kpis.loss)}
                  visual={
                    <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                      <span
                        className="h-full bg-[#8fb6d8]"
                        style={{ width: `${lossShare * 100}%` }}
                      />
                      <span
                        className="h-full"
                        style={{
                          width: `${(1 - lossShare) * 100}%`,
                          background: MAP.colours.amber,
                        }}
                      />
                    </span>
                  }
                  note={
                    <>
                      ΔECL {formatCrore(kpis.deltaEcl)} ·{" "}
                      {kpis.insuranceLossLabel}{" "}
                      {formatCrore(kpis.insuranceLoss)}.{" "}
                      {kpis.insuranceLossLabel === "AAL" ? "AAL" : "Claims"}:{" "}
                      {ILLUSTRATIVE_CLAIMS_LABEL}
                    </>
                  }
                />
              </div>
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
                label="Group exposure"
                value={formatCrore(kpis.exposure)}
                note={`Lending EAD ${formatCrore(kpis.lendingExposure)} · Insurance SI ${formatCrore(kpis.insuranceExposure)}`}
              />
              <KpiCard
                label="Concentration (CI10)"
                value={formatPercent(kpis.ci10)}
                note={`of exposure in the ${CONCENTRATION.ci10DistrictCount} highest-scoring districts`}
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

          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <section
              aria-labelledby="bands-title"
              className={`${card} flex flex-col gap-3`}
            >
              <div>
                <h2
                  id="bands-title"
                  className="font-serif text-lg font-semibold"
                >
                  Exposure by entity and RAG band
                </h2>
                <p className="text-sm text-muted-foreground">
                  Each loan or policy is banded by its own segment&apos;s
                  climate risk score in its district (Red above 70).
                </p>
              </div>
              <EntityBandChart bars={bars} />
            </section>

            <section
              aria-labelledby="top-title"
              className={`${card} flex flex-col gap-3`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="top-title" className="font-serif text-lg font-semibold">
                  Highest group climate risk scores
                </h2>
                <Link
                  href="/map"
                  className="text-sm font-medium text-brand underline-offset-4 hover:underline"
                >
                  Open map
                </Link>
              </div>
              {top.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No district has a score.
                </p>
              ) : (
                <ol className="flex flex-col divide-y divide-border">
                  {top.map((d, i) => (
                    <li
                      key={d.code}
                      className="grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-3 gap-y-1 py-2.5"
                    >
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {d.name}
                          {d.state ? (
                            <span className="font-normal text-muted-foreground">
                              , {d.state}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {formatCrore(d.exposure)} exposure
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-serif text-lg font-semibold tabular-nums">
                          {d.score.toFixed(1)}
                        </span>
                        <BandBadge band={d.band} />
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section
            aria-labelledby="hotspots-title"
            className={`${card} flex flex-col gap-3`}
          >
            <div>
              <h2
                id="hotspots-title"
                className="font-serif text-lg font-semibold"
              >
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
