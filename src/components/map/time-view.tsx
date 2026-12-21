"use client";
/**
 * Baseline → 2030 → 2050 over the map: the same setting as the header's horizon. The scenario
 * is chosen in the header and named here, because it applies from 2030 (PRD M1).
 */
import type { Horizon } from "@/config";
import { useAppStore } from "@/store/provider";

const STEPS: readonly { value: Horizon; label: string }[] = [
  { value: "baseline", label: "Baseline" },
  { value: "2030", label: "2030" },
  { value: "2050", label: "2050" },
];

export function TimeView() {
  const horizon = useAppStore((s) => s.horizon);
  const scenario = useAppStore((s) => s.scenario);
  const setHorizon = useAppStore((s) => s.setHorizon);
  return (
    <div
      role="group"
      aria-label="Time view"
      className="inline-flex rounded-lg border border-border bg-card p-1"
    >
      {STEPS.map((step) => {
        const on = step.value === horizon;
        return (
          <button
            key={step.value}
            type="button"
            aria-pressed={on}
            onClick={() => setHorizon(step.value)}
            className={`flex min-w-20 flex-col items-center rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground ${
              on
                ? "bg-brand font-medium text-brand-foreground"
                : "text-foreground hover:bg-muted"
            }`}
          >
            {step.label}
            <span className="text-xs font-normal">
              {step.value === "baseline" ? "observed" : scenario}
            </span>
          </button>
        );
      })}
    </div>
  );
}
