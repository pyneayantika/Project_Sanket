"use client";
/**
 * One editable assumption (PRD M8). The typed text is checked on Enter or when focus leaves;
 * a valid value goes to the store (the engine re-runs), an invalid one shows why and is not
 * applied. Escape puts back the value in use. A changed cell is outlined and says so in text.
 */
import { useId, useState } from "react";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine";
import {
  cellId,
  checkInput,
  displayValue,
  isPercent,
  limitsOf,
  readCell,
  writeCell,
  type Cell,
} from "@/lib/assumptions";
import { useAppStore } from "@/store/provider";

export function AssumptionInput({
  cell,
  label,
}: {
  cell: Cell;
  label: string;
}) {
  const assumptions = useAppStore((s) => s.assumptions);
  const setAssumptions = useAppStore((s) => s.setAssumptions);
  const value = readCell(assumptions, cell);
  const defaultValue = readCell(DEFAULT_ENGINE_ASSUMPTIONS, cell);
  const shown = displayValue(value, cell);
  const [text, setText] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const changed = value !== defaultValue;
  const unit = isPercent(cell) ? "%" : "";
  const { min, max, step } = limitsOf(cell);

  // Follow the store (reset, another tab of the panel) by adjusting state during render,
  // as React recommends instead of an effect.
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
    const checked = checkInput(assumptions, cell, text);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    setError(null);
    if (checked.value !== value) {
      setAssumptions(writeCell(assumptions, cell, checked.value));
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={text}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          data-cell={cellId(cell)}
          data-changed={changed || undefined}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setText(shown);
              setError(null);
            }
          }}
          className={`h-8 w-20 rounded-md border bg-background px-2 text-right text-sm tabular-nums ${
            error
              ? "border-destructive"
              : changed
                ? "border-2 border-rag-amber bg-rag-amber/10"
                : "border-border"
          }`}
        />
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </div>
      {changed && !error && (
        <span className="text-[11px] text-muted-foreground">
          Changed · default {displayValue(defaultValue, cell)}
          {unit}
        </span>
      )}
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
