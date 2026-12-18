"use client";
/**
 * Header state (data mode, horizon, scenario, assumptions badge), read from the app
 * store. Kept as a small facade so layout components do not reach into the whole store.
 */
import { useShallow } from "zustand/react/shallow";
import {
  selectCustomAssumptions,
  selectDataMode,
  type AppActions,
  type DataMode,
  type Horizon,
  type Scenario,
} from "@/store/app-store";
import { useAppStore } from "@/store/provider";

export type { DataMode, Horizon, Scenario };

export interface ShellState {
  dataMode: DataMode;
  horizon: Horizon;
  scenario: Scenario;
  customAssumptions: boolean;
  /** Name of the event in use (event mode), or null in chronic mode. */
  eventName: string | null;
  eventDistricts: number;
  /** Back to chronic mode. */
  setEvent: AppActions["setEvent"];
  setHorizon: (horizon: Horizon) => void;
  setScenario: (scenario: Scenario) => void;
}

export function useShell(): ShellState {
  return useAppStore(
    useShallow((s) => ({
      dataMode: selectDataMode(s),
      horizon: s.horizon,
      scenario: s.scenario,
      customAssumptions: selectCustomAssumptions(s),
      eventName:
        s.mode === "event" && s.event ? (s.event.name ?? "Custom event") : null,
      eventDistricts:
        s.mode === "event" && s.event ? s.event.footprint.length : 0,
      setEvent: s.setEvent,
      setHorizon: s.setHorizon,
      setScenario: s.setScenario,
    })),
  );
}
