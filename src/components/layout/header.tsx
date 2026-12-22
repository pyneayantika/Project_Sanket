"use client";

import Link from "next/link";
import { DATA_MODE_LABELS } from "@/config/exports";
import {
  METHODOLOGY_PAGE,
  METHODOLOGY_STAGE,
  METHODOLOGY_TRIAL_TEXT,
  METHODOLOGY_VERSION,
} from "@/config/version";
import { useShell, type Horizon, type Scenario } from "@/store/shell";

const HORIZONS: { value: Horizon; label: string }[] = [
  { value: "baseline", label: "Baseline" },
  { value: "2030", label: "2030" },
  { value: "2050", label: "2050" },
];

const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: "orderly", label: "Orderly" },
  { value: "delayed", label: "Delayed" },
  { value: "hothouse", label: "Hothouse" },
];

export function Header() {
  const shell = useShell();
  const scenarioApplies = shell.horizon !== "baseline";
  const modeLabel = DATA_MODE_LABELS[shell.dataMode];

  return (
    <header className="print:hidden sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4 lg:px-10">
        <Link
          href="/"
          className="text-sm font-semibold tracking-tight text-brand"
        >
          Sanket
        </Link>
        <p
          className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium tracking-wide text-foreground"
          data-testid="data-mode"
        >
          {modeLabel}
        </p>
        <span className="flex items-center gap-2">
          <Link
            href={METHODOLOGY_PAGE}
            title="Read the methodology: every formula, coefficient and threshold behind the figures"
            className="rounded-sm text-xs tabular-nums text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            data-testid="methodology-link"
          >
            Methodology {METHODOLOGY_VERSION}
          </Link>
          <span
            className="rounded-full border border-dashed border-muted-foreground px-2 py-0.5 text-[11px] font-medium text-foreground"
            title={METHODOLOGY_TRIAL_TEXT.stageTitle}
            data-testid="methodology-stage"
          >
            {METHODOLOGY_STAGE}
          </span>
        </span>
        <p
          className={
            shell.customAssumptions
              ? "rounded-full border border-rag-amber px-3 py-1 text-xs font-medium text-foreground"
              : "text-xs text-muted-foreground"
          }
          data-testid="assumptions-state"
        >
          {shell.customAssumptions
            ? "Custom assumptions"
            : "Default assumptions"}
        </p>
        <p
          className={
            shell.eventName
              ? "flex items-center gap-2 rounded-full border border-brand px-3 py-1 text-xs font-medium text-foreground"
              : "text-xs text-muted-foreground"
          }
          data-testid="calc-mode"
        >
          {shell.eventName ? (
            <>
              <span>
                Event: {shell.eventName} · {shell.eventDistricts}{" "}
                {shell.eventDistricts === 1 ? "district" : "districts"}
              </span>
              <button
                type="button"
                onClick={() => shell.setEvent(null)}
                className="underline underline-offset-2"
              >
                Back to chronic
              </button>
            </>
          ) : (
            "Chronic risk"
          )}
        </p>
        <div className="ml-auto flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Horizon
            <select
              aria-label="Horizon"
              className="h-9 min-w-28 rounded-md border border-border bg-background px-2 text-sm text-foreground"
              value={shell.horizon}
              onChange={(event) =>
                shell.setHorizon(event.target.value as Horizon)
              }
            >
              {HORIZONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Scenario
            <select
              aria-label="Scenario"
              className="h-9 min-w-32 rounded-md border border-border bg-background px-2 text-sm text-foreground disabled:text-muted-foreground"
              value={shell.scenario}
              disabled={!scenarioApplies}
              aria-describedby="scenario-hint"
              onChange={(event) =>
                shell.setScenario(event.target.value as Scenario)
              }
            >
              {SCENARIOS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <Link
            href="/export"
            className="inline-flex h-9 items-center rounded-md bg-brand px-3 text-sm font-medium text-brand-foreground"
          >
            Export
          </Link>
        </div>
      </div>
      <p id="scenario-hint" className="sr-only">
        {scenarioApplies
          ? "Scenario applies to the selected horizon."
          : "Baseline uses observed climatology. The scenario applies from 2030."}
      </p>
    </header>
  );
}
