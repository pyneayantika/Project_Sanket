"use client";
/**
 * Validation report before scoring (PRD M2): row counts, warnings, rejected rows with the
 * reason, and the district names that need a confirmation (TESTING V-04).
 */
import type { RejectedRow, UploadReport } from "@/data/upload/validate";

const n = (x: number) => x.toLocaleString("en-IN");

/** Rejected rows with the reason (also used by the Lab's DPD upload). */
export function RejectedRows({
  id,
  rejected,
  rejectedCount,
}: {
  id: string;
  rejected: readonly RejectedRow[];
  rejectedCount: number;
}) {
  if (rejectedCount === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="text-sm font-semibold">
        Rejected rows
      </h3>
      <div className="max-h-72 overflow-auto rounded-md border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Rejected rows with the reason; row numbers count the header as row 1
          </caption>
          <thead className="sticky top-0 bg-muted">
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="px-3 py-2 font-medium">
                Row
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Reason
              </th>
            </tr>
          </thead>
          <tbody>
            {rejected.map((r) => (
              <tr key={r.row} className="border-t border-border">
                <th
                  scope="row"
                  className="px-3 py-1.5 font-normal tabular-nums"
                >
                  {r.row}
                </th>
                <td className="px-3 py-1.5">{r.reasons.join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rejectedCount > rejected.length && (
        <p className="text-xs text-muted-foreground">
          Showing the first {n(rejected.length)} of {n(rejectedCount)} rejected
          rows.
        </p>
      )}
    </section>
  );
}

export function ReportStep({
  report,
  confirmations,
  busy,
  onConfirm,
  onAdd,
}: {
  report: UploadReport;
  /** Name key → chosen code, or null to drop the rows. */
  confirmations: Record<string, string | null>;
  busy: boolean;
  onConfirm: (key: string, code: string | null) => void;
  onAdd: () => void;
}) {
  const usable =
    report.acceptedCount +
    report.nameMatches
      .filter((m) => confirmations[m.key])
      .reduce((s, m) => s + m.rows, 0);
  return (
    <div className="flex flex-col gap-4">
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
          <dt className="text-xs text-muted-foreground">
            Need a district check
          </dt>
          <dd className="tabular-nums">{n(report.heldCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rejected</dt>
          <dd className="tabular-nums">{n(report.rejectedCount)}</dd>
        </div>
      </dl>

      {report.exactNameRows > 0 && (
        <p className="text-sm text-muted-foreground">
          {n(report.exactNameRows)} rows were matched to a district by its exact
          name.
        </p>
      )}

      {report.warnings.length > 0 && (
        <section aria-labelledby="upload-warnings">
          <h3 id="upload-warnings" className="text-sm font-semibold">
            Warnings
          </h3>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {report.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {report.nameMatches.length > 0 && (
        <section aria-labelledby="upload-names" className="flex flex-col gap-2">
          <h3 id="upload-names" className="text-sm font-semibold">
            Confirm these districts
          </h3>
          <p className="text-sm text-muted-foreground">
            These names did not match a district exactly. Accept the suggestion
            or drop the rows. To use another district, put its district_code in
            the file.
          </p>
          <table className="w-full max-w-3xl text-left text-sm">
            <caption className="sr-only">
              District names that need a confirmation
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  In your file
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Rows
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Use
                </th>
              </tr>
            </thead>
            <tbody>
              {report.nameMatches.map((m) => (
                <tr key={m.key} className="border-b border-border">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {m.district_name}, {m.state_name}
                  </th>
                  <td className="py-2 pr-3 tabular-nums">{n(m.rows)}</td>
                  <td className="py-2 pr-3">
                    <select
                      aria-label={`District for ${m.district_name}, ${m.state_name}`}
                      className="h-8 rounded-md border border-border bg-background px-2"
                      value={confirmations[m.key] ?? ""}
                      onChange={(e) => onConfirm(m.key, e.target.value || null)}
                    >
                      {m.suggestion && (
                        <option value={m.suggestion.district_code}>
                          {m.suggestion.district_name},{" "}
                          {m.suggestion.state_name} (code{" "}
                          {m.suggestion.district_code})
                        </option>
                      )}
                      <option value="">Drop these rows</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <RejectedRows
        id="upload-rejected"
        rejected={report.rejected}
        rejectedCount={report.rejectedCount}
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onAdd}
          disabled={usable === 0 || busy}
          className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Add {n(usable)} rows to my data
        </button>
        {usable === 0 && (
          <p className="text-sm text-muted-foreground">
            No usable rows. Fix the file and upload it again.
          </p>
        )}
      </div>
    </div>
  );
}
