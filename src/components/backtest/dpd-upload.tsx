"use client";
/**
 * Your DPD history for the Backtest Lab (PRD M12, ROADMAP 4.5.5b, DATA.md §3.5; ADR-067).
 * Choose a file → (map columns) → report → "Use this DPD history". The file is read and
 * checked in the upload worker, which lives only while this panel is busy; the accepted rows
 * are held in the store in memory only. Nothing is sent over the network or stored.
 */
import { useEffect, useRef, useState } from "react";
import { MappingStep } from "@/components/data/mapping-step";
import { RejectedRows } from "@/components/data/report-step";
import type { CreateUploadWorker } from "@/components/data/upload-wizard";
import { DATA_FILES } from "@/config";
import { TEMPLATES } from "@/data/templates";
import {
  checkColumns,
  type ColumnCheck,
  type ColumnMapping,
} from "@/data/upload/columns";
import type { DpdReport } from "@/data/upload/validate-dpd";
import { useAppStore } from "@/store/provider";
import { createUploadWorker, type UploadRunner } from "@/workers/upload-client";

type Step =
  | { step: "choose"; error?: string }
  | { step: "reading"; fileName: string }
  | {
      step: "mapping";
      fileName: string;
      headers: string[];
      rowCount: number;
      mapping: ColumnMapping;
      check: ColumnCheck;
      busy: boolean;
    }
  | { step: "report"; fileName: string; report: DpdReport; busy: boolean };

const n = (x: number) => x.toLocaleString("en-IN");
const TEMPLATE = TEMPLATES.dpd_history;

export function DpdUpload({
  createWorker = createUploadWorker,
}: {
  createWorker?: CreateUploadWorker;
}) {
  const hazard = useAppStore((s) => s.hazard);
  const held = useAppStore((s) => s.backtestUpload);
  const setBacktestUpload = useAppStore((s) => s.setBacktestUpload);
  const clearBacktestUpload = useAppStore((s) => s.clearBacktestUpload);
  const [state, setState] = useState<Step>({ step: "choose" });
  const worker = useRef<ReturnType<CreateUploadWorker> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const stopWorker = () => {
    worker.current?.terminate();
    worker.current = null;
  };
  useEffect(() => stopWorker, []);

  const runner = async (): Promise<UploadRunner> => {
    if (!worker.current) {
      worker.current = createWorker();
      await worker.current.upload.start(
        (hazard ?? []).map(({ district_code, district_name, state_name }) => ({
          district_code,
          district_name,
          state_name,
        })),
      );
    }
    return worker.current.upload;
  };

  const reset = (error?: string) => {
    stopWorker();
    setState({ step: "choose", error });
    if (input.current) input.current.value = "";
  };

  const fail = (e: unknown) =>
    reset(
      `The file could not be processed: ${e instanceof Error ? e.message : String(e)}`,
    );

  /** Validates; returns the column check when the mapping still blocks the upload. */
  const validate = async (fileName: string, mapping: ColumnMapping) => {
    const result = await (await runner()).validateDpd(mapping);
    if (!result.ok) return result.check;
    setState({ step: "report", fileName, report: result.report, busy: false });
    return null;
  };

  const onFile = async (file: File) => {
    setState({ step: "reading", fileName: file.name });
    try {
      const upload = await runner();
      const loaded = await upload.load(
        file.name,
        await file.arrayBuffer(),
        "dpd_history",
      );
      if (!loaded.ok) return reset(loaded.message);
      if (loaded.direct && loaded.mapping) {
        await validate(file.name, loaded.mapping);
        return;
      }
      setState({
        step: "mapping",
        fileName: file.name,
        headers: loaded.headers,
        rowCount: loaded.rowCount,
        mapping: loaded.mapping!,
        check: loaded.check!,
        busy: false,
      });
    } catch (e) {
      fail(e);
    }
  };

  const use = async () => {
    if (state.step !== "report") return;
    setState({ ...state, busy: true });
    try {
      const rows = await (await runner()).finishDpd();
      setBacktestUpload({
        rows,
        fileName: state.fileName,
        months: state.report.coverage.months,
        evaluatedMonths: state.report.coverage.evaluatedMonths,
      });
      reset();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <section
      aria-labelledby="dpd-upload-title"
      className="flex flex-col gap-3 rounded-xl border border-border p-4 print:hidden bg-card"
    >
      <h2 id="dpd-upload-title" className="text-base font-semibold">
        Your DPD history
      </h2>

      {held ? (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            <span className="font-medium">YOUR DATA</span> from {held.fileName}:{" "}
            {n(held.rows.length)} rows, {held.months} months (
            {held.evaluatedMonths} with a same-month-last-year value). Held in
            memory in this tab only.
          </p>
          <div>
            <button
              type="button"
              onClick={clearBacktestUpload}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
            >
              Clear my DPD history
            </button>
            <span className="ml-3 text-xs text-muted-foreground">
              Goes back to the demo DPD history.
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Run the backtest on your own book: monthly DPD30+ by entity × lending
          segment × district, aggregated only. Read and checked in this browser;
          nothing is sent or saved.{" "}
          <a
            href={`${DATA_FILES.templates}/${TEMPLATE.file}`}
            download
            className="font-medium text-foreground underline underline-offset-2"
          >
            Download the template
          </a>{" "}
          ({TEMPLATE.file}). At least 13 months; 24 recommended.
        </p>
      )}

      {(state.step === "choose" || state.step === "reading") && (
        <div className="flex flex-col gap-2">
          <label className="flex max-w-md flex-col gap-1 text-sm font-medium">
            {held ? "Replace with another file" : "Choose a file"} (.csv or
            .xlsx)
            <input
              ref={input}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={!hazard || state.step === "reading"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onFile(file);
              }}
              className="text-sm font-normal file:mr-3 file:h-9 file:rounded-md file:border file:border-border file:bg-background file:px-3"
            />
          </label>
          {state.step === "reading" && (
            <p role="status" className="text-sm text-muted-foreground">
              Reading {state.fileName}…
            </p>
          )}
          {state.step === "choose" && state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </div>
      )}

      {state.step === "mapping" && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">
            Match the columns of {state.fileName} ({n(state.rowCount)} rows)
          </h3>
          <MappingStep
            headers={state.headers}
            kind="dpd_history"
            mapping={state.mapping}
            check={state.check}
            busy={state.busy}
            onMap={(column, header) => {
              const mapping = { ...state.mapping, [column]: header };
              setState({
                ...state,
                mapping,
                check: checkColumns(state.headers, mapping, "dpd_history"),
              });
            }}
            onContinue={async () => {
              setState({ ...state, busy: true });
              try {
                const check = await validate(state.fileName, state.mapping);
                if (check) setState({ ...state, check, busy: false });
              } catch (e) {
                fail(e);
              }
            }}
          />
          <div>
            <button
              type="button"
              onClick={() => reset()}
              className="text-sm underline"
            >
              Cancel this file
            </button>
          </div>
        </div>
      )}

      {state.step === "report" && (
        <DpdReportView
          fileName={state.fileName}
          report={state.report}
          busy={state.busy}
          onUse={() => void use()}
          onCancel={() => reset()}
        />
      )}
    </section>
  );
}

