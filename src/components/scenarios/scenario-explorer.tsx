"use client";
/**
 * Scenario Explorer (PRD M6, ROADMAP 5.1, ADR-075): the scenario × horizon matrix of group loss
 * and score, a change map from baseline to the chosen scenario, the districts whose group score
 * rises most, and the caveats (A-08, A-09, A-20). The 7 chronic runs go through a short-lived
 * worker on the page's portfolio and assumptions; nothing leaves the browser. Picking a cell
 * changes this page only; the header's horizon and scenario drive the other pages (PO, 5.1).
 */
import { useMemo, useState } from "react";
import { BandBadge, InfoRef } from "@/components/kpi";
import { ChangeMap, signed } from "@/components/scenarios/change-map";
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
    <td className="p-1 align-top">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onPick}
        className={`flex w-full flex-col items-start gap-0.5 rounded-md border p-3 text-left ${
          selected
            ? "border-brand ring-2 ring-brand"
            : "border-border hover:bg-muted"
        }`}
      >
        {/* The name is the visible text with the cell's point before it
            (no aria-label, so the spoken name matches what is shown). */}
        <span className="sr-only">{pointLabel(point)}: group loss </span>
        <span className="text-lg font-semibold tabular-nums">
          {formatCrore(cell.loss)}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {signedCrore(cell.lossChange)} vs baseline
        </span>
        <span className="mt-1 flex items-center gap-2 text-sm tabular-nums">
          Score {cell.ewcrs === null ? "—" : cell.ewcrs.toFixed(1)}
          {cell.ewcrsChange !== null && (
            <span className="text-xs text-muted-foreground">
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

  const a20 = inversion && (
    <p className="text-sm">
      <strong>A-20:</strong> each scenario&apos;s median uses a different set of
      climate models (orderly 28, hothouse 24, reference 29). So in{" "}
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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <p className="text-xs tracking-wide text-muted-foreground">Scenarios</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Scenario Explorer
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          How the group&apos;s climate loss and score change by 2030 and 2050
          under three NGFS-proxy scenarios, on today&apos;s book (no growth).
          Physical risk only. Picking a cell changes the comparison on this
          page; the header&apos;s horizon and scenario drive the other pages.
        </p>
      </div>

      <section aria-labelledby="matrix-title" className="flex flex-col gap-2">
        <h2
          id="matrix-title"
          className="flex items-center gap-1.5 text-lg font-semibold"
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">
                Group climate loss and exposure-weighted climate risk score by
                scenario and horizon. Select a future cell to compare it with
                baseline on the map.
              </caption>
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="p-1 font-medium">
                    Scenario (NGFS proxy)
                  </th>
                  <th scope="col" className="p-1 font-medium">
                    Baseline (observed)
                  </th>
                  {FUTURE_HORIZONS.map((h) => (
                    <th key={h} scope="col" className="p-1 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row, i) => (
                  <tr key={row.scenario}>
                    <th
                      scope="row"
                      className="p-1 text-left align-top font-normal"
                    >
                      <span className="font-medium">
                        {SCENARIO_LABELS[row.scenario]}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {SCENARIO_PROXIES[row.scenario].ngfs} ·{" "}
                        {SCENARIO_PROXIES[row.scenario].ssp}
                      </span>
                    </th>
                    {i === 0 && (
                      <td
                        rowSpan={matrix.rows.length}
                        className="p-1 align-top"
                      >
                        <div className="flex h-full flex-col gap-0.5 rounded-md border border-border bg-muted/40 p-3">
                          <span className="text-lg font-semibold tabular-nums">
                            {formatCrore(matrix.baseline.loss)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            ΔECL {formatCrore(matrix.baseline.deltaEcl)} · AAL{" "}
                            {formatCrore(matrix.baseline.insuranceLoss)}
                          </span>
                          <span className="mt-1 flex items-center gap-2 text-sm tabular-nums">
                            Score{" "}
                            {matrix.baseline.ewcrs === null
                              ? "—"
                              : matrix.baseline.ewcrs.toFixed(1)}
                            <BandBadge band={matrix.baseline.band} />
                          </span>
                          <span className="mt-2 text-xs text-muted-foreground">
                            Same for every scenario: observed climate.
                          </span>
                        </div>
                      </td>
                    )}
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
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Score: exposure-weighted climate risk score of the group (0–100). AAL
          is illustrative, not a catastrophe model.
        </p>
        {a20}
      </section>

      <section aria-labelledby="change-title" className="flex flex-col gap-2">
        <h2
          id="change-title"
          className="flex items-center gap-1.5 text-lg font-semibold"
        >
          Change in group score: baseline → {label}
          <InfoRef refKey="groupScore" />
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The group district score is the exposure-weighted score of the
          group&apos;s loans and policies in each district, in score points
          (0–100). Districts where the group has no exposure are grey.
        </p>
        {changes ? (
          <ChangeMap changes={changes} names={names} label={label} />
        ) : (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            The map appears once the scenarios have run.
          </p>
        )}
      </section>

      <section aria-labelledby="movers-title" className="flex flex-col gap-2">
        <h2 id="movers-title" className="text-lg font-semibold">
          Biggest movers: {label}
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The {SCENARIO_EXPLORER.moversCount} districts whose group score rises
          most from baseline, with the peril whose hazard score rises most.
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
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Group exposure
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Score, baseline → {label}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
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
        {compare.horizon === "2050" && a20}
      </section>

      <section
        aria-labelledby="caveats-title"
        className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-4"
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
            <strong>Today&apos;s book:</strong> the portfolio is held constant;
            only the climate changes. 2030 is the 2020–2039 climate, 2050 the
            2040–2059 climate.
          </li>
        </ul>
      </section>
    </div>
  );
}
