"use client";
/**
 * Backtest Lab runs (ROADMAP 4.5.5): both methods for the store's preset and stress settings,
 * in a short-lived engine worker, then terminated. As `useSideRuns`: a result is shown only
 * while the state it was built from is still current (compared by reference). Runs on the
 * user's DPD history when one is held (4.5.5b). Nothing leaves the browser.
 */
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { BacktestInput, BacktestResult } from "@/engine/backtest";
import { backtestInputs, type MethodResults } from "@/lib/backtest-lab";
import type { AppState } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";
import type { SideRuns } from "@/store/use-side-runs";
import { createEngineWorker } from "@/workers/engine-client";

/** Both methods' results and when they finished (ISO; stamped on the slide). */
export type BacktestRun = MethodResults & { ranAt: string };

export type CreateBacktestEngine = () => {
  engine: {
    backtest(input: BacktestInput): Promise<BacktestResult> | BacktestResult;
  };
  terminate: () => void;
};

const depsOf = (s: AppState) => [
  s.hazard,
  s.backtestData,
  s.backtestSettings,
  s.assumptions,
  s.backtestUpload,
];

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

type Done =
  | { deps: readonly unknown[]; ok: true; value: BacktestRun }
  | { deps: readonly unknown[]; ok: false; message: string };

export function useBacktest(
  createEngine: CreateBacktestEngine = createEngineWorker,
): SideRuns<BacktestRun> {
  const api = useAppStoreApi();
  const deps = useAppStore(useShallow(depsOf));
  const [done, setDone] = useState<Done | null>(null);
  const ready = deps[0] !== null && deps[1] !== null;

  useEffect(() => {
    const s = api.getState();
    if (!s.hazard || !s.backtestData) return;
    const runDeps = depsOf(s);
    let cancelled = false;
    const { engine, terminate } = createEngine();
    void (async () => {
      try {
        const inputs = backtestInputs(
          s.backtestData!,
          s.hazard!,
          s.assumptions,
          s.backtestSettings,
          s.backtestUpload?.rows,
        );
        const chronic = await engine.backtest(inputs.chronic);
        if (cancelled) return;
        const acute = await engine.backtest(inputs.acute);
        if (cancelled) return;
        setDone({
          deps: runDeps,
          ok: true,
          value: { chronic, acute, ranAt: new Date().toISOString() },
        });
      } catch (e) {
        if (!cancelled)
          setDone({
            deps: runDeps,
            ok: false,
            message: e instanceof Error ? e.message : String(e),
          });
      } finally {
        terminate();
      }
    })();
    return () => {
      cancelled = true;
      terminate();
    };
    // `deps` holds every dependency of the run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, createEngine, ...deps]);

  if (!ready) return { status: "idle" };
  if (!done || !same(done.deps, deps)) return { status: "running" };
  return done.ok
    ? { status: "ready", value: done.value }
    : { status: "error", message: done.message };
}
