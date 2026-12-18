/**
 * App state (ROADMAP 3.1, ADR-046): static data, the active portfolio, the view context
 * (horizon, scenario, chronic or event), assumptions and engine results.
 *
 * A vanilla Zustand store made per provider (`createAppStore`), so tests and server
 * renders never share state. Portfolio data lives in memory only: nothing here writes
 * to localStorage, sessionStorage or IndexedDB (SECURITY.md §1, PRD M2).
 */
import { createStore } from "zustand/vanilla";
import { DATA_FILES } from "@/config";
import type { Horizon, Scenario } from "@/config";
import {
  DataLoadError,
  loadBoundaries as fetchBoundaries,
  loadStartupData,
} from "@/data/loaders";
import type { DistrictShapes, Fetcher, Portfolio } from "@/data/loaders";
import type { DistrictHazard, Manifest } from "@/data/schemas";
import type { EventSpec } from "@/engine/hazard";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  isCustomAssumptions,
} from "@/engine/index";
import type {
  EngineAssumptions,
  EngineInput,
  EngineOutput,
} from "@/engine/index";

export type { Horizon, Scenario };
export type DataMode = "demo" | "your-data";
export type CalcMode = "chronic" | "event";
export type ActiveEvent = EventSpec & { name?: string };

/** What the UI needs to show about a failure; never row data. */
export type AppError = { kind: string; file?: string; message: string };

export type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; error: AppError };

export type ResultsState =
  | { status: "idle" }
  | { status: "running"; previous: EngineOutput | null }
  | { status: "ready"; output: EngineOutput }
  | { status: "error"; error: AppError; previous: EngineOutput | null };

/** An uploaded portfolio (3.6), held in memory until cleared. */
export type UploadedPortfolio = Portfolio & { fileName: string };

/** Anything with `run(input)`: the worker client, or `engineApi` in tests. */
export type EngineRunner = {
  run(input: EngineInput): Promise<EngineOutput> | EngineOutput;
};

export type AppState = {
  load: LoadState;
  manifest: Manifest | null;
  hazard: DistrictHazard[] | null;
  demo: Portfolio | null;
  upload: UploadedPortfolio | null;
  /** District boundaries, loaded only by the map (≈ 2.9 MB). */
  boundaries: DistrictShapes | null;
  boundariesLoad: LoadState;

  horizon: Horizon;
  scenario: Scenario;
  mode: CalcMode;
  /** The event in use; `name` is for display only (header chip), the engine ignores it. */
  event: ActiveEvent | null;
  assumptions: EngineAssumptions;

  results: ResultsState;
};

export type AppActions = {
  loadData(fetcher?: Fetcher): Promise<void>;
  /** Loads the boundaries once; does nothing while loading or once loaded. */
  loadBoundaries(fetcher?: Fetcher): Promise<void>;
  setHorizon(horizon: Horizon): void;
  setScenario(scenario: Scenario): void;
  /** An event switches to event mode; null goes back to chronic. */
  setEvent(event: ActiveEvent | null): void;
  setAssumptions(assumptions: EngineAssumptions): void;
  resetAssumptions(): void;
  setUpload(upload: UploadedPortfolio): void;
  /** "Clear my data": drops the upload (and its results) and returns to the demo. */
  clearUpload(): void;
  /** Builds the engine input from the state, or null while data is missing. */
  engineInput(computedAt: string): EngineInput | null;
  /** Scores the current state; a result that comes back after a newer run started is dropped. */
  runEngine(engine: EngineRunner, computedAt?: string): Promise<void>;
};

export type AppStore = AppState & AppActions;

export const INITIAL_STATE: AppState = {
  load: { status: "idle" },
  manifest: null,
  hazard: null,
  demo: null,
  upload: null,
  boundaries: null,
  boundariesLoad: { status: "idle" },
  horizon: "baseline",
  scenario: "delayed",
  mode: "chronic",
  event: null,
  assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
  results: { status: "idle" },
};

