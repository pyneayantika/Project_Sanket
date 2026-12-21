"use client";
/**
 * M13 Business Case (PRD M13, METHODOLOGY §13, ROADMAP 4.5.7; ADR-069). B1 and B3 take the
 * engine's chronic annual ΔECL for the selected horizon and scenario: from the page's results
 * in chronic mode, else from a short side run. Every other input starts on the §13.4 worked
 * example (PO) and carries a source tag. The recall switch reads the Lab's last run.
 * Inputs stay in memory; nothing leaves the browser. "Export Excel" writes the inputs, live
 * formulas and a summary in the browser (ROADMAP 4.5.8, ADR-070).
 */
import { useMemo, useState } from "react";
import {
  BUSINESS_CASE_CASE_LABELS,
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_TEXT,
  EXPORTS,
  type BusinessCaseFieldGroup,
} from "@/config";
import { saveBlob } from "@/components/export/export-view";
import { KpiCard } from "@/components/kpi";
import { businessCase, type BusinessCaseCase } from "@/engine/business-case";
import {
  businessCaseInput,
  fieldsIn,
  kpis,
  leverRows,
  recallLinkView,
  type RecallLinkView,
} from "@/lib/business-case-view";
import { buildBusinessCaseWorkbook } from "@/lib/export/business-case-workbook";
import { contextLabel, exportFileName } from "@/lib/export/workbook";
import { workbookBlob } from "@/lib/export/xlsx";
import { formatCrore } from "@/lib/format";
import {
  selectDataMode,
  selectOutput,
  type AppState,
  type AppStore,
} from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";
import { useSideRuns, type CreateEngine } from "@/store/use-side-runs";
import { BenefitChart, CumulativeChart } from "./charts";
import { FieldInput, SourceTag } from "./field-input";

const depsOf = (s: AppState) => [
  s.hazard,
  s.demo,
  s.upload,
  s.horizon,
  s.scenario,
  s.assumptions,
  s.mode,
];

/** A side run only when the page's own results are an event run (§13.1: B1 is chronic). */
const build = (s: AppStore, at: string) => {
  if (s.mode === "chronic") return null;
  const input = s.chronicInput(at);
  return input ? [input] : null;
};

function Fields({ group }: { group: BusinessCaseFieldGroup }) {
  return (
    <div className="flex flex-wrap gap-4">
      {fieldsIn(group).map((f) => (
        <FieldInput key={f} field={f} />
      ))}
    </div>
  );
}

type ExportStatus = { kind: "idle" | "busy" | "done" | "error"; text?: string };

