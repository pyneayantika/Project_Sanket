/**
 * The object the engine Web Worker exposes over Comlink (ROADMAP 2.9, ADR-044).
 * Kept apart from `engine.worker.ts` so it can be tested without a Worker.
 * Input and output are plain data, so they survive structured clone.
 */
import { runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";

export const engineApi = {
  run(input: EngineInput): EngineOutput {
    return runEngine(input);
  },
};

export type EngineApi = typeof engineApi;
