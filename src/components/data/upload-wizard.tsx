"use client";
/**
 * Bring-your-own-data upload (PRD M2, ROADMAP 3.6, ADR-054): choose a file → (map columns)
 * → validation report → confirm districts → add to my data; repeat for another file; then
 * "Use my data" switches the app to YOUR DATA. Files are read and checked in a Web Worker
 * that lives only while the upload is open; nothing is sent over the network or stored.
 */
import { useEffect, useRef, useState } from "react";
import { MappingStep } from "@/components/data/mapping-step";
import { ReportStep } from "@/components/data/report-step";
import {
  checkColumns,
  isUploadKind,
  type ColumnCheck,
  type ColumnMapping,
  type UploadKind,
} from "@/data/upload/columns";
import type { Loan, Policy } from "@/data/schemas";
import type { UploadReport } from "@/data/upload/validate";
import { useAppStore } from "@/store/provider";
import { createUploadWorker, type UploadRunner } from "@/workers/upload-client";

export type CreateUploadWorker = () => {
  upload: UploadRunner;
  terminate: () => void;
};

type Staged = {
  fileName: string;
  kind: UploadKind;
  loans: Loan[];
  policies: Policy[];
  declinedRows: number;
};

type Step =
  | { step: "choose"; error?: string }
  | { step: "reading"; fileName: string }
  | {
      step: "mapping";
      fileName: string;
      headers: string[];
      rowCount: number;
      kind: UploadKind;
      mapping: ColumnMapping;
      check: ColumnCheck;
      busy: boolean;
    }
  | {
      step: "report";
      fileName: string;
      kind: UploadKind;
      report: UploadReport;
      confirmations: Record<string, string | null>;
      busy: boolean;
    };

const n = (x: number) => x.toLocaleString("en-IN");