export function BusinessCaseView({
  createEngine,
  save = saveBlob,
}: {
  createEngine?: CreateEngine;
  /** Replaced in tests. */
  save?: (blob: Blob, fileName: string) => void;
}) {
  const api = useAppStoreApi();
  const [exportStatus, setExportStatus] = useState<ExportStatus>({
    kind: "idle",
  });
  const mode = useAppStore((s) => s.mode);
  const output = useAppStore(selectOutput);
  const settings = useAppStore((s) => s.businessCase);
  const setBusinessCase = useAppStore((s) => s.setBusinessCase);
  const resetBusinessCase = useAppStore((s) => s.resetBusinessCase);
  const labRecall = useAppStore((s) => s.labRecall);
  const side = useSideRuns(depsOf, build, (o) => o[0]!, createEngine);

  const chronic =
    mode === "chronic"
      ? output?.meta.mode === "chronic"
        ? output
        : null
      : side.status === "ready"
        ? side.value
        : null;

  const result = useMemo(
    () =>
      chronic
        ? businessCase(
            businessCaseInput(settings, chronic.group.deltaEcl, labRecall),
          )
        : null,
    [chronic, settings, labRecall],
  );

  const downloadExcel = async () => {
    if (!chronic) return;
    const s = api.getState();
    const exportedAt = new Date().toISOString();
    setExportStatus({ kind: "busy" });
    try {
      const sheets = buildBusinessCaseWorkbook({
        settings,
        deltaEclInr: chronic.group.deltaEcl,
        scenarioLabel: contextLabel(chronic.meta),
        labRecall,
        dataMode: selectDataMode(s),
        assumptions: s.assumptions,
        exportedAt,
      });
      const name = exportFileName(
        EXPORTS.businessCaseFileStem,
        exportedAt,
        "xlsx",
      );
      save(await workbookBlob(sheets), name);
      setExportStatus({ kind: "done", text: `Saved ${name}.` });
    } catch (e) {
      setExportStatus({
        kind: "error",
        text: `The workbook could not be written: ${e instanceof Error ? e.message : String(e)}`,
      });
    }
  };

  const setCase = (c: BusinessCaseCase) =>
    setBusinessCase({ ...settings, case: c });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Business Case</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The annual value and payback of acting on Sanket&apos;s signals. ₹
          crore per year unless stated (METHODOLOGY 13).
        </p>
      </header>

      <div
        role="note"
        aria-label="Illustrative inputs"
        className="rounded-md border border-border bg-muted p-3 text-sm"
      >
        {BUSINESS_CASE_TEXT.illustrative}
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <fieldset className="flex flex-col gap-1">
          <legend className="text-xs text-muted-foreground">Case</legend>
          <div className="flex gap-1" role="radiogroup" aria-label="Case">
            {(Object.keys(BUSINESS_CASE_CASE_LABELS) as BusinessCaseCase[]).map(
              (c) => (
                <label
                  key={c}
                  className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                    settings.case === c
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="bc-case"
                    value={c}
                    checked={settings.case === c}
                    onChange={() => setCase(c)}
                    className="sr-only"
                  />
                  {BUSINESS_CASE_CASE_LABELS[c]} (
                  {BUSINESS_CASE_DEFAULTS.caseMultipliers[c]}×)
                </label>
              ),
            )}
          </div>
        </fieldset>
        <button
          type="button"
          onClick={resetBusinessCase}
          className="h-9 rounded-md border border-border bg-card hover:bg-muted px-3 text-sm"
        >
          Reset all inputs
        </button>
        <button
          type="button"
          onClick={() => void downloadExcel()}
          disabled={!result || exportStatus.kind === "busy"}
          aria-describedby="bc-export-note"
          className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {exportStatus.kind === "busy" ? "Writing…" : "Export Excel"}
        </button>
      </div>
      <p id="bc-export-note" className="-mt-4 text-xs text-muted-foreground">
        Sheets: Summary, Inputs and Calculations, with live formulas: change an
        input in Excel and the results follow. Made in your browser; nothing is
        uploaded.
      </p>
      {exportStatus.text && (
        <p
          role={exportStatus.kind === "error" ? "alert" : "status"}
          className="text-sm"
        >
          {exportStatus.text}
        </p>
      )}

      <p
        role="status"
        className={result ? "sr-only" : "text-sm text-muted-foreground"}
      >
        {result
          ? "Business case ready."
          : side.status === "error"
            ? `The engine could not run (${side.message}).`
            : "Waiting for the engine results…"}
      </p>

      {result && chronic && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpis(result).map((k) => (
              <KpiCard
                key={k.label}
                label={k.label}
                value={k.value}
                note={k.note}
              />
            ))}
          </dl>

          <section aria-labelledby="bc-levers" className="flex flex-col gap-3">
            <h2 id="bc-levers" className="text-lg font-semibold">
              Benefit levers
            </h2>
            <div className="flex flex-col gap-3">
              {leverRows(result).map((row) => (
                <section
                  key={row.lever}
                  aria-labelledby={`bc-${row.lever}`}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 bg-card"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) =>
                          setBusinessCase({
                            ...settings,
                            levers: {
                              ...settings.levers,
                              [row.lever]: e.target.checked,
                            },
                          })
                        }
                      />
                      <h3
                        id={`bc-${row.lever}`}
                        className="text-base font-semibold"
                      >
                        {row.code} {row.label}
                      </h3>
                    </label>
                    <span className="text-sm tabular-nums">
                      {row.enabled ? `${formatCrore(row.inr)} a year` : "Off"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{row.formula}</p>
                  {(row.lever === "creditLossAvoided" ||
                    row.lever === "provisioningPrecision") && (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">
                        Climate credit cost: chronic annual ΔECL,{" "}
                        {contextLabel(chronic.meta)}
                      </span>
                      <span className="flex items-center gap-2 text-sm tabular-nums">
                        {formatCrore(chronic.group.deltaEcl)}
                        <SourceTag source="engine" />
                      </span>
                    </div>
                  )}
                  <Fields group={row.lever} />
                  {row.lever === "provisioningPrecision" && (
                    <p className="text-xs text-muted-foreground">
                      Capital freed: {formatCrore(result.capitalFreedInr)}
                    </p>
                  )}
                  {row.lever === "creditLossAvoided" && (
                    <RecallSwitch
                      view={recallLinkView(settings, labRecall, result)}
                      onChange={(on) =>
                        setBusinessCase({ ...settings, useBacktestRecall: on })
                      }
                    />
                  )}
                </section>
              ))}
            </div>
          </section>

          <section aria-labelledby="bc-costs" className="flex flex-col gap-3">
            <h2 id="bc-costs" className="text-lg font-semibold">
              Costs
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-3 rounded-xl border border-border p-4 bg-card">
                <h3 className="text-base font-semibold">
                  One-time: {formatCrore(result.oneTimeCostInr)}
                </h3>
                <Fields group="oneTime" />
              </div>
              <div className="flex flex-col gap-3 rounded-xl border border-border p-4 bg-card">
                <h3 className="text-base font-semibold">
                  Run, per year: {formatCrore(result.annualRunCostInr)}
                </h3>
                <Fields group="annualRun" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Team time is priced at the loaded cost per team-month. Costs are
              not scaled by the case.
            </p>
          </section>

          <section
            aria-labelledby="bc-chart-levers"
            className="flex flex-col gap-2"
          >
            <h2 id="bc-chart-levers" className="text-lg font-semibold">
              Annual benefit by lever
            </h2>
            <BenefitChart rows={leverRows(result)} />
          </section>

          <section
            aria-labelledby="bc-chart-cumulative"
            className="flex flex-col gap-2"
          >
            <h2 id="bc-chart-cumulative" className="text-lg font-semibold">
              3-year cumulative net position
            </h2>
            <CumulativeChart result={result} />
          </section>
        </>
      )}
    </div>
  );
}

function RecallSwitch({
  view,
  onChange,
}: {
  view: RecallLinkView;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-muted p-3 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          role="switch"
          checked={view.applied}
          disabled={!view.available}
          aria-describedby="bc-recall-note"
          onChange={(e) => onChange(e.target.checked)}
        />
        {BUSINESS_CASE_TEXT.recallSwitch}
      </label>
      <p id="bc-recall-note" className="text-xs">
        {view.text}
      </p>
    </div>
  );
}
