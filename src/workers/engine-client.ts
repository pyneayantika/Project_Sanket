/**
 * Main-thread side of the engine worker (ROADMAP 2.9, ADR-044).
 * `await engine.run(input)` scores off the main thread; call `terminate()` when done.
 * Portfolio data goes to the worker by structured clone; it never leaves the browser.
 */
import { wrap } from "comlink";
import type { Endpoint, Remote } from "comlink";
import type { EngineApi } from "./engine-api";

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
