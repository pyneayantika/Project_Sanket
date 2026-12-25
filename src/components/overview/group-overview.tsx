"use client";
/**
 * M4 Group Overview (PRD M4, ROADMAP 3.3), the landing page, in the design system's
 * GroupOverviewScreen look (ADR-087): a command view with solid tiles on the left, and India
 * shaded by group exposure on the right with the numbered hotspot register as cards under it, so
 * the map gets the width (ADR-096). Below it, the
 * entity × band chart and the hotspot table carry every value as text. Every figure is read
 * from the engine output (METHODOLOGY §6.5, §6.6).
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { HotspotMapLoading } from "@/components/overview/hotspot-map-frame";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  CONCENTRATION,
  HORIZON_RUNS,
  HORIZONS,
  ILLUSTRATIVE_CLAIMS_LABEL,
  MAP,
  type Horizon,
  type Scenario,
} from "@/config";
import {
  EntityBandChart,
  EntityBandRows,
} from "@/components/charts/entity-band-chart";
import { BandBadge } from "@/components/kpi/band-badge";
import { KpiCard } from "@/components/kpi/kpi-card";
import { HotspotTable } from "@/components/tables/hotspot-table";
import { formatCrore, formatPercent } from "@/lib/format";
import { horizonInputs } from "@/lib/lending-charts";
import {
  districtExposure,
  entityBandBars,
  groupLossByHorizon,
  hotspotEntities,
  hotspotRows,
  overviewKpis,
  type HorizonLoss,
} from "@/lib/overview";
import { selectOutput, type AppStore } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import {
  useSideRuns,
  type CreateEngine,
  type SideRuns,
} from "@/store/use-side-runs";

// Leaflet and the boundary file load after the figures (ADR-049).
const HotspotMiniMap = dynamic(
  () =>
    import("@/components/overview/hotspot-mini-map").then(
      (m) => m.HotspotMiniMap,
    ),
  // The same frame as the map, so the register under it does not move (ADR-096).
  { ssr: false, loading: () => <HotspotMapLoading /> },
);

const DARK = MAP.overviewDark;

// Three chronic runs for "Climate loss by horizon", started once the page has its own figures
// and HORIZON_RUNS.deferMs later, so they never slow the first paint.
const depsOf = (s: AppStore) => [
  s.hazard,
  s.demo,
  s.upload,
  s.assumptions,
  s.scenario,
  selectOutput(s) !== null,
];
const build = (s: AppStore, at: string) => {
  if (!selectOutput(s)) return null;
  const base = s.engineInput(at);
  return base ? horizonInputs(base, s.scenario) : null;
};
const finish = (outputs: Parameters<typeof groupLossByHorizon>[0]) =>
  groupLossByHorizon(outputs);

function PanelTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2
      id={id}
      className="rounded-md bg-card px-3 py-1.5 text-sm font-semibold"
    >
      {children}
    </h2>
  );
}

const horizonName = (h: Horizon, scenario: Scenario) =>
  h === "baseline" ? "Baseline" : `${h} ${scenario}`;

export function GroupOverview({
  createEngine,
  horizonDeferMs = HORIZON_RUNS.deferMs,
}: {
  /** Tests pass a fake engine; the page uses a short-lived worker. */
  createEngine?: CreateEngine;
  /** Wait before the horizon runs (tests pass 0). */
  horizonDeferMs?: number;
} = {}) {
  const output = useAppStore(selectOutput);
  const running = useAppStore((s) => s.results.status === "running");
  const hazard = useAppStore((s) => s.hazard);
  const horizon = useAppStore((s) => s.horizon);
  const scenario = useAppStore((s) => s.scenario);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<{ open: string | null; moved: boolean }>({
    open: null,
    moved: false,
  });

  const horizons = useSideRuns(
    depsOf,
    build,
    finish,
    createEngine,
    horizonDeferMs,
  );

  const kpis = useMemo(() => (output ? overviewKpis(output) : null), [output]);
  const bars = useMemo(() => (output ? entityBandBars(output) : []), [output]);
  const hotspots = useMemo(
    () => (output ? hotspotRows(output.group.hotspots, hazard) : []),
    [output, hazard],
  );
  const exposure = useMemo(
    () => (output ? districtExposure(output) : undefined),
    [output],
  );

  const open = useCallback((state: string | null) => {
    if (state === null) setSelected(null);
    setView({ open: state, moved: true });
  }, []);
  // The map sits above the register (ADR-096): a pick from the register brings the map back
  // into view when it has scrolled away, so the zoom is seen.
  const mapBox = useRef<HTMLElement>(null);
  const showMap = useCallback(() => {
    const el = mapBox.current;
    if (!el || typeof el.scrollIntoView !== "function") return;
    const r = el.getBoundingClientRect();
    if (r.top >= 0 && r.top < window.innerHeight / 2) return;
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)")
      ?.matches;
    el.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  }, []);
  const pick = useCallback(
    (code: string) => {
      if (code === selected) {
        open(null);
        return;
      }
      const row = hotspots.find((r) => r.code === code);
      setSelected(code);
      if (row?.state) setView({ open: row.state, moved: true });
    },
    [hotspots, selected, open],
  );

  const context =
    horizon === "baseline"
      ? "the observed baseline"
      : `${horizon}, ${scenario} scenario`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Group risk command view
          </h1>
          <p className="text-sm text-muted-foreground">
            Correlated climate exposure across lending and insurance, for{" "}
            {context}. Horizon and scenario are in the header.
          </p>
        </div>
        <Link
          href="/export"
          className="rounded-md border border-border bg-card px-3 py-2 text-sm font-medium"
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[21rem_minmax(0,1fr)]">
            <div
              className={`flex flex-col gap-3 ${running ? "opacity-60" : ""}`}
            >
              <section aria-labelledby="kpi-title">
                <h2 id="kpi-title" className="sr-only">
                  Headline figures
                </h2>
                <dl className="grid grid-cols-2 gap-2">
                  <KpiCard
                    tile
                    label="Group exposure"
                    value={formatCrore(kpis.exposure)}
                    note={`Lending EAD ${formatCrore(kpis.lendingExposure)} · Insurance SI ${formatCrore(kpis.insuranceExposure)}`}
                  />
                  <KpiCard
                    tile
                    label={`Climate loss (${kpis.lossLabel})`}
                    value={formatCrore(kpis.loss)}
                    note={`ΔECL ${formatCrore(kpis.deltaEcl)} · ${kpis.insuranceLossLabel} ${formatCrore(kpis.insuranceLoss)}`}
                  />
                  <KpiCard
                    tile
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
                    tile
                    label="Concentration (CI10)"
                    value={formatPercent(kpis.ci10)}
                    note={`of exposure in the ${CONCENTRATION.ci10DistrictCount} highest-scoring districts`}
                  />
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">
                  {kpis.insuranceLossLabel === "AAL" ? "AAL" : "Claims"}:{" "}
                  {ILLUSTRATIVE_CLAIMS_LABEL}
                </p>
                {output.excluded.rows > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {output.excluded.rows.toLocaleString("en-IN")} rows (
                    {formatCrore(output.excluded.exposure)}) are in districts
                    without hazard data and are left out of every figure.
                  </p>
                )}
                {output.meta.mode === "event" && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Event mode: the loss is the event&apos;s. Scores, CI10 and
                    hotspots stay on the chronic hazard so they compare across
                    modes.
                  </p>
                )}
              </section>

              <section
                aria-labelledby="band-tiles-title"
                className="flex flex-col gap-2"
              >
                <PanelTitle id="band-tiles-title">
                  Exposure by risk band
                </PanelTitle>
                <BandTiles
                  exposure={output.group.exposure}
                  byBand={output.group.exposureByBand}
                  hotspots={hotspots.length}
                />
              </section>

              <section
                aria-labelledby="entity-rows-title"
                className="flex flex-col gap-2"
              >
                <PanelTitle id="entity-rows-title">Bands by entity</PanelTitle>
                <div className="rounded-md bg-card p-3">
                  <EntityBandRows bars={bars} />
                </div>
              </section>

              <HorizonLossPanel
                runs={horizons}
                current={output.meta.mode === "event" ? "baseline" : horizon}
                scenario={scenario}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <section
                ref={mapBox}
                aria-label="Map of group exposure and hotspots"
                className="scroll-mt-28"
              >
                <HotspotMiniMap
                  rows={hotspots}
                  selected={selected}
                  onSelect={pick}
                  openState={view.open}
                  onOpen={open}
                  moved={view.moved}
                  exposure={exposure}
                />
              </section>

              <section
                aria-labelledby="hotspots-title"
                className="flex flex-col gap-2"
              >
                <PanelTitle id="hotspots-title">
                  {`Group hotspots (${hotspots.length})`}
                </PanelTitle>
                <p className="text-xs text-muted-foreground">
                  Red districts in the top 10% by exposure for at least{" "}
                  {CONCENTRATION.hotspotMinEntities} entities: where losses in
                  one entity are likely to coincide with losses in another.
                </p>
                {hotspots.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No group hotspots for this book and horizon.
                  </p>
                ) : (
                  <ol
                    aria-label="Hotspot register"
                    className="grid grid-cols-[minmax(0,1fr)] gap-2 p-0.5 sm:grid-cols-2 2xl:grid-cols-3"
                  >
                    {hotspots.map((r, i) => (
                      <li key={r.code}>
                        <button
                          type="button"
                          aria-pressed={r.code === selected}
                          onClick={() => {
                            pick(r.code);
                            showMap();
                          }}
                          className="grid h-full w-full grid-cols-[3rem_minmax(0,1fr)] gap-3 rounded-md bg-card p-2.5 text-left hover:bg-muted aria-pressed:bg-muted aria-pressed:outline-2 aria-pressed:outline-brand"
                        >
                          <span
                            aria-label={`Score ${r.score.toFixed(1)}`}
                            className="grid h-11 place-items-center rounded-md text-base font-bold tabular-nums"
                            style={{
                              background: DARK.hotspot,
                              color: "#fbfefb",
                            }}
                          >
                            {r.score.toFixed(0)}
                          </span>
                          <span className="flex min-w-0 flex-col text-xs">
                            <span className="truncate text-sm font-semibold">
                              {i + 1}. {r.name}
                            </span>
                            <span className="text-muted-foreground">
                              {r.state} · Red
                            </span>
                            <span>
                              <span className="tabular-nums">
                                {formatCrore(r.exposure)}
                              </span>{" "}
                              <span className="text-muted-foreground">
                                {hotspotEntities(r)}
                              </span>
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section
              aria-labelledby="bands-title"
              className="flex flex-col gap-3 rounded-lg border border-border p-5"
            >
              <div>
                <h2 id="bands-title" className="text-lg font-semibold">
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
              aria-labelledby="hotspot-detail-title"
              className="flex flex-col gap-3 rounded-lg border border-border p-5"
            >
              <div>
                <h2 id="hotspot-detail-title" className="text-lg font-semibold">
                  Hotspots by entity
                </h2>
                <p className="text-sm text-muted-foreground">
                  The register&apos;s districts with each entity&apos;s
                  exposure; &ldquo;top 10%&rdquo; marks the entities that make
                  it a hotspot.
                </p>
              </div>
              <HotspotTable
                rows={hotspots}
                selected={selected}
                onSelect={pick}
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

/** Red, Amber and Green shares of group exposure as solid tiles, and the hotspot count. */
function BandTiles({
  exposure,
  byBand,
  hotspots,
}: {
  exposure: number;
  byBand: { red: number; amber: number; green: number };
  hotspots: number;
}) {
  const share = (x: number) => formatPercent(exposure > 0 ? x / exposure : 0);
  // Light text on Red, dark on Amber and Green: each passes 4.5:1 at 12 px.
  const tiles = [
    { key: "red", label: "Red", value: byBand.red, fg: "#fbfefb" },
    { key: "amber", label: "Amber", value: byBand.amber, fg: "#04151a" },
    { key: "green", label: "Green", value: byBand.green, fg: "#04151a" },
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-2" data-testid="band-tiles">
      {tiles.map((t) => (
        <div
          key={t.key}
          className="flex flex-col rounded-md px-3 py-2.5"
          style={{ background: MAP.colours[t.key], color: t.fg }}
        >
          <dt className="text-xs font-semibold">{t.label}</dt>
          <dd className="text-[22px] leading-7 font-bold tabular-nums">
            {share(t.value)}
          </dd>
          <dd className="text-xs font-semibold tabular-nums">
            {formatCrore(t.value)}
          </dd>
        </div>
      ))}
      <div
        className="flex flex-col rounded-md px-3 py-2.5"
        style={{ background: "#bfd5d9", color: "#04151a" }}
      >
        <dt className="text-xs font-semibold">Group hotspots</dt>
        <dd className="text-[22px] leading-7 font-bold tabular-nums">
          {hotspots}
        </dd>
        <dd className="text-xs font-semibold">districts</dd>
      </div>
    </dl>
  );
}

/** Group loss at each horizon on the header's scenario; the current horizon is in the accent. */
function HorizonLossPanel({
  runs,
  current,
  scenario,
}: {
  runs: SideRuns<HorizonLoss[]>;
  current: Horizon;
  scenario: Scenario;
}) {
  if (runs.status === "idle") return null;
  const rows: (HorizonLoss | null)[] =
    runs.status === "ready" ? runs.value : HORIZONS.map(() => null);
  const max = Math.max(0, ...rows.map((r) => r?.loss ?? 0));
  return (
    <div className="flex flex-col gap-2">
      <PanelTitle id="horizon-loss-title">Climate loss by horizon</PanelTitle>
      <div className="rounded-md bg-card p-3">
        {runs.status === "error" ? (
          <p className="text-xs text-muted-foreground">
            The horizons could not be run ({runs.message}).
          </p>
        ) : (
          <table className="w-full text-xs" data-testid="horizon-loss">
            <caption className="sr-only">
              Group climate loss (ΔECL + AAL) by horizon, chronic risk,{" "}
              {scenario} scenario
            </caption>
            <tbody>
              {HORIZONS.map((h, i) => {
                const r = rows[i] ?? null;
                const on = h === current;
                return (
                  <tr key={h} data-horizon={h} data-current={on || undefined}>
                    <th
                      scope="row"
                      className="w-24 py-1 text-left font-normal whitespace-nowrap"
                    >
                      {horizonName(h, scenario)}
                    </th>
                    <td className="px-2 py-1" aria-hidden>
                      <span className="block h-2 rounded-sm bg-muted">
                        <span
                          className={`block h-full rounded-sm ${on ? "bg-brand" : "bg-brand/45"}`}
                          style={{
                            width:
                              r && max > 0 ? `${(r.loss / max) * 100}%` : 0,
                          }}
                        />
                      </span>
                    </td>
                    <td className="w-24 py-1 text-right whitespace-nowrap tabular-nums">
                      {r ? formatCrore(r.loss) : "…"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {runs.status === "running" && (
          <p role="status" className="sr-only">
            Running the three horizons…
          </p>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">
          Chronic risk, {scenario} scenario. AAL is illustrative, not a
          catastrophe model.
        </p>
      </div>
    </div>
  );
}
