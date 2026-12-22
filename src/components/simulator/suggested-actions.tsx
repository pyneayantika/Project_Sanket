"use client";
/**
 * Suggested actions for an event run (PRD M5, ROADMAP 4.3, ADR-058): METHODOLOGY §8 rules,
 * rule-based and not advice. Reserve figures use illustrative claims (§6.6).
 */
import { useMemo } from "react";
import { RAG, SUGGESTED_ACTIONS_NOTE } from "@/config";
import { suggestedActions } from "@/engine/alerts";
import type { AggregateResult } from "@/engine/aggregate";
import type { EventSpec } from "@/engine/hazard";
import type { DistrictName } from "@/lib/event-results";
import { formatCrore } from "@/lib/format";

/** District names listed per action before "and n more". */
const NAMED_DISTRICTS = 5;

export function SuggestedActions({
  output,
  event,
  names,
  inPanel = false,
}: {
  output: AggregateResult;
  event: EventSpec;
  names: ReadonlyMap<string, DistrictName>;
  /** In the Event Simulator side panel (ADR-085): the panel's tab names the list. */
  inPanel?: boolean;
}) {
  const actions = useMemo(
    () => suggestedActions(output, event),
    [output, event],
  );
  const nameOf = (code: string) => names.get(code)?.district_name ?? code;

  return (
    <section
      aria-labelledby="suggested-actions"
      className="flex flex-col gap-2"
    >
      <h3
        id="suggested-actions"
        className={inPanel ? "sr-only" : "text-base font-semibold"}
      >
        Suggested actions
      </h3>
      <p className="text-sm text-muted-foreground">{SUGGESTED_ACTIONS_NOTE}</p>
      {actions.length === 0 ? (
        <p className="rounded-md border border-border p-3 text-sm">
          No rule fires for this event. Peril rules need the event intensity
          above {RAG.redAbove} (Red) and group exposure in a matching segment;
          the hotspot rule needs a group hotspot in the footprint.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {actions.map((a) => {
            const shown = a.districts.slice(0, NAMED_DISTRICTS);
            const more = a.districts.length - shown.length;
            return (
              <li
                key={a.id}
                data-action={a.id}
                className="rounded-lg border border-border p-3"
              >
                <p
                  className={inPanel ? "text-sm font-semibold" : "font-medium"}
                >
                  {a.action}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Trigger: {a.trigger}
                </p>
                <p className="mt-2 text-sm">
                  {a.districts.length}{" "}
                  {a.districts.length === 1 ? "district" : "districts"},{" "}
                  {formatCrore(a.exposure)} exposure:{" "}
                  {shown.map((d) => nameOf(d.district_code)).join(", ")}
                  {more > 0 && ` and ${more} more`}.
                </p>
                {a.reserve !== null && (
                  <p className="mt-1 text-sm">
                    Initial event reserve basis: {formatCrore(a.reserve)}{" "}
                    <span className="text-muted-foreground">
                      (illustrative claims)
                    </span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