function DpdReportView({
  fileName,
  report,
  busy,
  onUse,
  onCancel,
}: {
  fileName: string;
  report: DpdReport;
  busy: boolean;
  onUse: () => void;
  onCancel: () => void;
}) {
  const rejectMessage =
    report.coverage.status === "reject"
      ? report.coverage.message
      : report.acceptedCount === 0
        ? "No usable rows. Fix the file and upload it again."
        : null;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Validation report: {fileName}</h3>
      <dl className="grid max-w-xl grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Rows in file</dt>
          <dd className="tabular-nums">{n(report.rowCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Accepted</dt>
          <dd className="tabular-nums">{n(report.acceptedCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rejected</dt>
          <dd className="tabular-nums">{n(report.rejectedCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Months (evaluated)</dt>
          <dd className="tabular-nums">
            {report.coverage.months} ({report.coverage.evaluatedMonths})
          </dd>
        </div>
      </dl>

      {report.warnings.length > 0 && (
        <section aria-labelledby="dpd-warnings">
          <h4 id="dpd-warnings" className="text-sm font-semibold">
            Warnings
          </h4>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {report.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <RejectedRows
        id="dpd-rejected"
        rejected={report.rejected}
        rejectedCount={report.rejectedCount}
      />

      {rejectMessage && (
        <p role="alert" className="text-sm text-destructive">
          {rejectMessage}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onUse}
          disabled={!report.usable || busy}
          className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Use this DPD history ({n(report.acceptedCount)} rows)
        </button>
        <button type="button" onClick={onCancel} className="text-sm underline">
          Cancel this file
        </button>
      </div>
    </div>
  );
}
