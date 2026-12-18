/**
 * The object the engine Web Worker exposes over Comlink (ROADMAP 2.9, ADR-044).
 * Kept apart from `engine.worker.ts` so it can be tested without a Worker.
 * Input and output are plain data, so they survive structured clone.
 */
import {
  DataLoadError,
  loadBacktestFiles,
  loadStartupData,
  type BacktestFiles,
  type DataLoadErrorKind,
  type StartupData,
} from "@/data/loaders";
import { runBacktest } from "@/engine/backtest";
import type { BacktestInput, BacktestResult } from "@/engine/backtest";
import { runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";

/** A load's outcome as plain data: Comlink keeps only an Error's message, not its class. */
export type Settled<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      error:
        | { kind: DataLoadErrorKind; file: string; detail: string }
        | { kind: "error"; name: string; message: string };
    };

export async function settle<T>(work: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await work };
  } catch (e) {
    if (e instanceof DataLoadError) {
      return {
        ok: false,
        error: { kind: e.kind, file: e.file, detail: e.detail },
      };
    }
    const err = e instanceof Error ? e : new Error(String(e));
    return {
      ok: false,
      error: { kind: "error", name: err.name, message: err.message },
    };
  }
}

/** Back on the main thread: the value, or the same error class the loader threw. */
export function unsettle<T>(settled: Settled<T>): T {
  if (settled.ok) return settled.value;
  const e = settled.error;
  if (e.kind === "error") {
    const err = new Error(e.message);
    err.name = e.name;
    throw err;
  }
  throw new DataLoadError(e.kind, e.file, e.detail);
}

export const engineApi = {
  /**
   * Start-up data (4.6, ADR-073): fetched, parsed and validated here, so the CSV parse and
   * the Zod checks do not block the main thread. Same-origin static files only.
   */
  loadStartup(): Promise<Settled<StartupData>> {
    return settle(loadStartupData());
  },
  /** Backtest Lab files (4.6): the event windows and the demo DPD history. */
  loadBacktest(): Promise<Settled<BacktestFiles>> {
    return settle(loadBacktestFiles());
  },
  run(input: EngineInput): EngineOutput {
    return runEngine(input);
  },
  /** Backtest Lab (4.5.5): one method, off the main thread. */
  backtest(input: BacktestInput): BacktestResult {
    return runBacktest(input);
  },
};

export type EngineApi = typeof engineApi;
