"use client";
/**
 * The context bar on every page (RULES §1.6, ADR-083, ADR-084): data mode, assumptions and calculation mode as chips; Horizon and Scenario as segmented controls;
 * the Ask box and Export.
 */
import Link from "next/link";
import { AskBox } from "@/components/layout/ask-box";
import { LookSwitches } from "@/components/layout/look";
import { Segmented } from "@/components/layout/segmented";
import { DATA_MODE_LABELS } from "@/config/exports";
import { cn } from "@/lib/utils";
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

const chip =
  "inline-flex items-center gap-1.5 glass rounded-full px-3 py-1 text-[11px] font-medium text-muted-foreground";

export function Header() {
  const shell = useShell();
  const scenarioApplies = shell.horizon !== "baseline";
  const modeLabel = DATA_MODE_LABELS[shell.dataMode];
  const demo = shell.dataMode === "demo";

  return (
    <header className="print:hidden z-20 border-b border-border/60 bg-background/90 backdrop-blur-sm md:sticky md:top-0">
      <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 lg:px-10">
        <div className="hidden items-center gap-3 md:flex">
          <AskBox className="max-w-xl flex-1" />
          <div className="ml-auto">
            <LookSwitches />
          </div>
          <Link
            href="/export"
            className="inline-flex h-9 items-center rounded-full bg-ink px-5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] transition-transform hover:-translate-y-0.5"
          >
            Export
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <p
            className={cn(
              chip,
              demo
                ? "border-rag-amber/50 bg-rag-amber/10 text-foreground"
                : "border-brand/50 bg-brand/10 text-foreground",
            )}
            data-testid="data-mode"
          >
            <span
              aria-hidden
              className={cn(
                "live-dot size-1.5 rounded-full",
                demo ? "bg-rag-amber text-rag-amber" : "bg-brand text-brand",
              )}
            />
            {modeLabel}
          </p>
          <p
            className={cn(
              chip,
              shell.customAssumptions && "border-rag-amber text-foreground",
            )}
            data-testid="assumptions-state"
          >
            {shell.customAssumptions
              ? "Custom assumptions"
              : "Default assumptions"}
          </p>
          <p
            className={cn(
              chip,
              shell.eventName && "border-brand text-foreground",
            )}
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
          <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 xl:ml-auto xl:w-auto">
            <Segmented
              name="horizon"
              legend="Horizon"
              options={HORIZONS}
              value={shell.horizon}
              onChange={shell.setHorizon}
            />
            <Segmented
              name="scenario"
              legend="Scenario"
              options={SCENARIOS}
              value={shell.scenario}
              onChange={shell.setScenario}
              disabled={!scenarioApplies}
              describedBy="scenario-hint"
            />
          </div>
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
