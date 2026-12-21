/**
 * App state (ROADMAP 3.1, ADR-046): static data, the active portfolio, the view context
 * (horizon, scenario, chronic or event), assumptions and engine results.
 *
 * A vanilla Zustand store made per provider (`createAppStore`), so tests and server
 * renders never share state. Portfolio data lives in memory only: nothing here writes
 * to localStorage, sessionStorage or IndexedDB (SECURITY.md §1, PRD M2).
 */
import { createStore } from "zustand/vanilla";
import {
  BACKTEST_PRESETS,
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_FIELDS,
  DATA_FILES,
  EVENT_COMPARE,
} from "@/config";
import type {
  BacktestPreset,
  BusinessCaseField,
  Horizon,
  Scenario,
} from "@/config";
import {
  DataLoadError,
  loadBoundaries as fetchBoundaries,
  loadBacktestFiles,
  loadStartupData,
} from "@/data/loaders";
import type {
  DistrictShapes,
  Fetcher,
  Portfolio,
  StartupData,
} from "@/data/loaders";
import type {
  DistrictHazard,
  DpdRow,
  HazardDailyEventsFile,
  Manifest,
} from "@/data/schemas";
import { DEFAULT_STRESS_SETTINGS } from "@/engine/backtest";
import type {
  BacktestRecall,
  BusinessCaseCase,
  BusinessCaseLever,
} from "@/engine/business-case";
import type { StressSettings } from "@/engine/backtest";
import type { EventSpec } from "@/engine/hazard";
import { sameEvent } from "@/lib/event";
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
/** An event saved for comparison (4.4): settings only, never results or portfolio rows. */
export type SavedEvent = EventSpec & { id: string; name: string };
export type SaveEventResult = "saved" | "duplicate" | "full";

/** Backtest Lab inputs (4.5.5): dated event windows and the demo DPD history, loaded on demand. */
export type BacktestData = {
  events: HazardDailyEventsFile;
  dpd: DpdRow[];
};

/**
 * The user's own DPD history for the Backtest Lab (4.5.5b, ADR-067): accepted rows, held in
 * memory in this tab only; never sent, never written to browser storage.
 */
export type UploadedDpd = {
  rows: DpdRow[];
  fileName: string;
  months: number;
  evaluatedMonths: number;
};

/** The Lab's choices (PRD M12); kept in the store so the slide page reruns the same backtest. */
export type BacktestSettings = {
  presetId: BacktestPreset["id"];
  stress: StressSettings;
};

export const DEFAULT_BACKTEST_SETTINGS: BacktestSettings = {
  presetId: BACKTEST_PRESETS[0]!.id,
  stress: DEFAULT_STRESS_SETTINGS,
};

/** Business Case page inputs (4.5.7, ADR-069): rupees, decimal rates and counts; memory only. */
export type BusinessCaseSettings = {
  case: BusinessCaseCase;
  levers: Record<BusinessCaseLever, boolean>;
  values: Record<BusinessCaseField, number>;
  /** "Use the Backtest Lab's measured hit rate" (PRD M13); off by default. */
  useBacktestRecall: boolean;
};

export const DEFAULT_BUSINESS_CASE_SETTINGS: BusinessCaseSettings = {
  case: "base",
  levers: { ...BUSINESS_CASE_DEFAULTS.leversEnabled },
  values: Object.fromEntries(
    Object.entries(BUSINESS_CASE_FIELDS).map(([k, f]) => [k, f.default]),
  ) as Record<BusinessCaseField, number>,
  useBacktestRecall: false,
};

/** The Lab's last early-warning hit rate (PO 2026-12-18): read by the Business Case link. */
export type LabRecall = BacktestRecall & { eventLabel: string };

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
  /** Backtest Lab data (≈ 4 MB), loaded only by the Lab. */
  backtestData: BacktestData | null;
  backtestLoad: LoadState;
  backtestSettings: BacktestSettings;
  /** The user's DPD history; replaces the demo one in the Lab while held. */
  backtestUpload: UploadedDpd | null;
  /** Set when a Lab run finishes; cleared when the DPD history changes. */
  labRecall: LabRecall | null;
  businessCase: BusinessCaseSettings;

  horizon: Horizon;
  scenario: Scenario;
  mode: CalcMode;
  /** The event in use; `name` is for display only (header chip), the engine ignores it. */
  event: ActiveEvent | null;
  assumptions: EngineAssumptions;
  /** Events saved for comparison, in memory only (4.4, ADR-059); at most EVENT_COMPARE.maxSaved. */
  savedEvents: SavedEvent[];
  /**
   * A question typed in the header's Ask box, handed to Ask Sanket in memory (never a URL or
   * storage, SECURITY §2). Ask Sanket takes it once and clears it; nothing is sent until the
   * user presses Ask there.
   */
  askDraft: string;

  results: ResultsState;
};

