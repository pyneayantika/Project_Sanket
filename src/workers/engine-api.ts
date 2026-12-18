/**
 * The object the engine Web Worker exposes over Comlink (ROADMAP 2.9, ADR-044).
 * Kept apart from `engine.worker.ts` so it can be tested without a Worker.
 * Input and output are plain data, so they survive structured clone.
 */
import { runBacktest } from "@/engine/backtest";
import type { BacktestInput, BacktestResult } from "@/engine/backtest";
import { runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";

export const engineApi = {
  run(input: EngineInput): EngineOutput {
    return runEngine(input);
  },
  /** Backtest Lab (4.5.5): one method, off the main thread. */
  backtest(input: BacktestInput): BacktestResult {
    return runBacktest(input);
  },
};

export type EngineApi = typeof engineApi;