function toAppError(e: unknown): AppError {
  if (e instanceof DataLoadError) {
    return { kind: e.kind, file: e.file, message: e.message };
  }
  if (e instanceof Error) return { kind: e.name, message: e.message };
  return { kind: "Error", message: String(e) };
}

/** Latest engine output to show: the ready one, or the last one while a run is going or failed. */
export function previousOutput(results: ResultsState): EngineOutput | null {
  if (results.status === "ready") return results.output;
  if (results.status === "idle") return null;
  return results.previous;
}

export function createAppStore(initial: Partial<AppState> = {}) {
  let runId = 0;
  return createStore<AppStore>()((set, get) => ({
    ...INITIAL_STATE,
    ...initial,

    async loadData(fetcher) {
      set({ load: { status: "loading" } });
      try {
        const { manifest, hazard, demo } = await loadStartupData(fetcher);
        set({ manifest, hazard, demo, load: { status: "ready" } });
      } catch (e) {
        set({ load: { status: "error", error: toAppError(e) } });
      }
    },

    async loadBoundaries(fetcher) {
      const status = get().boundariesLoad.status;
      if (status === "loading" || status === "ready") return;
      set({ boundariesLoad: { status: "loading" } });
      try {
        const boundaries = await fetchBoundaries(fetcher);
        set({ boundaries, boundariesLoad: { status: "ready" } });
      } catch (e) {
        set({ boundariesLoad: { status: "error", error: toAppError(e) } });
      }
    },

    setHorizon: (horizon) => set({ horizon }),
    setScenario: (scenario) => set({ scenario }),
    setEvent: (event) =>
      set({ event, mode: event === null ? "chronic" : "event" }),
    setAssumptions: (assumptions) => set({ assumptions }),
    resetAssumptions: () => set({ assumptions: DEFAULT_ENGINE_ASSUMPTIONS }),

    setUpload: (upload) => {
      runId++;
      set({ upload, results: { status: "idle" } });
    },
    clearUpload: () => {
      runId++;
      set({ upload: null, results: { status: "idle" } });
    },

    engineInput(computedAt) {
      const s = get();
      const portfolio = s.upload ?? s.demo;
      if (!s.hazard || !portfolio) return null;
      // At baseline the engine reads observed climatology whatever the scenario (§2).
      const scenario = s.scenario;
      return {
        hazard: s.hazard,
        loans: portfolio.loans,
        policies: portfolio.policies,
        assumptions: s.assumptions,
        context:
          s.mode === "event" && s.event
            ? { mode: "event", horizon: s.horizon, scenario, event: s.event }
            : { mode: "chronic", horizon: s.horizon, scenario },
        meta: { dataVersion: DATA_FILES.version, computedAt },
      };
    },

    async runEngine(engine, computedAt = new Date().toISOString()) {
      const input = get().engineInput(computedAt);
      if (!input) return;
      const id = ++runId;
      set({
        results: { status: "running", previous: previousOutput(get().results) },
      });
      try {
        const output = await engine.run(input);
        if (id === runId) set({ results: { status: "ready", output } });
      } catch (e) {
        if (id === runId) {
          set({
            results: {
              status: "error",
              error: toAppError(e),
              previous: previousOutput(get().results),
            },
          });
        }
      }
    },
  }));
}

export type AppStoreApi = ReturnType<typeof createAppStore>;

/** "Your data" while an upload is held, else demo (RULES §7: shown on every page). */
export const selectDataMode = (s: AppState): DataMode =>
  s.upload ? "your-data" : "demo";

/** True when any coefficient differs from METHODOLOGY.md (badge on every page and export). */
export const selectCustomAssumptions = (s: AppState): boolean =>
  isCustomAssumptions(s.assumptions);

/** Engine output the pages show (see `previousOutput`). */
export const selectOutput = (s: AppState): EngineOutput | null =>
  previousOutput(s.results);
