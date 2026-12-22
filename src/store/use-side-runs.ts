"use client";
/**
 * Engine runs beside the page's own results (event comparison 4.4, board summary 4.5): a
 * short-lived worker runs the inputs one after the other and is then terminated. A run is
 * shown only while the state it was built from is still current (compared by reference, as
 * EngineHost does); a newer state cancels it. Nothing leaves the browser.
 */
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { EngineInput, EngineOutput } from "@/engine";
import type { AppStore, EngineRunner } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";
import { createEngineWorker } from "@/workers/engine-client";

export type CreateEngine = () => {
  engine: EngineRunner;
  terminate: () => void;
};

export type SideRuns<T> =
  | { status: "idle" }
  | { status: "running" }
  | { status: "ready"; value: T }
  | { status: "error"; message: string };

type Done<T> =
  | { inputs: readonly unknown[]; ok: true; value: T }
  | { inputs: readonly unknown[]; ok: false; message: string };

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/**
 * @param depsOf  the state the runs depend on
 * @param build   the inputs to run, or null for nothing to run (idle)
 * @param finish  turns the outputs (same order as the inputs) into the value shown
 * @param deferMs wait this long before starting (a newer state restarts the wait)
 */
export function useSideRuns<T>(
  depsOf: (s: AppStore) => readonly unknown[],
  build: (s: AppStore, computedAt: string) => EngineInput[] | null,
  finish: (outputs: EngineOutput[], s: AppStore) => T,
  createEngine: CreateEngine = createEngineWorker,
  deferMs = 0,
): SideRuns<T> {
  const api = useAppStoreApi();
  const deps = useAppStore(useShallow(depsOf));
  const [done, setDone] = useState<Done<T> | null>(null);
  const jobs = build(api.getState(), "") !== null;

  useEffect(() => {
    const state = api.getState();
    const inputs = build(state, new Date().toISOString());
    if (!inputs) return;
    const runDeps = depsOf(state);
    let cancelled = false;
    let stop: (() => void) | null = null;
    const start = () => {
      const { engine, terminate } = createEngine();
      stop = terminate;
      void (async () => {
        try {
          const outputs: EngineOutput[] = [];
          for (const input of inputs) {
            const out = await engine.run(input);
            if (cancelled) return;
            outputs.push(out);
          }
          setDone({
            inputs: runDeps,
            ok: true,
            value: finish(outputs, state),
          });
        } catch (e) {
          if (!cancelled)
            setDone({
              inputs: runDeps,
              ok: false,
              message: e instanceof Error ? e.message : String(e),
            });
        } finally {
          terminate();
        }
      })();
    };
    const timer = deferMs > 0 ? setTimeout(start, deferMs) : null;
    if (!timer) start();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stop?.();
    };
    // `deps` holds every dependency of the run; build/finish/depsOf are fixed per caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, createEngine, deferMs, ...deps]);

  if (!jobs) return { status: "idle" };
  if (!done || !same(done.inputs, deps)) return { status: "running" };
  return done.ok
    ? { status: "ready", value: done.value }
    : { status: "error", message: done.message };
}
