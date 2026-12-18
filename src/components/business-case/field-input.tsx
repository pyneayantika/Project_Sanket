"use client";
/**
 * One Business Case input (PRD M13) with its source tag. As the Assumptions Panel's input: the
 * text is checked on Enter or blur; a valid value goes to the store, an invalid one says why
 * and is not used; Escape puts back the value in use.
 */
import { useId, useState } from "react";
import { BUSINESS_CASE_SOURCE_LABELS, type BusinessCaseField } from "@/config";
import {
  displayValue,
  fieldSource,
  fieldSpec,
  parseField,
  unitLabel,
} from "@/lib/business-case-view";
import { useAppStore } from "@/store/provider";

export function SourceTag({
  source,
}: {
  source: keyof typeof BUSINESS_CASE_SOURCE_LABELS;
}) {
  return (
    <span
      data-source={source}
      className={`rounded-sm border px-1.5 py-0.5 text-[11px] ${
        source === "user"
          ? "border-rag-amber bg-rag-amber/10"
          : "border-border text-muted-foreground"
      }`}
    >
      {BUSINESS_CASE_SOURCE_LABELS[source]}
    </span>
  );
}

export function FieldInput({ field }: { field: BusinessCaseField }) {
  const settings = useAppStore((s) => s.businessCase);
  const setBusinessCase = useAppStore((s) => s.setBusinessCase);
  const value = settings.values[field];
  const shown = displayValue(field, value);
  const [text, setText] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const errorId = useId();
  const spec = fieldSpec(field);
  const unit = unitLabel(field);

  // Follow the store (reset) by adjusting state during render, as AssumptionInput does.
  const [synced, setSynced] = useState(shown);
  if (synced !== shown) {
    setSynced(shown);
    setText(shown);
    setError(null);
  }

  const commit = () => {
    if (text === shown) {
      setError(null);
      return;
    }
    const parsed = parseField(field, text);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setError(null);
    if (parsed.value !== value) {
      setBusinessCase({
        ...settings,
        values: { ...settings.values, [field]: parsed.value },
      });
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {spec.label}
        {unit && ` (${unit})`}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          data-field={field}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setText(shown);
              setError(null);
            }
          }}
          className={`h-8 w-28 rounded-md border bg-background px-2 text-right text-sm tabular-nums ${
            error ? "border-destructive" : "border-border"
          }`}
        />
        <SourceTag source={fieldSource(settings, field)} />
      </div>
      {error && (
        <span
          id={errorId}
          role="alert"
          className="text-[11px] text-destructive"
        >
          {error}
        </span>
      )}
    </div>
  );
}
