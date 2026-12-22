"use client";
/**
 * Backtest Lab (PRD M12, ROADMAP 4.5.5 and 4.5.5b, METHODOLOGY §12 v0.12, ADR-064/066/067). Both methods run
 * side by side on the selected preset: the chronic score (where risk lives) and early
 * warning (when it bites). Results sit under the method-demo banner and the synthetic-data
 * line; definitions sit with the metrics. One map with a method switch shows hits, misses
 * and false alarms. The user's own DPD history can replace the demo one (4.5.5b). Runs happen
 * in a short-lived worker; nothing leaves the browser.
 */
import { loadBacktestFilesInWorker } from "@/workers/engine-client";
import Link from "next/link";
import type { CreateUploadWorker } from "@/components/data/upload-wizard";
import { useEffect, useId, useMemo, useState } from "react";
import {
  BACKTEST_FLAG_METHODS,
  BACKTEST_OUTCOME_DARK,
  BACKTEST_METHOD_LABELS,
  BACKTEST_OUTCOME_STYLE,
  BACKTEST_TEXT,
  SEGMENTS,
} from "@/config";
import type { BacktestFlagMethod } from "@/config";
import type { BacktestResult } from "@/engine/backtest";
import {
  confusionCells,
  cutoffText,
  metricRows,
  outcomeFill,
  outcomeTiles,
  presetById,
  ruleText,
  segmentRows,
  type MethodResults,
} from "@/lib/backtest-lab";
import { selectBacktestDataMode, selectDataMode } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { useBacktest, type CreateBacktestEngine } from "@/store/use-backtest";
import { BacktestSettingsForm } from "./backtest-settings";
import { DpdUpload } from "./dpd-upload";
import { formatPercent } from "@/lib/format";
import { OUTCOME_MAP_HEIGHT, OutcomeMap, OutcomeRegister } from "./outcome-map";

/** Method-demo banner and the synthetic-data line (RULES, PRD M12, §12.6). */
export function MethodDemoNotice() {
  return (
    <div
      role="note"
      aria-label="Method demo"
      className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 print:border-amber-700"
    >
      <p className="font-semibold">{BACKTEST_TEXT.methodDemoBanner}</p>
      <p>{BACKTEST_TEXT.syntheticNote}</p>
    </div>
  );
}

/**
 * The Lab's own data label (4.5.5b, PO): the method-demo banner on the demo DPD history, the
 * YOUR DATA notice on the user's own (plus a note when the portfolio label still says DEMO).
 */
export function BacktestDataNotice() {
  const mode = useAppStore(selectBacktestDataMode);
  const portfolioMode = useAppStore(selectDataMode);
  if (mode === "demo") return <MethodDemoNotice />;
  return (
    <div
      role="note"
      aria-label="Your data"
      className="rounded-md border border-border bg-muted p-3 text-sm"
    >
      <p className="font-semibold">{BACKTEST_TEXT.yourDataBanner}</p>
      {portfolioMode === "demo" && <p>{BACKTEST_TEXT.portfolioNote}</p>}
    </div>
  );
}

export function useDistrictNames(): Map<string, string> {
  const hazard = useAppStore((s) => s.hazard);
  return useMemo(
    () =>
      new Map(
        (hazard ?? []).map((d) => [
          d.district_code,
          `${d.district_name}, ${d.state_name}`,
        ]),
      ),
    [hazard],
  );
}

function ConfusionTable({
  result,
  method,
}: {
  result: BacktestResult;
  method: BacktestFlagMethod;
}) {
  const [tp, fp, fn, tn] = confusionCells(result.metrics);
  const cell = (c: typeof tp) => (
    <td className="border border-border p-2 text-right tabular-nums">
      <span className="font-semibold">{c!.count}</span>
      <span className="block text-[11px] text-muted-foreground">
        {c!.label.split(" (")[0]}
      </span>
    </td>
  );
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="mb-1 text-left text-xs text-muted-foreground">
        {BACKTEST_METHOD_LABELS[method]}: districts by flag and later stress
      </caption>
      <thead>
        <tr>
          <td />
          <th scope="col" className="p-1 text-right text-xs font-medium">
            Stressed
          </th>
          <th scope="col" className="p-1 text-right text-xs font-medium">
            Not stressed
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" className="p-1 text-left text-xs font-medium">
            Flagged
          </th>
          {cell(tp)}
          {cell(fp)}
        </tr>
        <tr>
          <th scope="row" className="p-1 text-left text-xs font-medium">
            Not flagged
          </th>
          {cell(fn)}
          {cell(tn)}
        </tr>
      </tbody>
    </table>
  );
}

