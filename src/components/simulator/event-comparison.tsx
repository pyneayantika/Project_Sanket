"use client";
/**
 * Saved events and the side-by-side comparison (PRD M5, ROADMAP 4.4, ADR-059). Saved events
 * are settings only, kept in memory for this tab. Each is re-run on the current portfolio,
 * horizon, scenario and assumptions in a short-lived worker, so the page's own results are
 * untouched and the columns are always comparable; nothing leaves the browser.
 */
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { EVENT_COMPARE, ILLUSTRATIVE_CLAIMS_LABEL } from "@/config";
import {
  compareRows,
  eventSummary,
  type EventSummary,
} from "@/lib/event-compare";
import { formatCrore } from "@/lib/format";
import type { AppState, EngineRunner, SavedEvent } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";
import { createEngineWorker } from "@/workers/engine-client";

export type CreateEngine = () => {
  engine: EngineRunner;
  terminate: () => void;
};

/** What a comparison depends on (the active event is not one of them). */
const inputsOf = (s: AppState) =>
  [
    s.hazard,
    s.demo,
    s.upload,
    s.horizon,
    s.scenario,
    s.assumptions,
    s.savedEvents,
  ] as const;

type Inputs = ReturnType<typeof inputsOf>;

type Comparison =
  | { status: "ready"; inputs: Inputs; summaries: EventSummary[] }
  | { status: "error"; inputs: Inputs; message: string };

const sameInputs = (a: Inputs, b: Inputs) =>
  a.every((x, i) => Object.is(x, b[i]));

export function EventComparison({
  createEngine: create,
  onRun,
}: {
  createEngine?: CreateEngine;
  /** Makes a saved event the active one (the simulator also loads it into its form). */
  onRun: (event: SavedEvent) => void;
}) {
  const createEngine = create ?? createEngineWorker;
  const api = useAppStoreApi();
  const inputs = useAppStore(useShallow(inputsOf));
  const saved = useAppStore((s) => s.savedEvents);
  const remove = useAppStore((s) => s.removeSavedEvent);
  const [result, setResult] = useState<Comparison | null>(null);
  const comparing = saved.length >= 2;

  useEffect(() => {
    if (!comparing) return;
    const state = api.getState();
    const at = new Date().toISOString();
    const runInputs = inputsOf(state);
    const events = state.savedEvents;
    const jobs = events.map((e) => state.eventInput(e, at));
    if (jobs.some((j) => j === null)) return;
    let cancelled = false;
    const { engine, terminate } = createEngine();
    void (async () => {
      try {
        const summaries: EventSummary[] = [];
        for (const [i, job] of jobs.entries()) {
          const output = await engine.run(job!);
          if (cancelled) return;
          summaries.push(eventSummary(output, events[i]!));
        }
        setResult({ status: "ready", inputs: runInputs, summaries });
      } catch (e) {
        if (!cancelled)
          setResult({
            status: "error",
            inputs: runInputs,
            message: e instanceof Error ? e.message : String(e),
          });
      } finally {
        terminate();
      }
    })();
    return () => {
      cancelled = true;
      terminate();
    };
    // `inputs` holds every dependency of the run (compared by reference, as EngineHost does).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, createEngine, comparing, ...inputs]);

  const current = result !== null && sameInputs(result.inputs, inputs);
  const rows =
    current && result.status === "ready" ? compareRows(result.summaries) : [];

  return (
    <section aria-labelledby="compare" className="flex flex-col gap-3">
      <h2 id="compare" className="text-lg font-semibold">
        Compare events ({saved.length} of {EVENT_COMPARE.maxSaved} saved)
      </h2>
      <p className="text-sm text-muted-foreground">
        Save up to {EVENT_COMPARE.maxSaved} events with &quot;Save for
        comparison&quot;. Each is re-run on the current data, horizon, scenario
        and assumptions, so the columns always compare like with like. Saved
        events stay in this browser tab only and are lost on reload.
      </p>

      {saved.length === 0 ? (
        <p className="text-sm">No saved events yet.</p>
      ) : (
        <ul aria-label="Saved events" className="flex flex-wrap gap-2">
          {saved.map((e) => (
            <li
              key={e.id}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-sm"
            >
              <span>{e.name}</span>
              <button
                type="button"
                onClick={() => onRun(e)}
                className="text-xs underline underline-offset-2"
                aria-label={`Run ${e.name}`}
              >
                Run
              </button>
              <button
                type="button"
                onClick={() => remove(e.id)}
                className="text-xs underline underline-offset-2"
                aria-label={`Remove ${e.name} from comparison`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {saved.length === 1 && (
        <p className="text-sm text-muted-foreground">
          Save one more event to compare.
        </p>
      )}

      {comparing && (
        <p role="status" className="text-sm text-muted-foreground">
          {!current
            ? "Comparing the saved events…"
            : result.status === "error"
              ? `The comparison could not run: ${result.message}`
              : "Comparison ready."}
        </p>
      )}

      {comparing && current && result.status === "ready" && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Saved events side by side</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Measure
                </th>
                {result.summaries.map((s, i) => (
                  <th
                    key={saved[i]?.id ?? i}
                    scope="col"
                    className="py-2 pr-3 text-right font-medium text-foreground"
                  >
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.key}
                  data-row={r.key}
                  className="border-b border-border/60"
                >
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                    {r.label}
                  </th>
                  {r.values.map((v, i) => (
                    <td
                      key={i}
                      className={`py-1.5 pr-3 text-right tabular-nums ${
                        r.largest === i ? "font-semibold" : ""
                      }`}
                    >
                      {typeof v === "number" && r.kind === "rupees"
                        ? formatCrore(v)
                        : typeof v === "number"
                          ? v.toLocaleString("en-IN")
                          : v}
                      {r.largest === i && (
                        <span className="sr-only"> (largest)</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Largest value in each row in bold. Claims:{" "}
            {ILLUSTRATIVE_CLAIMS_LABEL}
          </p>
        </div>
      )}
    </section>
  );
}