export type AppActions = {
  /** `load` defaults to the main-thread loader; the app passes the worker one (4.6). */
  loadData(
    fetcher?: Fetcher,
    load?: (fetcher?: Fetcher) => Promise<StartupData>,
  ): Promise<void>;
  /** Loads the boundaries once; does nothing while loading or once loaded. */
  loadBoundaries(fetcher?: Fetcher): Promise<void>;
  /** Loads the event windows and demo DPD history once (Backtest Lab). */
  loadBacktestData(
    fetcher?: Fetcher,
    load?: (fetcher?: Fetcher) => Promise<BacktestData>,
  ): Promise<void>;
  setBacktestSettings(settings: BacktestSettings): void;
  setBacktestUpload(upload: UploadedDpd): void;
  /** Drops the user's DPD history; the Lab goes back to the demo one. */
  clearBacktestUpload(): void;
  setLabRecall(recall: LabRecall): void;
  setAskDraft(question: string): void;
  setBusinessCase(settings: BusinessCaseSettings): void;
  resetBusinessCase(): void;
  setHorizon(horizon: Horizon): void;
  setScenario(scenario: Scenario): void;
  /** An event switches to event mode; null goes back to chronic. */
  setEvent(event: ActiveEvent | null): void;
  setAssumptions(assumptions: EngineAssumptions): void;
  resetAssumptions(): void;
  setUpload(upload: UploadedPortfolio): void;
  /** "Clear my data": drops the portfolio and DPD uploads (and their results); back to the demo. */
  clearUpload(): void;
  /** Saves an event for comparison; refuses the same event twice or more than the maximum. */
  saveEvent(event: EventSpec & { name: string }): SaveEventResult;
  removeSavedEvent(id: string): void;
  /** Builds the engine input from the state, or null while data is missing. */
  engineInput(computedAt: string): EngineInput | null;
  /** The same input in event mode for `event` (comparison runs), or null while data is missing. */
  eventInput(event: EventSpec, computedAt: string): EngineInput | null;
  /** The same input in chronic mode, whatever the current mode (board summary), or null. */
  chronicInput(computedAt: string): EngineInput | null;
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
  backtestData: null,
  backtestLoad: { status: "idle" },
  backtestSettings: DEFAULT_BACKTEST_SETTINGS,
  backtestUpload: null,
  labRecall: null,
  businessCase: DEFAULT_BUSINESS_CASE_SETTINGS,
  horizon: "baseline",
  scenario: "delayed",
  mode: "chronic",
  event: null,
  assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
  savedEvents: [],
  askDraft: "",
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
  let savedId = 0;
  return createStore<AppStore>()((set, get) => ({
    ...INITIAL_STATE,
    ...initial,

    async loadData(fetcher, load = loadStartupData) {
      set({ load: { status: "loading" } });
      try {
        const { manifest, hazard, demo } = await load(fetcher);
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

    async loadBacktestData(fetcher, load = loadBacktestFiles) {
      const status = get().backtestLoad.status;
      if (status === "loading" || status === "ready") return;
      set({ backtestLoad: { status: "loading" } });
      try {
        const { events, dpd } = await load(fetcher);
        set({
          backtestData: { events, dpd },
          backtestLoad: { status: "ready" },
        });
      } catch (e) {
        set({ backtestLoad: { status: "error", error: toAppError(e) } });
      }
    },
    setBacktestSettings: (backtestSettings) => set({ backtestSettings }),
    setBacktestUpload: (backtestUpload) =>
      set({ backtestUpload, labRecall: null }),
    clearBacktestUpload: () => set({ backtestUpload: null, labRecall: null }),
    setLabRecall: (labRecall) => set({ labRecall }),
    setAskDraft: (askDraft) => set({ askDraft }),
    setBusinessCase: (businessCase) => set({ businessCase }),
    resetBusinessCase: () =>
      set({ businessCase: DEFAULT_BUSINESS_CASE_SETTINGS }),

    setHorizon: (horizon) => set({ horizon }),
    setScenario: (scenario) => set({ scenario }),
    setEvent: (event) =>
      set({ event, mode: event === null ? "chronic" : "event" }),
    setAssumptions: (assumptions) => set({ assumptions }),
    resetAssumptions: () => set({ assumptions: DEFAULT_ENGINE_ASSUMPTIONS }),

    saveEvent(event) {
      const saved = get().savedEvents;
      if (saved.some((e) => sameEvent(e, event))) return "duplicate";
      if (saved.length >= EVENT_COMPARE.maxSaved) return "full";
      const entry: SavedEvent = {
        id: `event-${++savedId}`,
        name: event.name,
        peril: event.peril,
        intensity: event.intensity,
        footprint: [...event.footprint],
      };
      set({ savedEvents: [...saved, entry] });
      return "saved";
    },
    removeSavedEvent: (id) =>
      set({ savedEvents: get().savedEvents.filter((e) => e.id !== id) }),

    setUpload: (upload) => {
      runId++;
      set({ upload, results: { status: "idle" } });
    },
    clearUpload: () => {
      runId++;
      set({
        upload: null,
        backtestUpload: null,
        labRecall: null,
        results: { status: "idle" },
      });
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

    eventInput(event, computedAt) {
      const base = get().engineInput(computedAt);
      if (!base) return null;
      const { peril, intensity, footprint } = event;
      return {
        ...base,
        context: {
          mode: "event",
          horizon: base.context.horizon,
          scenario: base.context.scenario,
          event: { peril, intensity, footprint },
        },
      };
    },

    chronicInput(computedAt) {
      const base = get().engineInput(computedAt);
      if (!base) return null;
      const { horizon, scenario } = base.context;
      return { ...base, context: { mode: "chronic", horizon, scenario } };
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

/** The Backtest Lab's own label (4.5.5b, PO): your DPD history, or the demo one. */
export const selectBacktestDataMode = (s: AppState): DataMode =>
  s.backtestUpload ? "your-data" : "demo";

/** True when any coefficient differs from METHODOLOGY.md (badge on every page and export). */
export const selectCustomAssumptions = (s: AppState): boolean =>
  isCustomAssumptions(s.assumptions);

/** Engine output the pages show (see `previousOutput`). */
export const selectOutput = (s: AppState): EngineOutput | null =>
  previousOutput(s.results);
