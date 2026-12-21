"use client";
/**
 * M5 Event Simulator, event definition (PRD M5, ROADMAP 4.1, ADR-056): peril, intensity with
 * its band and IMD-style category (METHODOLOGY §6.4, A-28), footprint from a preset, a state,
 * single districts or the map. "Run event" switches every page to event mode for this event;
 * "Back to chronic" clears it. Results (4.2) with suggested actions (4.3); saved events and
 * the side-by-side comparison (4.4).
 */
import { useCallback, useMemo, useState } from "react";
import {
  EventComparison,
  type CreateEngine,
} from "@/components/simulator/event-comparison";
import { useLook } from "@/components/layout/look";
import { EventResultsPanel } from "@/components/simulator/event-results-panel";
import { FootprintMap } from "@/components/simulator/footprint-map";
import {
  EVENT_COMPARE,
  EVENT_INTENSITY,
  EVENT_PRESETS,
  MAP,
  PERILS,
  type Peril,
} from "@/config";
import {
  addToFootprint,
  footprintExposure,
  intensityLabel,
  presetFootprint,
  sameEvent,
  statesOf,
  toggleDistrict,
  type DistrictInfo,
} from "@/lib/event";
import { formatCrore } from "@/lib/format";
import { modeColour } from "@/lib/hazard-map";
import type { SaveEventResult, SavedEvent } from "@/store/app-store";
import { useAppStore } from "@/store/provider";

type Draft = { peril: Peril; intensity: number; footprint: string[] };

const SAVE_TEXT: Record<SaveEventResult, string> = {
  saved: "Saved for comparison.",
  duplicate: "This event is already saved.",
  full: `${EVENT_COMPARE.maxSaved} events are saved: remove one to save another.`,
};

const BAND_TEXT = {
  green: "Below Amber: no event claims, small PD uplift",
  amber: "Amber: Amber damage ratios",
  red: "Red: Red damage ratios",
} as const;

const n = (x: number) => x.toLocaleString("en-IN");

