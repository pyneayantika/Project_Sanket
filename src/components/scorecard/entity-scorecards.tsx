"use client";
/**
 * Entities page (PRD M3, ROADMAP 3.4): one tab per entity. NBFC and HFC show the lending
 * scorecard; the GI scorecard arrives with the insurance exposure layer (ROADMAP 3.4b).
 */
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { LendingScorecard } from "@/components/scorecard/lending-scorecard";
import { ENTITIES, ENTITY_LABELS } from "@/config";
import type { EntityCode } from "@/config";
import { LENDING_ENTITIES } from "@/lib/scorecard";
import { selectOutput } from "@/store/app-store";
import { useAppStore } from "@/store/provider";

export function EntityScorecards({
  initial = "NBFC",
}: {
  initial?: EntityCode;
}) {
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs tracking-wide text-muted-foreground">Entities</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Entity scorecards
        </h1>
        <p className="text-sm text-muted-foreground">
          Climate-adjusted PD, LGD and ECL overlay for each entity, for{" "}
          {context}. Change the horizon and scenario in the header.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Entity"
        className="flex gap-1 border-b border-border"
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
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              active === e
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground"
            }`}
          >
            {ENTITY_LABELS[e]}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${active}`}
        className={running ? "opacity-60" : ""}
      >
        <p aria-live="polite" className="sr-only">
          {running ? "Updating results…" : ""}
        </p>
        {!LENDING_ENTITIES.includes(active) ? (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            The general insurance scorecard (sum insured, SI in Red districts,
            AAL) comes with the insurance exposure layer. Its book already
            counts in the Group Overview.
          </p>
        ) : output ? (
          <LendingScorecard entity={active} output={output} hazard={hazard} />
        ) : (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            Scoring the portfolio…
          </p>
        )}
      </div>
    </div>
  );
}
