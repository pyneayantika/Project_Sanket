"use client";
/**
 * M5 Event Simulator, event definition (PRD M5, ROADMAP 4.1, ADR-056): peril, intensity with
 * its band and IMD-style category (METHODOLOGY §6.4, A-28), footprint from a preset, a state,
 * single districts or the map. "Run event" switches every page to event mode for this event;
 * "Back to chronic" clears it. Results (4.2) with suggested actions (4.3); saved events and
 * the side-by-side comparison (4.4).
 *
 * Dashboard look (ADR-085, EventSimulatorScreen): the map zooms to the event; presets and the
 * waterfall float over it; a fixed side panel holds the selected district, the largest losses,
 * the suggested actions and the event setup. The tables under the map repeat every figure.
 */
import { useCallback, useMemo, useState } from "react";
import { EventWaterfall } from "@/components/charts";
import type { MapFocus } from "@/components/map/leaflet-map";
import { SuggestedActions } from "@/components/simulator/suggested-actions";
import {
  EventComparison,
  type CreateEngine,
} from "@/components/simulator/event-comparison";
import { EventResultsPanel } from "@/components/simulator/event-results-panel";
import { FootprintMap } from "@/components/simulator/footprint-map";
import {
  EVENT_COMPARE,
  EVENT_INTENSITY,
  EVENT_PRESETS,
  ILLUSTRATIVE_CLAIMS_LABEL,
  MAP,
  PERILS,
  type Peril,
} from "@/config";
import type { EngineOutput } from "@/engine";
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
import { eventResults, type EventResults } from "@/lib/event-results";
import { eventPill, lossNodes } from "@/lib/event-stage";
import { formatCrore, formatPercent } from "@/lib/format";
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

const DARK = MAP.eventDark;

type PanelView = "losses" | "actions" | "setup";

const VIEWS: readonly { id: PanelView; label: string }[] = [
  { id: "losses", label: "Largest losses" },
  { id: "actions", label: "Suggested actions" },
  { id: "setup", label: "Event setup" },
];

const media = (query: string) =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia(query).matches;

/** Zoom to these districts: 0.6 s, or a jump for reduced motion; clear of the floating cards. */
function focusOn(codes: readonly string[]): MapFocus {
  const wide = media("(min-width: 1024px)");
  return {
    codes: [...codes],
    seconds: media("(prefers-reduced-motion: reduce)") ? 0 : DARK.zoomSeconds,
    padTopLeft: wide ? [32, 96] : [16, 16],
    padBottomRight: wide ? [32, 230] : [16, 16],
  };
}

