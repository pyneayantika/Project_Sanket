"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type DataMode = "demo" | "your-data";
export type Horizon = "baseline" | "2030" | "2050";
export type Scenario = "orderly" | "delayed" | "hothouse";

export interface ShellState {
  dataMode: DataMode;
  horizon: Horizon;
  scenario: Scenario;
  customAssumptions: boolean;
  setDataMode: (mode: DataMode) => void;
  setHorizon: (horizon: Horizon) => void;
  setScenario: (scenario: Scenario) => void;
  setCustomAssumptions: (custom: boolean) => void;
}

const ShellContext = createContext<ShellState | null>(null);

export function ShellProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: Partial<
    Pick<ShellState, "dataMode" | "horizon" | "scenario" | "customAssumptions">
  >;
}) {
  const [dataMode, setDataMode] = useState<DataMode>(
    initial?.dataMode ?? "demo",
  );
  const [horizon, setHorizon] = useState<Horizon>(
    initial?.horizon ?? "baseline",
  );
  const [scenario, setScenario] = useState<Scenario>(
    initial?.scenario ?? "delayed",
  );
  const [customAssumptions, setCustomAssumptions] = useState(
    initial?.customAssumptions ?? false,
  );

  const value = useMemo(
    () => ({
      dataMode,
      horizon,
      scenario,
      customAssumptions,
      setDataMode,
      setHorizon,
      setScenario,
      setCustomAssumptions,
    }),
    [customAssumptions, dataMode, horizon, scenario],
  );

  return (
    <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
  );
}

export function useShell(): ShellState {
  const value = useContext(ShellContext);
  if (!value) {
    throw new Error("useShell must be used within ShellProvider");
  }
  return value;
}
