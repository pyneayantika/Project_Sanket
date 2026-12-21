"use client";
/**
 * Exports (PRD M11, ROADMAP 4.5, ADR-060): the board summary (print to PDF) and the Excel
 * workbook. The workbook is built and saved in the browser; nothing is uploaded.
 */
import Link from "next/link";
import { useState } from "react";
import { DISCLAIMER, EXPORTS } from "@/config";
import {
  buildWorkbook,
  exportFileName,
  type ExportContext,
} from "@/lib/export/workbook";
import { workbookBlob } from "@/lib/export/xlsx";
import { selectDataMode, selectOutput } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";

/** Hands a Blob to the user as a file (a local object URL; no request leaves the page). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

type Status = { kind: "idle" | "busy" | "done" | "error"; text?: string };

export function ExportView({
  save = saveBlob,
}: {
  /** Replaced in tests. */
  save?: (blob: Blob, fileName: string) => void;
}) {
  const api = useAppStoreApi();
  const ready = useAppStore(
    (s) => s.results.status === "ready" && s.hazard !== null,
  );
  const mode = useAppStore((s) => s.mode);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const downloadExcel = async () => {
    const s = api.getState();
    const output = selectOutput(s);
    if (!output || !s.hazard) return;
    const exportedAt = new Date().toISOString();
    const ctx: ExportContext = {
      output,
      hazard: s.hazard,
      dataMode: selectDataMode(s),
      assumptions: s.assumptions,
      event: s.mode === "event" ? s.event : null,
      exportedAt,
    };
    setStatus({ kind: "busy" });
    try {
      const name = exportFileName(EXPORTS.fileStem, exportedAt, "xlsx");
      save(await workbookBlob(buildWorkbook(ctx)), name);
      setStatus({ kind: "done", text: `Saved ${name}.` });
    } catch (e) {
      setStatus({
        kind: "error",
        text: `The workbook could not be written: ${e instanceof Error ? e.message : String(e)}`,
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Export</h1>
        <p className="text-sm text-muted-foreground">
          Files are made in your browser from the results on screen; nothing is
          uploaded. Every export carries the methodology version, data mode,
          assumptions state, date and the disclaimer.
        </p>
      </div>

      <section
        aria-labelledby="board"
        className="flex flex-col gap-2 rounded-xl border border-border p-4 bg-card"
      >
        <h2 id="board" className="text-lg font-semibold">
          Board summary (PDF, 2 pages)
        </h2>
        <p className="text-sm text-muted-foreground">
          Headline KPIs, entities and group hotspots for the header&apos;s
          horizon and scenario, then the event running in the Event Simulator
          with its suggested actions.
        </p>
        <div>
          <Link
            href="/export/board"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            Open the board summary
          </Link>
        </div>
      </section>

      <section
        aria-labelledby="excel"
        className="flex flex-col gap-2 rounded-xl border border-border p-4 bg-card"
      >
        <h2 id="excel" className="text-lg font-semibold">
          Excel workbook
        </h2>
        <p className="text-sm text-muted-foreground">
          Sheets: Metadata, Districts, Segments, Entities, Assumptions. Rupees
          in crore. Results as on screen now (
          {mode === "event" ? "event mode" : "chronic risk"}); district, segment
          and entity totals only, never loan or policy rows.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void downloadExcel()}
            disabled={!ready || status.kind === "busy"}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Download Excel
          </button>
          <p role="status" className="text-sm">
            {!ready
              ? "Waiting for results…"
              : status.kind === "busy"
                ? "Writing the workbook…"
                : (status.text ?? "")}
          </p>
        </div>
      </section>

      <p className="text-xs text-muted-foreground">{DISCLAIMER}</p>
    </div>
  );
}