export function EventSimulator({
  createEngine,
}: {
  /** Engine for comparison runs; defaults to a Web Worker (tests pass the engine API). */
  createEngine?: CreateEngine;
} = {}) {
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
  /** null: follow the run (setup until results arrive, then the largest losses). */
  const [view, setView] = useState<PanelView | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(() =>
    active ? focusOn(active.footprint) : null,
  );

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
      setView(null);
      setPicked(null);
      setFocus(focusOn(e.footprint));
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
    setView(null);
    setPicked(null);
    setFocus(focusOn(draft.footprint));
    setEvent({
      ...draft,
      name:
        preset?.title ??
        `Custom ${draft.peril} event, intensity ${draft.intensity}`,
    });
  };

  const output: EngineOutput | null =
    hazard &&
    active &&
    results.status === "ready" &&
    results.output.meta.mode === "event"
      ? results.output
      : null;
  const outcome: EventResults | null = useMemo(
    () =>
      output && active ? eventResults(output, active.footprint, byCode) : null,
    [output, active, byCode],
  );
  const centroids = useMemo(
    () =>
      new Map(
        (hazard ?? []).flatMap((d) =>
          d.centroid
            ? [[d.district_code, [d.centroid[1], d.centroid[0]]] as const]
            : [],
        ) as [string, [number, number]][],
      ),
    [hazard],
  );
  const rows = outcome?.byDistrict ?? [];
  const current = rows.find((r) => r.key === picked) ?? rows[0] ?? null;
  const panelView: PanelView = view ?? (outcome ? "losses" : "setup");
  const editing = panelView === "setup" || !outcome;
  const nodes = useMemo(
    () =>
      outcome && !editing
        ? lossNodes(outcome.byDistrict, centroids, current?.key ?? null)
        : [],
    [outcome, editing, centroids, current],
  );

  if (!hazard)
    return (
      <p className="text-sm text-muted-foreground">Loading the hazard data…</p>
    );

  const shownEvent = active && !editing ? active : draft;
  const maxLoss = rows[0]?.loss ?? 0;
  const currentInfo = current ? byCode.get(current.key) : undefined;

  const setup = (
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
          className="accent-brand"
        />
        <p className="text-sm" data-testid="intensity-label">
          <span className="font-medium">{label.category}</span> ·{" "}
          {BAND_TEXT[label.band]}
        </p>
        <p className="text-xs text-muted-foreground">
          A 0–100 hazard score, not a wind speed or rainfall amount (assumption
          A-28).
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
          onClick={() => {
            const next = addToFootprint(draft.footprint, stateCodes);
            setDraft((d) => ({ ...d, footprint: next }));
            setFocus(focusOn(next));
          }}
          className="h-9 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-50"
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
              .sort((a, b) => a.district_name.localeCompare(b.district_name))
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
          className="h-9 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-50"
        >
          Add district
        </button>
      </div>

      <section aria-labelledby="in-footprint" className="flex flex-col gap-2">
        <h3 id="in-footprint" className="text-base font-semibold">
          In the footprint: {n(draft.footprint.length)}{" "}
          {draft.footprint.length === 1 ? "district" : "districts"}
        </h3>
        <p className="text-sm" data-testid="footprint-exposure">
          {n(exposure.loans)} loans (EAD {formatCrore(exposure.ead)}) and{" "}
          {n(exposure.policies)} policies (sum insured{" "}
          {formatCrore(exposure.sumInsured)}).
        </p>
        {draft.footprint.length > 0 && (
          <ul className="flex max-h-32 flex-wrap gap-2 overflow-auto">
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
        {draft.footprint.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Pick a preset, a state or districts, or click the map.
          </p>
        )}
      </section>
    </div>
  );

  const runButtons = (
    <div className="flex flex-wrap gap-3 border-t border-border pt-3">
      <button
        type="button"
        onClick={run}
        disabled={draft.footprint.length === 0 || isRunning}
        className="h-9 rounded-md bg-brand px-3 text-sm font-medium text-brand-foreground disabled:opacity-50"
      >
        {isRunning ? "This event is running" : "Run event"}
      </button>
      <button
        type="button"
        onClick={() => setDraft((d) => ({ ...d, footprint: [] }))}
        disabled={draft.footprint.length === 0}
        className="h-9 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-50"
      >
        Clear footprint
      </button>
    </div>
  );

  const losses = (
    <ul className="flex flex-col gap-1" aria-label="Largest event losses">
      {rows.slice(0, DARK.listRows).map((r) => {
        const on = r.key === current?.key;
        return (
          <li key={r.key}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(r.key)}
              className={`grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted ${on ? "bg-brand/20 hover:bg-brand/25" : ""}`}
            >
              <span>{r.label.split(", ")[0]}</span>
              <span className="font-semibold tabular-nums">
                {formatCrore(r.loss)}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {r.exposure === null ? "—" : formatCrore(r.exposure)} exposure
              </span>
              <span className="text-right text-xs text-muted-foreground tabular-nums">
                {r.share === null ? "—" : formatPercent(r.share)}
              </span>
              <span
                aria-hidden
                className="col-span-2 mt-1 h-1 rounded-sm bg-border"
              >
                <span
                  className="block h-full rounded-sm bg-brand"
                  style={{
                    width: `${maxLoss > 0 ? (r.loss / maxLoss) * 100 : 0}%`,
                  }}
                />
              </span>
            </button>
          </li>
        );
      })}
      {rows.length > DARK.listRows && (
        <li className="px-2.5 pt-1 text-xs text-muted-foreground">
          {rows.length - DARK.listRows} more districts in the table below.
        </li>
      )}
      {rows.length === 0 && (
        <li className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          The group has no exposure in this footprint.
        </li>
      )}
    </ul>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="relative flex min-w-0 flex-col gap-2">
          <div className="z-10 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 lg:absolute lg:top-3 lg:left-3 lg:max-w-[calc(100%-1.5rem)]">
            <h1 className="text-xl font-semibold tracking-tight">
              Event Simulator
            </h1>
            <div
              role="group"
              aria-label="Preset event"
              className="flex flex-wrap gap-1 rounded-md border border-border p-0.5"
            >
              {EVENT_PRESETS.map((p) => {
                const on = presetOf(draft)?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.description}
                    aria-pressed={on}
                    onClick={() => {
                      const footprint = presetFootprint(p, districts);
                      setDraft({
                        peril: p.peril,
                        intensity: p.intensity,
                        footprint,
                      });
                      setView("setup");
                      setFocus(focusOn(footprint));
                    }}
                    className={`h-8 rounded px-3 text-sm font-medium ${on ? "bg-brand text-brand-foreground" : "hover:bg-muted"}`}
                  >
                    {p.title}
                  </button>
                );
              })}
            </div>
          </div>

          <FootprintMap
            districts={districts}
            footprint={shownEvent.footprint}
            onToggle={toggle}
            editing={editing}
            nodes={nodes}
            selected={current?.key ?? null}
            onSelect={(code) => {
              if (rows.some((r) => r.key === code)) setPicked(code);
            }}
            focus={focus}
          />

          {outcome && (
            <div className="z-10 rounded-lg border border-border bg-card px-4 pt-3.5 pb-3 lg:absolute lg:bottom-3 lg:left-3 lg:w-[30rem]">
              <h2 className="text-sm font-semibold">
                From today&apos;s expected loss to the event
              </h2>
              <EventWaterfall
                steps={outcome.waterfall}
                table={false}
                tone="dark"
              />
            </div>
          )}
          <div className="z-10 flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs lg:absolute lg:right-3 lg:bottom-3 lg:flex-col">
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block h-2.5 w-3.5 rounded-sm"
                style={{ background: DARK.accent }}
              />
              In the footprint
            </span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block h-2.5 w-3.5 rounded-sm"
                style={{ background: DARK.land }}
              />
              Outside
            </span>
            {nodes.length > 1 && (
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block h-0.5 w-3.5"
                  style={{ background: DARK.accent }}
                />
                Hit by the same event
              </span>
            )}
          </div>
        </div>

        <aside
          aria-label="Event panel"
          className="flex min-h-0 flex-col gap-4 rounded-lg border border-border bg-card p-5 lg:h-[760px]"
        >
          <span className="self-start rounded-full border border-border px-2.5 py-0.5 text-xs">
            {eventPill(
              shownEvent.peril,
              shownEvent.intensity,
              shownEvent.footprint.length,
            )}
          </span>

          {outcome && current ? (
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-xl font-semibold">
                  {currentInfo?.district_name ?? current.label}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {currentInfo?.state_name ?? ""} ·{" "}
                  {current.exposure === null
                    ? "—"
                    : formatCrore(current.exposure)}{" "}
                  group exposure in the footprint
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Event loss here
                  </p>
                  <p className="text-3xl font-semibold tracking-tight tabular-nums">
                    {formatCrore(current.loss)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    Share of group loss
                  </p>
                  <p className="text-3xl font-semibold tracking-tight tabular-nums">
                    {current.share === null
                      ? "—"
                      : formatPercent(current.share)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-xl font-semibold">
                {active ? (active.name ?? "Event") : "Set up an event"}
              </h2>
              {active && !output ? (
                <p role="status" className="text-sm text-muted-foreground">
                  Running the event…
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Choose a preset, the districts, the peril and the intensity,
                  then run the event through the whole group. Scores stay those
                  of the header&apos;s horizon and scenario (METHODOLOGY §6.5).
                </p>
              )}
            </div>
          )}

          {active && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setSaveStatus(
                    saveEvent({ ...active, name: active.name ?? "Event" }),
                  )
                }
                disabled={savedEvents.some((e) => sameEvent(e, active))}
                className="h-8 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-50"
              >
                Save for comparison
              </button>
              <button
                type="button"
                onClick={() => setEvent(null)}
                className="h-8 rounded-md border border-border px-3 text-sm hover:bg-muted"
              >
                Back to chronic
              </button>
            </div>
          )}
          {saveStatus && (
            <p role="status" className="text-sm">
              {SAVE_TEXT[saveStatus]}
            </p>
          )}

          <div
            role="group"
            aria-label="Panel view"
            className="flex gap-5 border-b border-border"
          >
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={panelView === v.id}
                disabled={v.id !== "setup" && !outcome}
                onClick={() => setView(v.id)}
                className={`-mb-px border-b-2 pt-1 pb-2 text-sm disabled:opacity-50 ${panelView === v.id ? "border-brand font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div key={panelView} className="min-h-0 flex-1 overflow-y-auto p-0.5">
            {panelView === "setup" || !outcome || !output || !active ? (
              setup
            ) : panelView === "losses" ? (
              losses
            ) : (
              <SuggestedActions
                output={output}
                event={active}
                names={byCode}
                inPanel
              />
            )}
          </div>

          {panelView === "setup" || !outcome ? runButtons : null}

          <p className="text-xs text-muted-foreground">
            Claims: {ILLUSTRATIVE_CLAIMS_LABEL} Suggested actions are
            rule-based, not advice.
          </p>
        </aside>
      </div>

      {active && output && (
        <EventResultsPanel
          name={active.name ?? "Event"}
          output={output}
          event={active}
          names={byCode}
        />
      )}

      <EventComparison onRun={runSaved} createEngine={createEngine} />
    </div>
  );
}
