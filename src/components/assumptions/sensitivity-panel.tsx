"use client";
/**
 * "±50% on all β" (PRD M8, ADR-053): three runs of the engine with every β × 0.5, × 1 and
 * × 1.5, all other assumptions as they are now, for the header's horizon, scenario and mode.
 * Runs in its own short-lived worker, so the page's results are untouched; nothing leaves
 * the browser. A run older than the inputs is marked as out of date.
 */
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { ENTITY_LABELS, SENSITIVITY } from "@/config";
import { formatCrore } from "@/lib/format";
import {
  scaleBeta,
  sensitivityRows,
  type SensitivityRow,
} from "@/lib/assumptions";
import type { AppState, EngineRunner } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";

export type CreateEngine = () => {
  engine: EngineRunner;
  terminate: () => void;
};

/** The state a run depends on; compared by reference, as EngineHost does. */
const inputsOf = (s: AppState) =>
  [
    s.hazard,
    s.demo,
    s.upload,
    s.horizon,
    s.scenario,
    s.mode,
    s.event,
    s.assumptions,
  ] as const;

type Run =
  | { status: "idle" }
  | { status: "running" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      rows: SensitivityRow[];
      inputs: ReturnType<typeof inputsOf>;
      context: string;
    };

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function SensitivityPanel({
  createEngine,
}: {
  createEngine: CreateEngine;
}) {
  const api = useAppStoreApi();
  const current = useAppStore(useShallow(inputsOf));
  const ready = useAppStore(
    (s) => s.hazard !== null && (s.upload ?? s.demo) !== null,
  );
  const [run, setRun] = useState<Run>({ status: "idle" });

  const start = async () => {
    const state = api.getState();
    const base = state.engineInput(new Date().toISOString());
    if (!base) return;
    const inputs = inputsOf(state);
    const context =
      state.horizon === "baseline"
        ? "observed baseline"
        : `${state.horizon}, ${state.scenario} scenario`;
    setRun({ status: "running" });
    const { engine, terminate } = createEngine();
    try {
      const at = (factor: number) =>
        engine.run({
          ...base,
          assumptions: scaleBeta(state.assumptions, factor),
        });
      const low = await at(SENSITIVITY.betaLow);
      const mid = await at(1);
      const high = await at(SENSITIVITY.betaHigh);
      setRun({
        status: "ready",
        rows: sensitivityRows(low, mid, high),
        inputs,
        context: `${context}${state.mode === "event" ? ", event mode" : ""}`,
      });
    } catch (e) {
      setRun({
        status: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      terminate();
    }
  };

  const stale =
    run.status === "ready" &&
    run.inputs.some((x, i) => !Object.is(x, current[i]));
  const low = `β × ${SENSITIVITY.betaLow}`;
  const high = `β × ${SENSITIVITY.betaHigh}`;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Runs the engine with every β at {pct(SENSITIVITY.betaLow)} and{" "}
        {pct(SENSITIVITY.betaHigh)} of its current value, everything else as it
        is now. The top end can grow by less than 50% where the PD uplift cap
        U_MAX binds.
      </p>
      <div>
        <button
          type="button"
          onClick={() => void start()}
          disabled={!ready || run.status === "running"}
          className="h-10 rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground disabled:opacity-50"
        >
          {run.status === "running" ? "Running…" : "Run ±50% on all β"}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {run.status === "running"
          ? "Running the sensitivity."
          : run.status === "ready"
            ? "Sensitivity ready."
            : ""}
      </p>
      {run.status === "error" && (
        <p role="alert" className="text-sm text-destructive">
          The sensitivity could not run: {run.message}
        </p>
      )}
      {run.status === "ready" && (
        <>
          {stale && (
            <p className="text-sm text-muted-foreground" role="status">
              ⚠ The inputs changed since this run. Run it again to update.
            </p>
          )}
          <RangeChart rows={run.rows} />
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="text-left text-xs text-muted-foreground">
              ΔECL (climate overlay) for the {run.context}
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  ΔECL
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {low}
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Current β
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {high}
                </th>
              </tr>
            </thead>
            <tbody>
              {run.rows.map((r) => (
                <tr key={r.key} className="border-b border-border">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {r.key === "group" ? "Group" : ENTITY_LABELS[r.key]}
                  </th>
                  <td className="py-2 pr-3">{formatCrore(r.low)}</td>
                  <td className="py-2 pr-3">{formatCrore(r.current)}</td>
                  <td className="py-2 pr-3">{formatCrore(r.high)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">
            Group ΔECL range: {formatCrore(run.rows[0]!.low)} to{" "}
            {formatCrore(run.rows[0]!.high)}.
          </p>
        </>
      )}
    </div>
  );
}

const rowLabel = (r: SensitivityRow) =>
  r.key === "group" ? "Group" : ENTITY_LABELS[r.key];

/**
 * ΔECL from β × low to β × high per row (LendingScreen, ADR-091): the accent bar spans the
 * range, the light tick marks the current β. Values are printed beside each bar and repeated
 * in the table under it, so the chart is never the only way to read them.
 */
export function RangeChart({ rows }: { rows: readonly SensitivityRow[] }) {
  const max = Math.max(0, ...rows.map((r) => r.high));
  const x = (v: number) => (max > 0 ? (100 * v) / max : 0);
  return (
    <figure className="flex flex-col gap-2" data-testid="sensitivity-chart">
      <div className="flex flex-col gap-2.5" aria-hidden>
        {rows.map((r) => (
          <div
            key={r.key}
            className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,9.5rem)] items-center gap-3 text-sm"
          >
            <span className="truncate">{rowLabel(r)}</span>
            <span className="relative block h-3 rounded-full bg-muted/40">
              <span
                className="absolute inset-y-0 rounded-full bg-brand"
                style={{
                  left: `${x(r.low)}%`,
                  width: `${x(r.high) - x(r.low)}%`,
                }}
              />
              <span
                className="absolute -inset-y-1 w-0.5 rounded bg-foreground"
                style={{ left: `calc(${x(r.current)}% - 1px)` }}
              />
            </span>
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              {formatCrore(r.low)} to {formatCrore(r.high)}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="text-xs text-muted-foreground">
        Bar: ΔECL from β × {SENSITIVITY.betaLow} to β × {SENSITIVITY.betaHigh};
        tick: current β. The table repeats the values.
      </figcaption>
    </figure>
  );
}
