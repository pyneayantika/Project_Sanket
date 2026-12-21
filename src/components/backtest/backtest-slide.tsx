"use client";
/**
 * One-slide export of the Backtest Lab (PRD M12, ROADMAP 4.5.5, ADR-066): headline, metrics
 * and method notes for both methods on one A4 landscape page. "Download PDF" opens the print
 * dialog ("Save as PDF"), as the board summary does (ADR-060). Reruns the backtest for the
 * Lab's current settings and DPD history. Carries the Lab's data notice, the disclaimer, the methodology
 * version, data mode, assumptions state and date (RULES §6–7).
 */
import { loadBacktestFilesInWorker } from "@/workers/engine-client";
import Link from "next/link";
import { useEffect } from "react";
import {
  BACKTEST_FLAG_METHODS,
  BACKTEST_METHOD_LABELS,
  BACKTEST_TEXT,
  DISCLAIMER,
} from "@/config";
import {
  confusionCells,
  cutoffText,
  formatIsoDate,
  metricRows,
  presetById,
  ruleText,
} from "@/lib/backtest-lab";
import { exportStamp } from "@/lib/export/workbook";
import { selectBacktestDataMode } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { useBacktest, type CreateBacktestEngine } from "@/store/use-backtest";
import { BacktestDataNotice } from "./backtest-lab";

/** Rows the slide keeps (the full table is in the Lab). */
const SLIDE_METRICS = [
  "Hit rate (recall)",
  "Precision",
  "Lift",
  "Median lead time",
];

export function BacktestSlide({
  createEngine,
}: {
  createEngine?: CreateBacktestEngine;
}) {
  const settings = useAppStore((s) => s.backtestSettings);
  const assumptions = useAppStore((s) => s.assumptions);
  const dataMode = useAppStore(selectBacktestDataMode);
  const loadBacktestData = useAppStore((s) => s.loadBacktestData);
  const backtestLoad = useAppStore((s) => s.backtestLoad);
  const runs = useBacktest(createEngine);
  const preset = presetById(settings.presetId);

  useEffect(() => {
    void loadBacktestData(undefined, loadBacktestFilesInWorker);
  }, [loadBacktestData]);

  // The date comes from the run (client only), so the server render has none (prerender).
  const exportedAt = runs.status === "ready" ? runs.value.ranAt : null;
  const stamp = exportedAt
    ? exportStamp({
        // The Lab's own label: the DPD history it ran on, not the portfolio (4.5.5b, PO).
        dataMode,
        assumptions,
        exportedAt,
      } as Parameters<typeof exportStamp>[0])
    : null;
  const { stress } = settings;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/backtest" className="text-sm underline underline-offset-2">
          Back to the Backtest Lab
        </Link>
        <button
          type="button"
          className="rounded-md border border-border bg-card hover:bg-muted px-3 py-1 text-sm font-medium disabled:opacity-50"
          disabled={runs.status !== "ready" || !stamp}
          onClick={() => window.print()}
        >
          Download PDF
        </button>
        <span role="status" className="text-sm text-muted-foreground">
          {backtestLoad.status === "error"
            ? `The backtest data could not be loaded (${backtestLoad.error.message}).`
            : runs.status === "error"
              ? `The backtest could not run (${runs.message}).`
              : runs.status === "ready"
                ? "Ready to print: one landscape page."
                : "Running the backtest…"}
        </span>
      </div>

      {runs.status === "ready" && stamp && (
        <section
          aria-labelledby="slide-title"
          className="print-slide flex flex-col gap-3 rounded-xl border border-border p-6 print:h-[188mm] print:rounded-none print:border-0 print:p-0 bg-card"
        >
          <header className="flex flex-col gap-0.5 border-b border-border pb-2">
            <p className="text-xs text-muted-foreground">
              Sanket · Backtest Lab
            </p>
            <h1 id="slide-title" className="text-xl font-semibold">
              {preset.label}: would Sanket have flagged the stress in advance?
            </h1>
          </header>

          <BacktestDataNotice />

          <div className="grid flex-1 grid-cols-2 gap-4">
            {BACKTEST_FLAG_METHODS.map((m) => {
              const r = runs.value[m];
              const [tp, fp, fn, tn] = confusionCells(r.metrics);
              const rows = metricRows(runs.value).filter((x) =>
                SLIDE_METRICS.includes(x.label),
              );
              return (
                <section
                  key={m}
                  aria-label={BACKTEST_METHOD_LABELS[m]}
                  className="flex flex-col gap-2 rounded-xl border border-border p-3 bg-card"
                >
                  <h2 className="text-base font-semibold">
                    {BACKTEST_METHOD_LABELS[m]}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {BACKTEST_TEXT.methodRoles[m]}
                  </p>
                  <p className="text-sm font-medium">{r.headline}</p>
                  <dl className="grid grid-cols-4 gap-2">
                    {rows.map((x) => (
                      <div
                        key={x.label}
                        className="rounded border border-border p-1.5"
                      >
                        <dt className="text-[10px] text-muted-foreground">
                          {x.label}
                        </dt>
                        <dd className="text-base font-semibold tabular-nums">
                          {x[m]}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs tabular-nums">
                    {tp!.count} hits · {fn!.count} misses · {fp!.count} false
                    alarms · {tn!.count} all clear
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">Rule: </span>
                    {ruleText(m, preset.peril)}{" "}
                    <span className="font-medium text-foreground">
                      Cut-off:{" "}
                    </span>
                    {cutoffText(r.cutoff)}
                  </p>
                </section>
              );
            })}
          </div>

          <section
            aria-label="Method notes"
            className="text-[11px] text-muted-foreground"
          >
            <p>
              <span className="font-medium text-foreground">Stress: </span>
              DPD30+ up by at least {stress.thresholdPp} pp on the same month a
              year earlier, in months {stress.windowStartMonth}–
              {stress.windowEndMonth} after the flag month (unflagged districts:
              after {formatIsoDate(preset.seasonStart)}).{" "}
              {BACKTEST_TEXT.definitions.lift}{" "}
              {BACKTEST_TEXT.definitions.universe} Method: METHODOLOGY §12.
            </p>
          </section>

          <footer className="border-t border-border pt-1 text-[11px] text-muted-foreground">
            <p className="font-medium text-foreground">{DISCLAIMER}</p>
            <p>{stamp}</p>
          </footer>
        </section>
      )}
    </div>
  );
}
