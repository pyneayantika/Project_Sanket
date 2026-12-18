"use client";
/**
 * Loads the static data once and keeps results in step with the state (ROADMAP 3.1):
 * whenever the portfolio, horizon, scenario, event or assumptions change, the engine
 * runs again in the Web Worker. Renders nothing.
 */
import { useEffect } from "react";
import { useAppStoreApi } from "@/store/provider";
import type { StartupData } from "@/data/loaders";
import type { AppState, EngineRunner } from "@/store/app-store";

/** The inputs that change the engine output. */
const inputsOf = (s: AppState) =>
  [
    s.hazard,
    s.demo,
    s.upload,
    s.horizon,
    s.scenario,
    s.mode,
    s.event,
    s.assumptions,
  ] as const;

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.every((x, i) => Object.is(x, b[i]));

export function EngineHost({
  createEngine,
  loadStartup,
}: {
  /** Returns the engine and a cleanup; the app passes the Web Worker client. */
  createEngine: () => { engine: EngineRunner; terminate: () => void };
  /** Loads the start-up data; the app passes the worker loader (4.6, ADR-073). */
  loadStartup?: () => Promise<StartupData>;
}) {
  const api = useAppStoreApi();

  useEffect(() => {
    const { engine, terminate } = createEngine();
    let last = inputsOf(api.getState());
    const run = () => void api.getState().runEngine(engine);
    if (api.getState().load.status === "idle")
      void api.getState().loadData(undefined, loadStartup);
    else run();
    const unsubscribe = api.subscribe((state) => {
      const next = inputsOf(state);
      if (same(next, last)) return;
      last = next;
      run();
    });
    return () => {
      unsubscribe();
      terminate();
    };
  }, [api, createEngine, loadStartup]);

  return null;
}