export function EventSimulator({
  createEngine,
}: {
  /** Engine for comparison runs; defaults to a Web Worker (tests pass the engine API). */
  createEngine?: CreateEngine;
} = {}) {
  const { dark } = useLook();
  const hazard = useAppStore((s) => s.hazard);
  const portfolio = useAppStore((s) => s.upload ?? s.demo);
  const active = useAppStore((s) => (s.mode === "event" ? s.event : null));
  const setEvent = useAppStore((s) => s.setEvent);
  const results = useAppStore((s) => s.results);
  const saveEvent = useAppStore((s) => s.saveEvent);
  const savedEvents = useAppStore((s) => s.savedEvents);
  const [saveStatus, setSaveStatus] = useState<SaveEventResult | null>(null);

  const [draft, setDraft] = useState<Draft>(() =>
    active
      ? { ...active, footprint: [...active.footprint] }
      : {
          peril: "cyclone",
          intensity: EVENT_INTENSITY.initial,
          footprint: [],
        },
  );
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");

  const districts: readonly DistrictInfo[] = useMemo(
    () => hazard ?? [],
    [hazard],
  );
  const byCode = useMemo(
    () => new Map(districts.map((d) => [d.district_code, d])),
    [districts],
  );
  const states = useMemo(() => statesOf(districts), [districts]);
  const stateCodes = states.find((s) => s.state === state)?.codes ?? [];
  const label = intensityLabel(draft.peril, draft.intensity);
  const exposure = useMemo(
    () =>
      footprintExposure(
        draft.footprint,
        portfolio?.loans ?? [],
        portfolio?.policies ?? [],
      ),
    [draft.footprint, portfolio],
  );
  const presetOf = (d: Draft) =>
    EVENT_PRESETS.find((p) =>
      sameEvent(d, {
        peril: p.peril,
        intensity: p.intensity,
        footprint: presetFootprint(p, districts),
      }),
    );
  const isRunning = sameEvent(draft, active);

  const toggle = useCallback(
    (code: string) =>
      setDraft((d) => ({ ...d, footprint: toggleDistrict(d.footprint, code) })),
    [],
  );

  const runSaved = useCallback(
    (e: SavedEvent) => {
      setDraft({
        peril: e.peril,
        intensity: e.intensity,
        footprint: [...e.footprint],
      });
      setSaveStatus(null);
      setEvent({
        name: e.name,
        peril: e.peril,
        intensity: e.intensity,
        footprint: e.footprint,
      });
    },
    [setEvent],
  );

  const run = () => {
    const preset = presetOf(draft);
    setSaveStatus(null);
    setEvent({
      ...draft,
      name:
        preset?.title ??
        `Custom ${draft.peril} event, intensity ${draft.intensity}`,
    });
  };

  if (!hazard)
    return (
      <p className="text-sm text-muted-foreground">Loading the hazard data…</p>
    );

  const output =
    results.status === "ready" && results.output.meta.mode === "event"
      ? results.output
      : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Event simulator
        </h1>
        <p className="text-sm text-muted-foreground">
          Define an event (peril, intensity and the districts it hits) and run
          it through the whole group. Losses use the event; scores stay those of
          the horizon and scenario in the header.
        </p>
      </div>

      <section aria-labelledby="presets" className="flex flex-col gap-2">
        <h2 id="presets" className="text-lg font-semibold">
          Start from a preset
        </h2>
        <div className="flex flex-wrap gap-2">
          {EVENT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.description}
              onClick={() =>
                setDraft({
                  peril: p.peril,
                  intensity: p.intensity,
                  footprint: presetFootprint(p, districts),
                })
              }
              className="h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
            >
              {p.title}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-labelledby="footprint-map"
          className="flex flex-col gap-2"
        >
          <h2 id="footprint-map" className="text-lg font-semibold">
            Footprint
          </h2>
          <FootprintMap
            districts={districts}
            footprint={draft.footprint}
            onToggle={toggle}
          />
          <p className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span
                aria-hidden
                className="inline-block h-3 w-3 rounded-sm"
                style={{ background: modeColour(MAP.colours.footprint, dark) }}
              />
              In the footprint
            </span>
            <span className="flex items-center gap-1">
              <span
                aria-hidden
                className="inline-block h-3 w-3 rounded-sm border border-border"
                style={{
                  background: modeColour(MAP.colours.outsideFootprint, dark),
                }}
              />
              Not hit
            </span>
          </p>
        </section>

        <div className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Peril</legend>
            <div className="flex gap-4 text-sm">
              {PERILS.map((p) => (
                <label key={p} className="flex items-center gap-1 capitalize">
                  <input
                    type="radio"
                    name="peril"
                    value={p}
                    checked={draft.peril === p}
                    onChange={() => setDraft((d) => ({ ...d, peril: p }))}
                  />
                  {p}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1">
            <label htmlFor="intensity" className="text-sm font-medium">
              Intensity: {draft.intensity}
            </label>
            <input
              id="intensity"
              type="range"
              min={EVENT_INTENSITY.min}
              max={EVENT_INTENSITY.max}
              step={EVENT_INTENSITY.step}
              value={draft.intensity}
              aria-valuetext={`${draft.intensity}, ${label.category}, ${label.band}`}
              onChange={(e) =>
                setDraft((d) => ({ ...d, intensity: Number(e.target.value) }))
              }
            />
            <p className="text-sm" data-testid="intensity-label">
              <span className="font-medium">{label.category}</span> ·{" "}
              {BAND_TEXT[label.band]}
            </p>
            <p className="text-xs text-muted-foreground">
              A 0–100 hazard score, not a wind speed or rainfall amount
              (assumption A-28).
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              State
              <select
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  setDistrict("");
                }}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm font-normal"
              >
                <option value="">Choose a state</option>
                {states.map((s) => (
                  <option key={s.state} value={s.state}>
                    {s.state} ({s.codes.length})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!state}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  footprint: addToFootprint(d.footprint, stateCodes),
                }))
              }
              className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              Add all districts of {state || "the state"}
            </button>
            <label className="flex flex-col gap-1 text-sm font-medium">
              District
              <select
                value={district}
                disabled={!state}
                onChange={(e) => setDistrict(e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm font-normal disabled:opacity-50"
              >
                <option value="">Choose a district</option>
                {stateCodes
                  .map((c) => byCode.get(c)!)
                  .sort((a, b) =>
                    a.district_name.localeCompare(b.district_name),
                  )
                  .map((d) => (
                    <option key={d.district_code} value={d.district_code}>
                      {d.district_name}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!district}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  footprint: addToFootprint(d.footprint, [district]),
                }))
              }
              className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              Add district
            </button>
          </div>
        </div>
      </div>

      <section aria-labelledby="in-footprint" className="flex flex-col gap-2">
        <h2 id="in-footprint" className="text-lg font-semibold">
          In the footprint: {n(draft.footprint.length)}{" "}
          {draft.footprint.length === 1 ? "district" : "districts"}
        </h2>
        <p className="text-sm" data-testid="footprint-exposure">
          {n(exposure.loans)} loans (EAD {formatCrore(exposure.ead)}) and{" "}
          {n(exposure.policies)} policies (sum insured{" "}
          {formatCrore(exposure.sumInsured)}).
        </p>
        {draft.footprint.length > 0 && (
          <ul className="flex max-h-40 flex-wrap gap-2 overflow-auto">
            {draft.footprint.map((code) => {
              const d = byCode.get(code);
              const name = d ? `${d.district_name}, ${d.state_name}` : code;
              return (
                <li
                  key={code}
                  className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs"
                >
                  {name}
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() => toggle(code)}
                    className="px-1"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={run}
            disabled={draft.footprint.length === 0 || isRunning}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {isRunning ? "This event is running" : "Run event"}
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, footprint: [] }))}
            disabled={draft.footprint.length === 0}
            className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
          >
            Clear footprint
          </button>
          {active && (
            <button
              type="button"
              onClick={() =>
                setSaveStatus(
                  saveEvent({ ...active, name: active.name ?? "Event" }),
                )
              }
              disabled={savedEvents.some((e) => sameEvent(e, active))}
              className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              Save for comparison
            </button>
          )}
          {active && (
            <button
              type="button"
              onClick={() => setEvent(null)}
              className="h-9 rounded-md border border-border px-3 text-sm"
            >
              Back to chronic
            </button>
          )}
        </div>
        {saveStatus && (
          <p role="status" className="text-sm">
            {SAVE_TEXT[saveStatus]}
          </p>
        )}
        {draft.footprint.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Pick a preset, a state or districts, or click the map.
          </p>
        )}
      </section>

      {active &&
        (output ? (
          <EventResultsPanel
            name={active.name ?? "Event"}
            output={output}
            event={active}
            names={byCode}
          />
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Running the event…
          </p>
        ))}

      <EventComparison onRun={runSaved} createEngine={createEngine} />
    </div>
  );
}
