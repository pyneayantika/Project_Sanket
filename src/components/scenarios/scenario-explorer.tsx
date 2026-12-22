"use client";
/**
 * Scenario Explorer (PRD M6, ROADMAP 5.1, ADR-075; HazardMapScreen layout, ADR-088): the scenario × horizon matrix of group loss
 * and score, a change map from baseline to the chosen scenario, the districts whose group score
 * rises most, and the caveats (A-08, A-09, A-20). The 7 chronic runs go through a short-lived
 * worker on the page's portfolio and assumptions; nothing leaves the browser. Picking a cell
 * changes this page only; the header's horizon and scenario drive the other pages (PO, 5.1).
 */
import { useMemo, useState } from "react";
import { BandBadge, InfoRef } from "@/components/kpi";
import {
  ChangeMap,
  MapPlaceholder,
  signed,
} from "@/components/scenarios/change-map";
import {
  HAZARD,
  MAP,
  SCENARIO_EXPLORER,
  SCENARIO_PROXIES,
  type Scenario,
} from "@/config";
import { formatCrore } from "@/lib/format";
import {
  BASELINE_POINT,
  biggestMovers,
  districtChanges,
  FUTURE_HORIZONS,
  findSummary,
  heatInversion,
  matrixInputs,
  scenarioMatrix,
  summariseAll,
  type FuturePoint,
  type MatrixCell,
} from "@/lib/scenario-explorer";
import type { AppState, AppStore } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { useSideRuns, type CreateEngine } from "@/store/use-side-runs";

const SCENARIO_LABELS: Record<Scenario, string> = {
  orderly: "Orderly",
  delayed: "Delayed",
  hothouse: "Hothouse",
};

export const pointLabel = (p: FuturePoint) =>
  `${p.horizon} · ${SCENARIO_LABELS[p.scenario]}`;

const signedCrore = (rupees: number) =>
  `${rupees > 0 ? "+" : rupees < 0 ? "−" : ""}${formatCrore(Math.abs(rupees))}`;

/** What the matrix depends on: the book and the coefficients, not the header's horizon. */
const depsOf = (s: AppState) => [s.hazard, s.demo, s.upload, s.assumptions];

const build = (s: AppStore, at: string) => {
  const base = s.engineInput(at);
  return base ? matrixInputs(base) : null;
};

function Cell({
  cell,
  selected,
  onPick,
}: {
  cell: MatrixCell;
  selected: boolean;
  onPick: () => void;
}) {
  const point = {
    horizon: cell.horizon,
    scenario: cell.scenario,
  } as FuturePoint;
  return (
    <td className="p-0.5 align-top">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onPick}
        className={`flex w-full flex-col items-start gap-0.5 rounded-md border px-2.5 py-2 text-left ${
          selected
            ? "border-brand bg-muted ring-1 ring-brand"
            : "border-border hover:bg-muted"
        }`}
      >
        {/* The name is the visible text with the cell's point before it
            (no aria-label, so the spoken name matches what is shown). */}
        <span className="sr-only">{pointLabel(point)}: group loss </span>
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
          {formatCrore(cell.loss)}
        </span>
        <span className="text-[11px] whitespace-nowrap tabular-nums text-muted-foreground">
          {signedCrore(cell.lossChange)}
          <span className="sr-only"> vs baseline</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
          <span className="sr-only">Score </span>
          {cell.ewcrs === null ? "—" : cell.ewcrs.toFixed(1)}
          {cell.ewcrsChange !== null && (
            <span className="text-muted-foreground">
              ({signed(cell.ewcrsChange)})
            </span>
          )}
          <BandBadge band={cell.band} />
        </span>
        <span className="sr-only">. Compare on the map</span>
      </button>
    </td>
  );
}