export function UploadWizard({
  createWorker = createUploadWorker,
}: {
  createWorker?: CreateUploadWorker;
}) {
  const hazard = useAppStore((s) => s.hazard);
  const setUpload = useAppStore((s) => s.setUpload);
  const [state, setState] = useState<Step>({ step: "choose" });
  const [staged, setStaged] = useState<Staged[]>([]);
  const [done, setDone] = useState<string | null>(null);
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

  const fail = (e: unknown) => {
    stopWorker();
    setState({
      step: "choose",
      error: `The file could not be processed: ${e instanceof Error ? e.message : String(e)}`,
    });
  };

  const validate = async (
    fileName: string,
    kind: UploadKind,
    mapping: ColumnMapping,
  ) => {
    const result = await (await runner()).validate(kind, mapping);
    if (!result.ok) return result.check;
    setState({
      step: "report",
      fileName,
      kind,
      report: result.report,
      confirmations: Object.fromEntries(
        result.report.nameMatches.map((m) => [
          m.key,
          m.suggestion?.district_code ?? null,
        ]),
      ),
      busy: false,
    });
    return null;
  };

  const onFile = async (file: File) => {
    setDone(null);
    setState({ step: "reading", fileName: file.name });
    try {
      const upload = await runner();
      const loaded = await upload.load(file.name, await file.arrayBuffer());
      if (!loaded.ok) {
        setState({ step: "choose", error: loaded.message });
        return;
      }
      const kind = isUploadKind(loaded.kind) ? loaded.kind : null;
      if (!kind || !loaded.mapping || !loaded.check) {
        const fallback = await upload.remap("loans");
        setState({
          step: "mapping",
          fileName: file.name,
          headers: loaded.headers,
          rowCount: loaded.rowCount,
          kind: "loans",
          ...fallback,
          busy: false,
        });
        return;
      }
      if (loaded.direct) {
        await validate(file.name, kind, loaded.mapping);
        return;
      }
      setState({
        step: "mapping",
        fileName: file.name,
        headers: loaded.headers,
        rowCount: loaded.rowCount,
        kind,
        mapping: loaded.mapping,
        check: loaded.check,
        busy: false,
      });
    } catch (e) {
      fail(e);
    }
  };

  const reset = () => {
    void worker.current?.upload.clear();
    setState({ step: "choose" });
    if (input.current) input.current.value = "";
  };

  const add = async () => {
    if (state.step !== "report") return;
    setState({ ...state, busy: true });
    try {
      const result = await (await runner()).finish(state.confirmations);
      setStaged((s) => [
        ...s,
        { fileName: state.fileName, kind: state.kind, ...result },
      ]);
      reset();
    } catch (e) {
      fail(e);
    }
  };

  const useMyData = () => {
    stopWorker();
    const loans = staged.flatMap((s) => s.loans);
    const policies = staged.flatMap((s) => s.policies);
    setUpload({
      loans,
      policies,
      fileName: staged.map((s) => s.fileName).join(", "),
    });
    setDone(
      `Using your data: ${n(loans.length)} loans and ${n(policies.length)} policies. Every page now shows results for your data.`,
    );
    setStaged([]);
    setState({ step: "choose" });
  };

  const discard = () => {
    stopWorker();
    setStaged([]);
    setState({ step: "choose" });
  };

  const stagedRows = staged.reduce(
    (s, f) => s + f.loans.length + f.policies.length,
    0,
  );

  return (
    <div className="flex flex-col gap-5">
      {done && (
        <p
          role="status"
          className="rounded-md border border-border bg-muted p-3 text-sm"
        >
          {done}
        </p>
      )}

      {(state.step === "choose" || state.step === "reading") && (
        <div className="flex flex-col gap-2">
          <label className="flex max-w-md flex-col gap-1 text-sm font-medium">
            {staged.length ? "Add another file" : "Choose a file"} (.csv or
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
          {!hazard && (
            <p className="text-sm text-muted-foreground">
              Waiting for the hazard data to load…
            </p>
          )}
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
        <section
          aria-labelledby="mapping-title"
          className="flex flex-col gap-3"
        >
          <h3 id="mapping-title" className="text-base font-semibold">
            Match the columns of {state.fileName} ({n(state.rowCount)} rows)
          </h3>
          <MappingStep
            headers={state.headers}
            kind={state.kind}
            mapping={state.mapping}
            check={state.check}
            busy={state.busy}
            onKind={async (kind) => {
              const next = await (await runner()).remap(kind);
              setState({ ...state, kind, ...next });
            }}
            onMap={(column, header) => {
              const mapping = { ...state.mapping, [column]: header };
              setState({
                ...state,
                mapping,
                check: checkColumns(state.headers, mapping, state.kind),
              });
            }}
            onContinue={async () => {
              setState({ ...state, busy: true });
              try {
                const check = await validate(
                  state.fileName,
                  state.kind,
                  state.mapping,
                );
                if (check) setState({ ...state, check, busy: false });
              } catch (e) {
                fail(e);
              }
            }}
          />
          <div>
            <button type="button" onClick={reset} className="text-sm underline">
              Cancel this file
            </button>
          </div>
        </section>
      )}

      {state.step === "report" && (
        <section aria-labelledby="report-title" className="flex flex-col gap-3">
          <h3 id="report-title" className="text-base font-semibold">
            Validation report: {state.fileName}
          </h3>
          <ReportStep
            report={state.report}
            confirmations={state.confirmations}
            busy={state.busy}
            onConfirm={(key, code) =>
              setState({
                ...state,
                confirmations: { ...state.confirmations, [key]: code },
              })
            }
            onAdd={() => void add()}
          />
          <div>
            <button type="button" onClick={reset} className="text-sm underline">
              Cancel this file
            </button>
          </div>
        </section>
      )}

      {staged.length > 0 && (
        <section aria-labelledby="staged-title" className="flex flex-col gap-3">
          <h3 id="staged-title" className="text-base font-semibold">
            Ready to use
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {staged.map((s, i) => (
              <li key={`${s.fileName}-${i}`}>
                {s.fileName}: {n(s.loans.length)} loans, {n(s.policies.length)}{" "}
                policies
                {s.declinedRows > 0 &&
                  ` (${n(s.declinedRows)} rows dropped at the district check)`}
              </li>
            ))}
          </ul>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={useMyData}
              disabled={stagedRows === 0 || state.step !== "choose"}
              className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              Use my data ({n(stagedRows)} rows)
            </button>
            <button
              type="button"
              onClick={discard}
              className="h-9 rounded-md border border-border bg-card hover:bg-muted px-3 text-sm"
            >
              Discard
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
