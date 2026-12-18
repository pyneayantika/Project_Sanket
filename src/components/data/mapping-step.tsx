"use client";
/**
 * Column mapping (PRD M2): which template the file is, and which of its columns feeds each
 * template column. Blocked and unmapped columns are listed; the upload cannot continue until
 * they are mapped or removed from the file (DATA.md §3, product owner 2026-12-17).
 */
import {
  templateColumns,
  UPLOAD_KINDS,
  type ColumnCheck,
  type ColumnMapping,
  type TemplateKind,
  type UploadKind,
} from "@/data/upload/columns";
import { TEMPLATES } from "@/data/templates";

const KIND_LABEL: Record<UploadKind, string> = {
  loans: TEMPLATES.loans.title,
  policies: TEMPLATES.policies.title,
  aggregated: TEMPLATES.aggregated.title,
};

export function CheckMessages({ check }: { check: ColumnCheck }) {
  if (check.ok) return null;
  return (
    <ul role="alert" className="flex flex-col gap-1 text-sm text-destructive">
      {check.forbidden.length > 0 && (
        <li>
          Blocked for privacy: {check.forbidden.join(", ")}. Personal data
          (names, phone, email, PAN, Aadhaar, address, account numbers, dates of
          birth) must not be uploaded. Delete these columns from the file and
          upload it again.
        </li>
      )}
      {check.unmapped.length > 0 && (
        <li>
          Not recognised: {check.unmapped.join(", ")}. Map each to a template
          column below, or delete it from the file and upload it again. Columns
          the app cannot classify are not accepted.
        </li>
      )}
      {check.missing.length > 0 && (
        <li>Required columns missing: {check.missing.join(", ")}.</li>
      )}
      {check.duplicates.length > 0 && (
        <li>
          Used for more than one template column: {check.duplicates.join(", ")}.
        </li>
      )}
    </ul>
  );
}

export function MappingStep({
  headers,
  kind,
  mapping,
  check,
  busy,
  onKind,
  onMap,
  onContinue,
}: {
  headers: readonly string[];
  kind: TemplateKind;
  mapping: ColumnMapping;
  check: ColumnCheck;
  busy: boolean;
  /** Omit when the page fixes the template (the Lab's DPD history): no template choice shown. */
  onKind?: (kind: UploadKind) => void;
  onMap: (column: string, header: string | null) => void;
  onContinue: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {onKind && (
        <label className="flex max-w-md flex-col gap-1 text-sm">
          This file is
          <select
            className="h-9 rounded-md border border-border bg-background px-2"
            value={kind}
            onChange={(e) => onKind(e.target.value as UploadKind)}
          >
            {UPLOAD_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      <table className="w-full max-w-3xl text-left text-sm">
        <caption className="text-left text-xs text-muted-foreground">
          Match each template column to a column in your file
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              Template column
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Required
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Column in your file
            </th>
          </tr>
        </thead>
        <tbody>
          {templateColumns(kind).map((col) => (
            <tr key={col.name} className="border-b border-border">
              <th
                scope="row"
                className="py-2 pr-3 font-mono text-xs font-normal"
              >
                {col.name}
              </th>
              <td className="py-2 pr-3 text-xs text-muted-foreground">
                {col.required === "yes"
                  ? "Yes"
                  : col.required === "conditional"
                    ? "See note"
                    : "No"}
              </td>
              <td className="py-2 pr-3">
                <select
                  aria-label={`Column for ${col.name}`}
                  className="h-8 w-full max-w-xs rounded-md border border-border bg-background px-2"
                  value={mapping[col.name] ?? ""}
                  onChange={(e) => onMap(col.name, e.target.value || null)}
                >
                  <option value="">Not in my file</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        district_code can be left out when district_name and state_name are
        given; the app then suggests the matching district for you to confirm.
      </p>
      <CheckMessages check={check} />
      <div>
        <button
          type="button"
          onClick={onContinue}
          disabled={!check.ok || busy}
          className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Checking…" : "Check the rows"}
        </button>
      </div>
    </div>
  );
}
