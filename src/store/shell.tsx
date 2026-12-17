"use client";
/**
 * Header state (data mode, horizon, scenario, assumptions badge), read from the app
 * store. Kept as a small facade so layout components do not reach into the whole store.
 */
import { useShallow } from "zustand/react/shallow";
import {
  selectCustomAssumptions,
  selectDataMode,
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
      setHorizon: s.setHorizon,
      setScenario: s.setScenario,
    })),
  );
}