/** Year and scenario to compare with baseline, floating over the map (ADR-088). */
function ComparePicker({
  value,
  onChange,
}: {
  value: FuturePoint;
  onChange: (p: FuturePoint) => void;
}) {
  const button = (on: boolean) =>
    `rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground ${
      on
        ? "bg-brand font-medium text-brand-foreground"
        : "text-foreground hover:bg-muted"
    }`;
  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-1.5">
      <span className="px-2 text-xs text-muted-foreground">
        Baseline compared with
      </span>
      <div role="group" aria-label="Year to compare" className="flex gap-1">
        {FUTURE_HORIZONS.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={value.horizon === h}
            onClick={() => onChange({ ...value, horizon: h })}
            className={button(value.horizon === h)}
          >
            {h}
          </button>
        ))}
      </div>
      <span aria-hidden className="h-6 w-px bg-border" />
      <div role="group" aria-label="Scenario to compare" className="flex gap-1">
        {(Object.keys(SCENARIO_LABELS) as Scenario[]).map((sc) => (
          <button
            key={sc}
            type="button"
            aria-pressed={value.scenario === sc}
            onClick={() => onChange({ ...value, scenario: sc })}
            className={button(value.scenario === sc)}
          >
            {SCENARIO_LABELS[sc]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ScenarioExplorer({
  createEngine,
}: {
  createEngine?: CreateEngine;
}) {
  const hazard = useAppStore((s) => s.hazard);
  const headerHorizon = useAppStore((s) => s.horizon);
  const headerScenario = useAppStore((s) => s.scenario);
  const [compare, setCompare] = useState<FuturePoint>(() =>
    headerHorizon === "baseline"
      ? SCENARIO_EXPLORER.defaultCompare
      : { horizon: headerHorizon, scenario: headerScenario },
  );
  const run = useSideRuns(
    depsOf,
    build,
    (outputs) => summariseAll(outputs),
    createEngine,
  );
  const summaries = run.status === "ready" ? run.value : null;

  const matrix = useMemo(
    () => (summaries ? scenarioMatrix(summaries) : null),
    [summaries],
  );
  const changes = useMemo(
    () =>
      summaries
        ? districtChanges(
            findSummary(summaries, BASELINE_POINT),
            findSummary(summaries, compare),
          )
        : null,
    [summaries, compare],
  );
  const movers = useMemo(
    () => (changes && hazard ? biggestMovers(changes, hazard, compare) : []),
    [changes, hazard, compare],
  );
  const names = useMemo(
    () =>
      new Map(
        (hazard ?? []).map((d) => [
          d.district_code,
          `${d.district_name}, ${d.state_name}`,
        ]),
      ),
    [hazard],
  );
  const inversion = useMemo(
    () => (hazard ? heatInversion(hazard) : null),
    [hazard],
  );
  const label = pointLabel(compare);

  const a20 = (small = false) =>
    inversion && (
      <p className={small ? "text-xs text-muted-foreground" : "text-sm"}>
        <strong>A-20:</strong> each scenario&apos;s median uses a different set
        of climate models (orderly 28, hothouse 24, reference 29). So in{" "}
        {inversion.count} districts the 2050 heat score is lower under hothouse
        than orderly, by up to {inversion.maxPoints.toFixed(1)} score points
        (METHODOLOGY A-20: up to about 6 hot days a year), mainly in{" "}
        {inversion.states
          .slice(0, 4)
          .map((s) => `${s.state} (${s.count})`)
          .join(", ")}
        . A common model set is planned for V1.
      </p>
    );

  const current = matrix?.rows.find((r) => r.scenario === compare.scenario)
    ?.cells[compare.horizon];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[23rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight">
                Scenario Explorer
              </h1>
              <p className="text-xs text-muted-foreground">
                Group climate loss and score by 2030 and 2050 under three
                NGFS-proxy scenarios, on today&apos;s book (no growth). Physical
                risk only. Choices here change this page only; the header drives
                the other pages.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-md bg-muted p-3">
                <dt className="text-xs text-muted-foreground">
                  Climate loss, {label}
                </dt>
                <dd className="text-xl font-semibold whitespace-nowrap tabular-nums">
                  {current ? formatCrore(current.loss) : "…"}
                </dd>
                <dd className="text-xs text-muted-foreground tabular-nums">
                  {current
                    ? `${signedCrore(current.lossChange)} vs baseline`
                    : "ΔECL + illustrative AAL"}
                </dd>
              </div>
              <div className="rounded-md bg-muted p-3">
                <dt className="text-xs text-muted-foreground">
                  Group risk score, {label}
                </dt>
                <dd className="flex items-baseline gap-2 text-xl font-semibold tabular-nums">
                  {current?.ewcrs == null ? "…" : current.ewcrs.toFixed(1)}
                  {current && <BandBadge band={current.band} />}
                </dd>
                <dd className="text-xs text-muted-foreground tabular-nums">
                  {current?.ewcrsChange != null
                    ? `${signed(current.ewcrsChange)} points vs baseline`
                    : "0–100, exposure-weighted"}
                </dd>
              </div>
            </dl>
            {matrix && (
              <p
                className="text-xs text-muted-foreground"
                data-testid="baseline-line"
              >
                Baseline (observed, same for every scenario):{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCrore(matrix.baseline.loss)}
                </span>{" "}
                (ΔECL {formatCrore(matrix.baseline.deltaEcl)} · AAL{" "}
                {formatCrore(matrix.baseline.insuranceLoss)}), score{" "}
                {matrix.baseline.ewcrs === null
                  ? "—"
                  : matrix.baseline.ewcrs.toFixed(1)}{" "}
                <BandBadge band={matrix.baseline.band} />
              </p>
            )}
          </section>

          <section
            aria-labelledby="matrix-title"
            className="flex flex-col gap-2"
          >
            <h2
              id="matrix-title"
              className="flex items-center gap-1.5 rounded-md bg-card px-3 py-1.5 text-sm font-semibold"
            >
              Group climate loss (ΔECL + AAL) and score
              <InfoRef refKey="scenarios" />
            </h2>
            {run.status === "error" ? (
              <p role="alert" className="text-sm">
                The scenario runs failed: {run.message}
              </p>
            ) : !matrix ? (
              <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
                Running the 7 scenarios…
              </p>
            ) : (
              <table className="w-full table-fixed text-sm">
                <caption className="sr-only">
                  Group climate loss and exposure-weighted climate risk score by
                  scenario and horizon, with the change from baseline. Select a
                  cell to compare it with baseline on the map.
                </caption>
                <colgroup>
                  <col className="w-[6.5rem]" />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="p-1 font-medium">
                      Scenario
                    </th>
                    {FUTURE_HORIZONS.map((h) => (
                      <th key={h} scope="col" className="p-1 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.rows.map((row) => (
                    <tr key={row.scenario}>
                      <th
                        scope="row"
                        className="p-1 text-left align-top font-normal"
                      >
                        <span className="font-medium">
                          {SCENARIO_LABELS[row.scenario]}
                        </span>
                        <span className="block text-[11px] leading-4 text-muted-foreground">
                          {SCENARIO_PROXIES[row.scenario].ngfs} ·{" "}
                          {SCENARIO_PROXIES[row.scenario].ssp}
                        </span>
                      </th>
                      {FUTURE_HORIZONS.map((h) => (
                        <Cell
                          key={h}
                          cell={row.cells[h]}
                          selected={
                            compare.horizon === h &&
                            compare.scenario === row.scenario
                          }
                          onPick={() =>
                            setCompare({ horizon: h, scenario: row.scenario })
                          }
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="text-xs text-muted-foreground">
              Each cell: group loss, change from baseline, and score (change)
              with its band. Score: exposure-weighted climate risk score of the
              group (0–100). AAL is illustrative, not a catastrophe model.
            </p>
            {a20(true)}
          </section>
        </div>

        <section
          aria-labelledby="change-title"
          className="flex min-w-0 flex-col gap-2"
        >
          <h2 id="change-title" className="sr-only">
            Change in group score: baseline → {label}
          </h2>
          {changes ? (
            <ChangeMap
              changes={changes}
              names={names}
              label={label}
              controls={<ComparePicker value={compare} onChange={setCompare} />}
            />
          ) : (
            <MapPlaceholder
              text={
                run.status === "error"
                  ? "The map needs the scenario runs, which failed."
                  : "The map appears once the scenarios have run."
              }
            />
          )}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            The group district score is the exposure-weighted score of the
            group&apos;s loans and policies in each district, in score points
            (0–100).
            <InfoRef refKey="groupScore" />
          </div>
        </section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section
          aria-labelledby="movers-title"
          className="flex flex-col gap-2 rounded-lg border border-border p-5"
        >
          <h2 id="movers-title" className="text-lg font-semibold">
            Biggest movers: {label}
          </h2>
          <p className="text-sm text-muted-foreground">
            The {SCENARIO_EXPLORER.moversCount} districts whose group score
            rises most from baseline, with the peril whose hazard score rises
            most.
          </p>
          {movers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <caption className="sr-only">
                  Districts with the biggest rise in group score, baseline to{" "}
                  {label}
                </caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      District
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Group exposure
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Score, baseline → {label}
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Change
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      Main driver (hazard score)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {movers.map((m) => (
                    <tr key={m.code} className="border-b border-border/60">
                      <th
                        scope="row"
                        className="py-1.5 pr-3 text-left font-normal"
                      >
                        {m.name}
                        <span className="block text-xs text-muted-foreground">
                          {m.state}
                        </span>
                      </th>
                      <td className="py-1.5 pr-3 text-right tabular-nums">
                        {formatCrore(m.exposure)}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">
                        {m.baseline.toFixed(1)} → {m.selected.toFixed(1)}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-medium tabular-nums">
                        {signed(m.change)}
                      </td>
                      <td className="py-1.5">
                        {m.driver
                          ? `${MAP.perilLabels[m.driver.peril]} ${signed(m.driver.change)}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {changes
                ? "No district with group exposure has a score in both runs."
                : "The list appears once the scenarios have run."}
            </p>
          )}
          {compare.horizon === "2050" && a20()}
        </section>

        <section
          aria-labelledby="caveats-title"
          className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5"
        >
          <h2 id="caveats-title" className="text-base font-semibold">
            Caveats
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>
              <strong>Proxy mapping (A-09):</strong> the scenarios are mapped to
              CMIP6 pathways as an approximation:{" "}
              {(Object.keys(SCENARIO_PROXIES) as Scenario[])
                .map(
                  (s) =>
                    `${SCENARIO_LABELS[s]} = NGFS ${SCENARIO_PROXIES[s].ngfs} ≈ ${SCENARIO_PROXIES[s].ssp}`,
                )
                .join("; ")}
              . Physical risk only; transition risk is V2.
            </li>
            <li>
              <strong>Cyclone (A-08):</strong> there is no reliable downscaled
              cyclone projection, so future cyclone hazard equals baseline (×
              {HAZARD.cycloneFutureMultiplier.toFixed(1)}). Changes on the coast
              come from heat and rain only.
            </li>
            <li>
              <strong>Today&apos;s book:</strong> the portfolio is held
              constant; only the climate changes. 2030 is the 2020–2039 climate,
              2050 the 2040–2059 climate.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
