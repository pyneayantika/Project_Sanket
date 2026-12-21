/**
 * Early Warning is V1, not MVP (PRD M7, RELEASE-PLAN.md §4). This page says what it will do
 * and points to what works today; it fetches nothing and shows no alerts (ADR-084).
 */
import Link from "next/link";

const PLANNED = [
  "A 7-day forecast for every district centroid, refreshed every 6 hours, with the time it was last updated.",
  "An alert table: district, peril, Amber or Red, the day it hits, exposure by entity and a suggested action.",
  "If the forecast cannot be fetched, the last saved snapshot with a warning, never a blank page.",
  "A daily digest for collections and claims teams.",
] as const;

const card =
  "rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(20_32_43/0.04)]";

export function EarlyWarningPlanned() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Act · planned for V1
        </p>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">
          Early Warning
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Next-7-day district alerts for collections and claims teams, so field
          activity can be planned before a heatwave, heavy rain or a cyclone
          arrives. It is not in this prototype: it needs operational users to
          act on the alerts.
        </p>
      </header>

      <section aria-labelledby="planned-title" className={card}>
        <h2 id="planned-title" className="text-lg font-semibold">
          What it will do
        </h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm leading-6">
          {PLANNED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="today-title" className={card}>
        <h2 id="today-title" className="text-lg font-semibold">
          What you can use today
        </h2>
        <ul className="mt-3 flex flex-col gap-3 text-sm leading-6">
          <li>
            <Link
              href="/simulator"
              className="font-medium text-brand underline underline-offset-4"
            >
              Event Simulator
            </Link>
            : run a cyclone, heavy-rain or heatwave event over chosen districts
            and see the loss for each entity, with suggested actions.
          </li>
          <li>
            <Link
              href="/backtest"
              className="font-medium text-brand underline underline-offset-4"
            >
              Backtest Lab
            </Link>
            : the early-warning method shown on past events, next to the chronic
            score (a method demo on synthetic data, not evidence).
          </li>
        </ul>
      </section>
    </div>
  );
}
