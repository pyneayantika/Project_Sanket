/**
 * Main-thread side of the engine worker (ROADMAP 2.9, ADR-044).
 * `await engine.run(input)` scores off the main thread; call `terminate()` when done.
 * Portfolio data goes to the worker by structured clone; it never leaves the browser.
 */
import { wrap } from "comlink";
import type { Endpoint, Remote } from "comlink";
import {
  loadBacktestFiles,
  loadStartupData,
  type BacktestFiles,
  type StartupData,
} from "@/data/loaders";
import { unsettle, type EngineApi, type Settled } from "./engine-api";

export type EngineRemote = Remote<EngineApi>;

/** Wraps any message endpoint (a Worker, or a MessagePort in tests). */
export function wrapEngine(endpoint: Endpoint): EngineRemote {
  return wrap<EngineApi>(endpoint);
}

export function createEngineWorker(): {
  engine: EngineRemote;
  terminate: () => void;
} {
  const worker = new Worker(new URL("./engine.worker.ts", import.meta.url), {
    type: "module",
    name: "sanket-engine",
  });
  return { engine: wrapEngine(worker), terminate: () => worker.terminate() };
}

/**
 * Runs one load in a short-lived engine worker and closes it (4.6, ADR-073). Where the browser
 * has no Worker, the same loader runs on the main thread.
 */
async function loadInWorker<T>(
  call: (engine: EngineRemote) => Promise<Settled<T>>,
  onMainThread: () => Promise<T>,
): Promise<T> {
  if (typeof Worker === "undefined") return onMainThread();
  const { engine, terminate } = createEngineWorker();
  try {
    return unsettle(await call(engine));
  } finally {
    terminate();
  }
}

/** Manifest, hazard scores and the demo portfolio, parsed and validated off the main thread. */
export function loadStartupDataInWorker(): Promise<StartupData> {
  return loadInWorker(
    (e) => e.loadStartup(),
    () => loadStartupData(),
  );
}

/** The Backtest Lab's event windows and demo DPD history, off the main thread. */
export function loadBacktestFilesInWorker(): Promise<BacktestFiles> {
  return loadInWorker(
    (e) => e.loadBacktest(),
    () => loadBacktestFiles(),
  );
}