function MethodCard({
  method,
  result,
  peril,
}: {
  method: BacktestFlagMethod;
  result: BacktestResult;
  peril: "heat" | "rain";
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-md border border-border p-4"
    >
      <header className="flex flex-col gap-1">
        <h3 id={id} className="text-lg font-semibold">
          {BACKTEST_METHOD_LABELS[method]}
        </h3>
        <p className="text-sm text-muted-foreground">
          {BACKTEST_TEXT.methodRoles[method]}
        </p>
      </header>
      <p className="text-base font-medium">{result.headline}</p>
      <dl className="flex flex-col gap-1 text-xs">
        <div>
          <dt className="inline font-medium">Flagging rule: </dt>
          <dd className="inline">{ruleText(method, peril)}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Cut-off: </dt>
          <dd className="inline">{cutoffText(result.cutoff)}</dd>
        </div>
      </dl>
      <ConfusionTable result={result} method={method} />
    </section>
  );
}

function MetricsTable({ results }: { results: MethodResults }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">
        Backtest metrics for both methods, with definitions
      </caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className="py-1 pr-3 text-left font-medium">
            Metric
          </th>
          {BACKTEST_FLAG_METHODS.map((m) => (
            <th
              key={m}
              scope="col"
              className="py-1 pr-3 text-right font-medium"
            >
              {BACKTEST_METHOD_LABELS[m]}
            </th>
          ))}
          <th scope="col" className="py-1 text-left font-medium">
            What it means
          </th>
        </tr>
      </thead>
      <tbody>
        {metricRows(results).map((r) => (
          <tr key={r.label} className="border-b border-border/50 align-top">
            <th scope="row" className="py-1 pr-3 text-left font-medium">
              {r.label}
            </th>
            <td className="py-1 pr-3 text-right tabular-nums">{r.chronic}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{r.acute}</td>
            <td className="py-1 text-xs text-muted-foreground">
              {r.definition}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SegmentTable({ results }: { results: MethodResults }) {
  return (
    <table className="w-full text-sm">
      <caption className="mb-1 text-left text-xs text-muted-foreground">
        {
          "Each segment's DPD rows backtested alone. For the chronic method, only that segment's score decides the flag."
        }
      </caption>
      <thead>
        <tr className="border-b border-border">
          <th
            scope="col"
            rowSpan={2}
            className="py-1 pr-3 text-left font-medium"
          >
            Segment
          </th>
          {BACKTEST_FLAG_METHODS.map((m) => (
            <th
              key={m}
              scope="colgroup"
              colSpan={3}
              className="py-1 pr-3 text-center font-medium"
            >
              {BACKTEST_METHOD_LABELS[m]}
            </th>
          ))}
        </tr>
        <tr className="border-b border-border text-xs">
          {BACKTEST_FLAG_METHODS.flatMap((m) =>
            ["Hit rate", "Precision", "Lift"].map((h) => (
              <th
                key={`${m}-${h}`}
                scope="col"
                className="py-1 pr-3 text-right font-medium"
              >
                {h}
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {segmentRows(results).map((r) => (
          <tr key={r.segment} className="border-b border-border/50">
            <th scope="row" className="py-1 pr-3 text-left font-medium">
              {SEGMENTS[r.segment].label}
            </th>
            {BACKTEST_FLAG_METHODS.flatMap((m) =>
              (["recall", "precision", "lift"] as const).map((k) => (
                <td
                  key={`${m}-${k}`}
                  className="py-1 pr-3 text-right tabular-nums"
                >
                  {r.values[m][k]}
                </td>
              )),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BacktestLab({
  createEngine,
  createUploadWorker,
}: {
  createEngine?: CreateBacktestEngine;
  createUploadWorker?: CreateUploadWorker;
}) {
  const load = useAppStore((s) => s.load);
  const backtestLoad = useAppStore((s) => s.backtestLoad);
  const loadBacktestData = useAppStore((s) => s.loadBacktestData);
  const presetId = useAppStore((s) => s.backtestSettings.presetId);
  const preset = presetById(presetId);
  const runs = useBacktest(createEngine);
  const names = useDistrictNames();
  const [mapMethod, setMapMethod] = useState<BacktestFlagMethod>("acute");
  const setLabRecall = useAppStore((s) => s.setLabRecall);
  const labMode = useAppStore(selectBacktestDataMode);
  const finished = runs.status === "ready" ? runs.value : null;

  // The Business Case reads the last run's early-warning hit rate (4.5.7, PO 2026-12-18).
  useEffect(() => {
    if (!finished) return;
    setLabRecall({
      recall: finished.acute.metrics.recall,
      method: "acute",
      dataMode: labMode,
      eventLabel: preset.label,
    });
  }, [finished, labMode, preset.label, setLabRecall]);

  useEffect(() => {
    void loadBacktestData(undefined, loadBacktestFilesInWorker);
  }, [loadBacktestData]);

  let status: string | null = null;
  if (load.status === "error")
    status = `The hazard data could not be loaded (${load.error.message}).`;
  else if (backtestLoad.status === "error")
    status = `The backtest data could not be loaded (${backtestLoad.error.message}).`;
  else if (runs.status === "error")
    status = `The backtest could not run (${runs.message}).`;
  else if (runs.status !== "ready") status = "Running the backtest…";

  const shown = runs.status === "ready" ? runs.value[mapMethod] : null;
  const methodLabel = BACKTEST_METHOD_LABELS[mapMethod];
  const methodSwitch = (
    <fieldset className="flex items-center gap-1 rounded-md border border-border bg-card p-1 text-sm">
      <legend className="sr-only">
        Method shown on the tiles, map and register
      </legend>
      {BACKTEST_FLAG_METHODS.map((m) => (
        <label
          key={m}
          className={`cursor-pointer rounded px-3 py-1.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
            mapMethod === m
              ? "bg-brand font-medium text-brand-foreground"
              : "hover:bg-muted"
          }`}
        >
          <input
            type="radio"
            name="bt-map-method"
            value={m}
            checked={mapMethod === m}
            onChange={() => setMapMethod(m)}
            className="sr-only"
          />
          {BACKTEST_METHOD_LABELS[m]}
        </label>
      ))}
    </fieldset>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Backtest Lab</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Would Sanket have flagged the districts that later saw borrower
          stress, and how far ahead? Each flag uses only data available on its
          date. Both methods run on the same event and the same DPD history.
        </p>
      </header>

      <BacktestDataNotice />

      <p
        role="status"
        className={status ? "text-sm text-muted-foreground" : "sr-only"}
      >
        {status ?? `Backtest ready: ${preset.label}.`}
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[21rem_minmax(0,1fr)_19rem]">
        <div className="flex flex-col gap-4">
          <BacktestSettingsForm />
          {shown && (
            <>
              <section
                aria-labelledby="bt-tiles-title"
                className="flex flex-col gap-2"
              >
                <h2 id="bt-tiles-title" className="text-sm font-semibold">
                  Outcomes: {methodLabel.toLowerCase()}
                </h2>
                <OutcomeTiles result={shown} />
                <p className="text-sm">{shown.headline}</p>
              </section>
              <KeyMetrics
                results={runs.status === "ready" ? runs.value : null}
                method={mapMethod}
              />
            </>
          )}
        </div>

        <section aria-labelledby="bt-map" className="flex flex-col gap-2">
          <h2 id="bt-map" className="sr-only">
            Hits, misses and false alarms
          </h2>
          {shown ? (
            <OutcomeMap
              result={shown}
              methodLabel={methodLabel}
              names={names}
              controls={methodSwitch}
            />
          ) : (
            <div
              className={`flex ${OUTCOME_MAP_HEIGHT} w-full items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground`}
            >
              The map draws when the backtest has run.
            </div>
          )}
        </section>

        <section aria-labelledby="bt-register" className="flex flex-col gap-2">
          <h2 id="bt-register" className="text-sm font-semibold">
            Districts flagged or stressed
            {shown && (
              <span className="font-normal text-muted-foreground">
                {" "}
                ({shown.outcomes.filter((o) => o.outcome !== "TN").length})
              </span>
            )}
          </h2>
          {shown ? (
            <OutcomeRegister
              result={shown}
              methodLabel={methodLabel}
              names={names}
            />
          ) : (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              The register fills when the backtest has run.
            </p>
          )}
        </section>
      </div>

      {runs.status === "ready" && (
        <>
          <section aria-labelledby="bt-methods" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="bt-methods" className="text-lg font-semibold">
                {preset.label}: two methods side by side
              </h2>
              <Link
                href="/backtest/slide"
                className="text-sm font-medium underline underline-offset-2"
              >
                Export slide
              </Link>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {BACKTEST_FLAG_METHODS.map((m) => (
                <MethodCard
                  key={m}
                  method={m}
                  result={runs.value[m]}
                  peril={preset.peril}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="bt-metrics" className="flex flex-col gap-2">
            <h2 id="bt-metrics" className="text-lg font-semibold">
              Metrics and what they mean
            </h2>
            <div className="overflow-x-auto">
              <MetricsTable results={runs.value} />
            </div>
          </section>

          <section
            aria-labelledby="bt-segments"
            className="flex flex-col gap-2"
          >
            <h2 id="bt-segments" className="text-lg font-semibold">
              By segment
            </h2>
            <div className="overflow-x-auto">
              <SegmentTable results={runs.value} />
            </div>
          </section>

          <p className="text-xs text-muted-foreground">
            {BACKTEST_OUTCOME_STYLE.none.label}: districts without a lending
            book in the DPD history are left out of every count (METHODOLOGY
            §12.4).
          </p>
        </>
      )}

      <DpdUpload createWorker={createUploadWorker} />
    </div>
  );
}

/** Hits, misses, false alarms and all clear as the four command-view tiles (ADR-089). */
function OutcomeTiles({ result }: { result: BacktestResult }) {
  return (
    <dl className="grid grid-cols-2 gap-2" data-testid="outcome-tiles">
      {outcomeTiles(result.metrics).map((t) => (
        <div
          key={t.key}
          className="flex flex-col rounded-md px-3 py-2.5"
          style={{
            background: outcomeFill(t.key, true),
            color: BACKTEST_OUTCOME_DARK.tileText[t.key],
          }}
        >
          <dt className="text-xs font-semibold">{t.label}</dt>
          <dd className="text-[22px] leading-7 font-bold tabular-nums">
            {t.count}
          </dd>
          <dd className="text-xs font-semibold tabular-nums">
            {formatPercent(t.share)} of districts
          </dd>
        </div>
      ))}
    </dl>
  );
}

const KEY_METRICS = [
  "Hit rate (recall)",
  "Precision",
  "Lift",
  "Median lead time",
] as const;

/** The chosen method's four headline metrics; the full table with definitions is below. */
function KeyMetrics({
  results,
  method,
}: {
  results: MethodResults | null;
  method: BacktestFlagMethod;
}) {
  if (!results) return null;
  const rows = metricRows(results).filter((r) =>
    (KEY_METRICS as readonly string[]).includes(r.label),
  );
  return (
    <dl
      aria-label="Key metrics"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border"
    >
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col bg-card px-3 py-2">
          <dt className="text-xs text-muted-foreground">{r.label}</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {method === "acute" ? r.acute : r.chronic}
          </dd>
        </div>
      ))}
    </dl>
  );
}
