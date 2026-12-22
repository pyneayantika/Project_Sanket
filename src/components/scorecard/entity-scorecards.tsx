"use client";
/**
 * Entities page (PRD M3, M3b; ROADMAP 3.4, 3.4b): one tab per entity. NBFC and HFC show the
 * lending scorecard, GI the insurance scorecard with climate-shifted exposure. LendingScreen
 * layout (ADR-086): the entity switch sits beside the title; "ΔECL by horizon" comes from three
 * chronic side runs (baseline, 2030, 2050 on the header's scenario) in a short-lived worker, so
 * nothing leaves the browser.
 */
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { InsuranceScorecard } from "@/components/scorecard/insurance-scorecard";
import { LendingScorecard } from "@/components/scorecard/lending-scorecard";
import { ENTITIES, ENTITY_LABELS, HORIZON_RUNS } from "@/config";
import type { EntityCode } from "@/config";
import { deltaEclByHorizon, horizonInputs } from "@/lib/lending-charts";
import { LENDING_ENTITIES } from "@/lib/scorecard";
import { selectOutput, type AppState, type AppStore } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { useSideRuns, type CreateEngine } from "@/store/use-side-runs";

/**
 * The horizon runs depend on the book, the coefficients and the header's scenario only. They
 * start once the page has its own figures (and HORIZON_RUNS.deferMs later), never alongside them.
 */
const depsOf = (s: AppState) => [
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

export function EntityScorecards({
  initial = "NBFC",
  createEngine,
  horizonDeferMs = HORIZON_RUNS.deferMs,
}: {
  initial?: EntityCode;
  /** Engine for the horizon runs; defaults to a Web Worker (tests pass the engine API). */
  createEngine?: CreateEngine;
  /** Wait before the horizon runs (tests pass 0). */
  horizonDeferMs?: number;
}) {
  const horizons = useSideRuns(
    depsOf,
    build,
    (outputs) => deltaEclByHorizon(outputs, LENDING_ENTITIES),
    createEngine,
    horizonDeferMs,
  );
  const output = useAppStore(selectOutput);
  const running = useAppStore((s) => s.results.status === "running");
  const hazard = useAppStore((s) => s.hazard);
  const horizon = useAppStore((s) => s.horizon);
  const scenario = useAppStore((s) => s.scenario);
  const [active, setActive] = useState<EntityCode>(initial);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + ENTITIES.length) % ENTITIES.length;
    setActive(ENTITIES[next]!);
    tabs.current[next]?.focus();
  };

  const context =
    horizon === "baseline"
      ? "the observed baseline"
      : `${horizon}, ${scenario} scenario`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Entity scorecards
          </h1>
          <p className="text-sm text-muted-foreground">
            Climate-adjusted credit risk by entity, for {context}. Horizon and
            scenario are in the header.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Entity"
          className="flex gap-1 rounded-lg border border-border bg-card p-1"
        >
          {ENTITIES.map((e, i) => (
            <button
              key={e}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${e}`}
              aria-selected={active === e}
              aria-controls={`${id}-panel`}
              tabIndex={active === e ? 0 : -1}
              onClick={() => setActive(e)}
              onKeyDown={(ev) => onKey(ev, i)}
              className={`h-8 rounded-md px-3 text-sm ${
                active === e
                  ? "bg-brand font-medium text-brand-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {ENTITY_LABELS[e]}
            </button>
          ))}
        </div>
      </div>

      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${active}`}
        // Dim stale results while they rerun; never the "Scoring…" message (axe contrast, 4.6).
        className={running && output ? "opacity-60" : ""}
      >
        <p aria-live="polite" className="sr-only">
          {running ? "Updating results…" : ""}
        </p>
        {!output ? (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            Scoring the portfolio…
          </p>
        ) : LENDING_ENTITIES.includes(active) ? (
          <LendingScorecard
            entity={active}
            output={output}
            hazard={hazard}
            horizons={
              horizons.status === "ready"
                ? { status: "ready", value: horizons.value.get(active) }
                : horizons
            }
            scenario={scenario}
            horizon={horizon}
          />
        ) : (
          <InsuranceScorecard entity={active} output={output} hazard={hazard} />
        )}
      </div>
    </div>
  );
}
