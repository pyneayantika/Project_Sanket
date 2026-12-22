"use client";
/**
 * M2 Data page (PRD M2, ROADMAP 3.6, ADR-054): which portfolio is in use, "Clear my data",
 * template downloads, and the upload. Uploaded data is held in memory only: never sent,
 * never written to browser storage, gone on "Clear my data" or when the tab closes.
 */
import {
  UploadWizard,
  type CreateUploadWorker,
} from "@/components/data/upload-wizard";
import { DATA_FILES, SYNTHETIC_LABEL } from "@/config";
import { TEMPLATE_SUPPORT_FILES, TEMPLATES } from "@/data/templates";
import { useAppStore } from "@/store/provider";

const n = (x: number) => x.toLocaleString("en-IN");
const href = (file: string) => `${DATA_FILES.templates}/${file}`;

export function DataView({
  createWorker,
}: {
  createWorker?: CreateUploadWorker;
}) {
  const upload = useAppStore((s) => s.upload);
  const demo = useAppStore((s) => s.demo);
  const clearUpload = useAppStore((s) => s.clearUpload);
  const dpd = useAppStore((s) => s.backtestUpload);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Data</h1>
        <p className="text-sm text-muted-foreground">
          Explore with the synthetic demo portfolio, or upload your own in one
          of the templates. Your files are read and scored in this browser only:
          nothing is sent over the network or saved.
        </p>
      </div>

      <section
        aria-labelledby="data-in-use"
        className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="data-in-use" className="text-lg font-semibold">
          Data in use
        </h2>
        {upload ? (
          <p className="text-sm">
            <span className="font-medium">YOUR DATA</span> from{" "}
            {upload.fileName}: {n(upload.loans.length)} loans and{" "}
            {n(upload.policies.length)} policies. Held in memory in this tab
            only.
          </p>
        ) : (
          <p className="text-sm">
            <span className="font-medium">DEMO</span>: synthetic portfolio
            {demo
              ? ` of ${n(demo.loans.length)} loans and ${n(demo.policies.length)} policies`
              : ""}
            . {SYNTHETIC_LABEL}
          </p>
        )}
        {dpd && (
          <p className="text-sm">
            Backtest Lab: <span className="font-medium">YOUR DATA</span> DPD
            history from {dpd.fileName} ({dpd.months} months). Held in memory in
            this tab only.
          </p>
        )}
        {(upload || dpd) && (
          <div>
            <button
              type="button"
              onClick={clearUpload}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
            >
              Clear my data
            </button>
            <span className="ml-3 text-xs text-muted-foreground">
              Removes your portfolio and DPD history from this tab and goes back
              to the demo.
            </span>
          </div>
        )}
      </section>

      <section
        aria-labelledby="templates"
        className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="templates" className="text-lg font-semibold">
          Templates
        </h2>
        <p className="text-sm text-muted-foreground">
          The aggregated template (district × segment) is preferred for real
          data: it carries no loan- or policy-level detail. Rupees as whole
          numbers; rates as decimals (0.03 = 3%). Delete the EXAMPLE rows before
          uploading.
        </p>
        <ul className="flex flex-col gap-2 text-sm">
          {(["aggregated", "loans", "policies"] as const).map((k) => (
            <li key={k}>
              <a
                href={href(TEMPLATES[k].file)}
                download
                className="font-medium underline underline-offset-2"
              >
                {TEMPLATES[k].title}
              </a>{" "}
              <span className="text-muted-foreground">
                ({TEMPLATES[k].file}). {TEMPLATES[k].purpose}
              </span>
            </li>
          ))}
          <li>
            <a
              href={href(TEMPLATE_SUPPORT_FILES.districtCodes)}
              download
              className="font-medium underline underline-offset-2"
            >
              District codes
            </a>{" "}
            <span className="text-muted-foreground">
              ({TEMPLATE_SUPPORT_FILES.districtCodes}): LGD codes, district and
              state names.
            </span>
          </li>
          <li>
            <a
              href={href(TEMPLATE_SUPPORT_FILES.dictionary)}
              download
              className="font-medium underline underline-offset-2"
            >
              Data dictionary
            </a>{" "}
            <span className="text-muted-foreground">
              ({TEMPLATE_SUPPORT_FILES.dictionary}): every column, type and
              rule.
            </span>
          </li>
          <li>
            <a
              href={href(TEMPLATES.dpd_history.file)}
              download
              className="font-medium underline underline-offset-2"
            >
              {TEMPLATES.dpd_history.title}
            </a>{" "}
            <span className="text-muted-foreground">
              ({TEMPLATES.dpd_history.file}). For the Backtest Lab; upload it on
              the Backtest Lab page.
            </span>
          </li>
        </ul>
      </section>

      <section
        aria-labelledby="upload"
        className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="upload" className="text-lg font-semibold">
          Upload your data
        </h2>
        <p className="text-sm text-muted-foreground">
          CSV or Excel (.xlsx, first sheet). You can add a loan file, a policy
          file and an aggregated file; together they replace the demo portfolio.
          Columns with personal data (names, phone, email, PAN, Aadhaar,
          address, account numbers) block the upload.
        </p>
        <UploadWizard createWorker={createWorker} />
      </section>
    </div>
  );
}
