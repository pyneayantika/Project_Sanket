"use client";
/**
 * Backtest Lab settings (PRD M12): event preset and the editable stress definition (τ and the
 * observation window, METHODOLOGY §12.3). Changes go to the store, so the results and the
 * slide page rerun with them.
 */
import { useId, useState } from "react";
import { BACKTEST_LIMITS, BACKTEST_PRESETS } from "@/config";
import type { BacktestPreset } from "@/config";
import { DEFAULT_STRESS_SETTINGS } from "@/engine/backtest";
import type { BacktestSettings } from "@/store/app-store";
import { useAppStore } from "@/store/provider";

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const field = "flex flex-col gap-1 text-sm";
const control =
  "rounded-md border border-border bg-background px-2 py-1 text-sm";

export function BacktestSettingsForm() {
  const settings = useAppStore((s) => s.backtestSettings);
  const setSettings = useAppStore((s) => s.setBacktestSettings);
  const { stress } = settings;
  const [tauText, setTauText] = useState(String(stress.thresholdPp));
  const tauId = useId();
  const tauHelp = useId();
  const L = BACKTEST_LIMITS;

  const update = (next: Partial<BacktestSettings["stress"]>) =>
    setSettings({ ...settings, stress: { ...stress, ...next } });

  const tau = Number(tauText);
  const tauValid =
    tauText.trim() !== "" &&
    Number.isFinite(tau) &&
    tau >= L.thresholdPp.min &&
    tau <= L.thresholdPp.max;

  const isDefault =
    stress.thresholdPp === DEFAULT_STRESS_SETTINGS.thresholdPp &&
    stress.windowStartMonth === DEFAULT_STRESS_SETTINGS.windowStartMonth &&
    stress.windowEndMonth === DEFAULT_STRESS_SETTINGS.windowEndMonth;

  return (
    <form
      aria-label="Backtest settings"
      className="flex flex-wrap items-end gap-4 rounded-xl border border-border p-4 bg-card"
      onSubmit={(e) => e.preventDefault()}
    >
      <label className={field}>
        <span className="font-medium">Event</span>
        <select
          className={control}
          value={settings.presetId}
          onChange={(e) =>
            setSettings({
              ...settings,
              presetId: e.target.value as BacktestPreset["id"],
            })
          }
        >
          {BACKTEST_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      <div className={field}>
        <label htmlFor={tauId} className="font-medium">
          Stress: DPD30+ rise of at least (pp)
        </label>
        <input
          id={tauId}
          type="number"
          inputMode="decimal"
          className={`${control} w-28`}
          min={L.thresholdPp.min}
          max={L.thresholdPp.max}
          step={L.thresholdPp.step}
          value={tauText}
          aria-invalid={!tauValid}
          aria-describedby={tauHelp}
          onChange={(e) => {
            setTauText(e.target.value);
            const v = Number(e.target.value);
            if (
              e.target.value.trim() !== "" &&
              Number.isFinite(v) &&
              v >= L.thresholdPp.min &&
              v <= L.thresholdPp.max
            ) {
              update({ thresholdPp: v });
            }
          }}
        />
        <span
          id={tauHelp}
          className={`text-xs ${tauValid ? "text-muted-foreground" : "text-red-700"}`}
        >
          {tauValid
            ? "vs the same month a year earlier"
            : `Enter ${L.thresholdPp.min} to ${L.thresholdPp.max}`}
        </span>
      </div>

      <label className={field}>
        <span className="font-medium">Watch from month</span>
        <select
          className={control}
          value={stress.windowStartMonth}
          onChange={(e) => {
            const start = Number(e.target.value);
            update({
              windowStartMonth: start,
              windowEndMonth: Math.max(start, stress.windowEndMonth),
            });
          }}
        >
          {range(L.windowStartMonth.min, L.windowStartMonth.max).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>

      <label className={field}>
        <span className="font-medium">to month (after the flag)</span>
        <select
          className={control}
          value={stress.windowEndMonth}
          onChange={(e) => update({ windowEndMonth: Number(e.target.value) })}
        >
          {range(
            Math.max(L.windowEndMonth.min, stress.windowStartMonth),
            L.windowEndMonth.max,
          ).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="rounded-md border border-border bg-card hover:bg-muted px-3 py-1 text-sm disabled:opacity-50"
        disabled={isDefault}
        onClick={() => {
          setTauText(String(DEFAULT_STRESS_SETTINGS.thresholdPp));
          setSettings({ ...settings, stress: DEFAULT_STRESS_SETTINGS });
        }}
      >
        Reset stress to defaults
      </button>
    </form>
  );
}
