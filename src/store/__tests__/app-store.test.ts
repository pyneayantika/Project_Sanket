/**
 * App store (ROADMAP 3.1): loading, view context, assumptions, uploads, engine runs.
 * jsdom environment so the browser storage APIs exist and can be watched.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DATA_FILES, METHODOLOGY_VERSION } from "@/config";
import { DataLoadError, loadStartupData } from "@/data/loaders";
import type { Fetcher } from "@/data/loaders";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";
import {
  createAppStore,
  selectCustomAssumptions,
  selectDataMode,
} from "@/store/app-store";
import type { AppState, EngineRunner } from "@/store/app-store";
import { engineApi } from "@/workers/engine-api";

const publicDir = path.resolve(import.meta.dirname, "../../../public");
const diskFetcher =
  (override: Record<string, string> = {}): Fetcher =>
  async (url) =>
    new Response(
      override[url] ?? readFileSync(path.join(publicDir, url), "utf-8"),
    );

const HAZARD = [
  districtHazard(
    "101",
    { heat: 50, rain: 60, cyclone: 10 },
    { heat: 80, rain: 75, cyclone: 30 },
  ),
];
const DEMO = {
  loans: [loan({ district_code: "101" })],
  policies: [policy({ district_code: "101" })],
};
const ready = (over: Partial<AppState> = {}) =>
  createAppStore({
    load: { status: "ready" },
    hazard: HAZARD,
    demo: DEMO,
    ...over,
  });
const AT = "2026-12-17T00:00:00Z";

/** An engine whose runs finish when the test says. */
function manualEngine() {
  const pending: {
    input: EngineInput;
    resolve: (o: EngineOutput) => void;
    reject: (e: Error) => void;
  }[] = [];
  const engine: EngineRunner = {
    run: (input) =>
      new Promise((resolve, reject) =>
        pending.push({ input, resolve, reject }),
      ),
  };
  return { engine, pending };
}

afterEach(() => vi.restoreAllMocks());

describe("initial state", () => {
  it("demo data, chronic baseline, default assumptions, nothing loaded", () => {
    const s = createAppStore().getState();
    expect(selectDataMode(s)).toBe("demo");
    expect(selectCustomAssumptions(s)).toBe(false);
    expect(s.assumptions).toBe(DEFAULT_ENGINE_ASSUMPTIONS);
    expect(s).toMatchObject({
      load: { status: "idle" },
      horizon: "baseline",
      scenario: "delayed",
      mode: "chronic",
      event: null,
      results: { status: "idle" },
    });
    expect(s.engineInput(AT)).toBeNull();
  });

  it("running before the data has loaded does nothing", async () => {
    const store = createAppStore();
    const engine = { run: vi.fn() };
    await store.getState().runEngine(engine, AT);
    expect(engine.run).not.toHaveBeenCalled();
    expect(store.getState().results.status).toBe("idle");
  });
});

describe("loadData", () => {
  it("loads the committed files, then scores the demo portfolio", async () => {
    const store = createAppStore();
    const loading = store.getState().loadData(diskFetcher());
    expect(store.getState().load.status).toBe("loading");
    await loading;
    const s = store.getState();
    expect(s.load.status).toBe("ready");
    expect(s.manifest?.methodology_version).toBe(METHODOLOGY_VERSION);
    expect(s.hazard!.length).toBeGreaterThan(700);

    await store.getState().runEngine(engineApi, AT);
    const results = store.getState().results;
    expect(results.status).toBe("ready");
    if (results.status !== "ready") return;
    expect(results.output.group.rows).toBe(
      s.demo!.loans.length + s.demo!.policies.length,
    );
    expect(results.output.excluded.rows).toBe(0);
    expect(results.output.meta).toMatchObject({
      dataVersion: DATA_FILES.version,
      methodologyVersion: METHODOLOGY_VERSION,
      computedAt: AT,
      customAssumptions: false,
    });
  });

  it("a version mismatch leaves an error the banner can show, and no data", async () => {
    const manifest = readFileSync(
      path.join(publicDir, DATA_FILES.manifest),
      "utf-8",
    ).replace(
      `"methodology_version": "${METHODOLOGY_VERSION}"`,
      '"methodology_version": "v0.1"',
    );
    const store = createAppStore();
    await store
      .getState()
      .loadData(diskFetcher({ [DATA_FILES.manifest]: manifest }));
    const s = store.getState();
    expect(s.load).toMatchObject({
      status: "error",
      error: { kind: "version", file: DATA_FILES.manifest },
    });
    expect(s.hazard).toBeNull();
    expect(s.engineInput(AT)).toBeNull();
  });

  it("uses the loader it is given (the app's worker loader, 4.6), errors included", async () => {
    const store = createAppStore();
    const real = await loadStartupData(diskFetcher());
    const load = vi.fn(async () => real);
    await store.getState().loadData(undefined, load);
    expect(load).toHaveBeenCalledWith(undefined);
    expect(store.getState().hazard).toBe(real.hazard);
    expect(store.getState().load.status).toBe("ready");

    const failing = createAppStore();
    await failing.getState().loadData(undefined, async () => {
      throw new DataLoadError("invalid", DATA_FILES.demoLoans, "row 3: bad");
    });
    expect(failing.getState().load).toMatchObject({
      status: "error",
      error: { kind: "invalid", file: DATA_FILES.demoLoans },
    });
  });

  it("a failed request is a network error", async () => {
    const store = createAppStore();
    await store.getState().loadData(() => Promise.reject(new Error("down")));
    expect(store.getState().load).toMatchObject({
      status: "error",
      error: { kind: "network" },
    });
  });
});

describe("engine input from the state", () => {
  it("carries horizon, scenario, assumptions and the data version", () => {
    const store = ready();
    store.getState().setHorizon("2050");
    store.getState().setScenario("hothouse");
    const input = store.getState().engineInput(AT)!;
    expect(input.context).toEqual({
      mode: "chronic",
      horizon: "2050",
      scenario: "hothouse",
    });
    expect(input.assumptions).toBe(DEFAULT_ENGINE_ASSUMPTIONS);
    expect(input.loans).toBe(DEMO.loans);
    expect(input.meta).toEqual({
      dataVersion: DATA_FILES.version,
      computedAt: AT,
    });
  });

  it("an event switches to event mode; clearing it goes back to chronic", () => {
    const store = ready();
    const event = {
      peril: "cyclone" as const,
      intensity: 85,
      footprint: ["101"],
    };
    store.getState().setEvent(event);
    expect(store.getState().mode).toBe("event");
    expect(store.getState().engineInput(AT)!.context).toMatchObject({
      mode: "event",
      event,
    });
    store.getState().setEvent(null);
    expect(store.getState().mode).toBe("chronic");
    expect(store.getState().engineInput(AT)!.context).not.toHaveProperty(
      "event",
    );
  });

  it("custom assumptions show in the selector and reset to the defaults", () => {
    const store = ready();
    const custom = structuredClone(DEFAULT_ENGINE_ASSUMPTIONS);
    custom.credit.caps.pdCap = 0.9;
    store.getState().setAssumptions(custom);
    expect(selectCustomAssumptions(store.getState())).toBe(true);
    expect(store.getState().engineInput(AT)!.assumptions).toBe(custom);
    store.getState().resetAssumptions();
    expect(selectCustomAssumptions(store.getState())).toBe(false);
  });
});

describe("saved events (4.4)", () => {
  const ev = (intensity: number, footprint = ["101"]) => ({
    name: `Cyclone ${intensity}`,
    peril: "cyclone" as const,
    intensity,
    footprint,
  });

  it("saves up to the maximum, refuses duplicates and removes by id", () => {
    const store = ready();
    const s = () => store.getState();
    expect(s().savedEvents).toEqual([]);
    expect(s().saveEvent(ev(80))).toBe("saved");
    expect(s().saveEvent({ ...ev(80), name: "Other name" })).toBe("duplicate");
    expect(s().saveEvent(ev(85))).toBe("saved");
    expect(s().saveEvent(ev(90))).toBe("saved");
    expect(s().saveEvent(ev(95))).toBe("full");
    expect(s().savedEvents.map((e) => e.name)).toEqual([
      "Cyclone 80",
      "Cyclone 85",
      "Cyclone 90",
    ]);
    const ids = s().savedEvents.map((e) => e.id);
    expect(new Set(ids).size).toBe(3);
    s().removeSavedEvent(ids[1]!);
    expect(s().savedEvents.map((e) => e.name)).toEqual([
      "Cyclone 80",
      "Cyclone 90",
    ]);
    expect(s().saveEvent(ev(95))).toBe("saved");
  });

  it("keeps a copy of the footprint, and only the event settings", () => {
    const store = ready();
    const footprint = ["101"];
    store.getState().saveEvent(ev(80, footprint));
    footprint.push("999");
    const [saved] = store.getState().savedEvents;
    expect(saved!.footprint).toEqual(["101"]);
    expect(Object.keys(saved!).sort()).toEqual([
      "footprint",
      "id",
      "intensity",
      "name",
      "peril",
    ]);
  });

  it("eventInput: the current input in event mode for the given event", () => {
    const store = ready();
    store.getState().setHorizon("2050");
    store.getState().setScenario("hothouse");
    const input = store.getState().eventInput(ev(80), AT)!;
    expect(input.context).toEqual({
      mode: "event",
      horizon: "2050",
      scenario: "hothouse",
      event: { peril: "cyclone", intensity: 80, footprint: ["101"] },
    });
    expect(input.loans).toBe(DEMO.loans);
    expect(store.getState().mode).toBe("chronic");
    expect(createAppStore().getState().eventInput(ev(80), AT)).toBeNull();
  });

  it("chronicInput: the current input in chronic mode, even while an event runs", () => {
    const store = ready();
    store.getState().setEvent(ev(80));
    expect(store.getState().chronicInput(AT)!.context).toEqual({
      mode: "chronic",
      horizon: "baseline",
      scenario: "delayed",
    });
    expect(createAppStore().getState().chronicInput(AT)).toBeNull();
  });
});

describe("uploads and Clear my data", () => {
  const upload = {
    fileName: "my-book.csv",
    loans: [loan({ loan_id: "U1", district_code: "101", ead_inr: 5e6 })],
    policies: [],
  };

  it("an upload switches to your-data and is what the engine scores", async () => {
    const store = ready();
    store.getState().setUpload(upload);
    expect(selectDataMode(store.getState())).toBe("your-data");
    expect(store.getState().engineInput(AT)!.loans).toBe(upload.loans);
    await store.getState().runEngine(engineApi, AT);
    const r = store.getState().results;
    expect(r.status === "ready" && r.output.group.exposure).toBe(5e6);
  });

  it("clearing drops the upload and its results and returns to the demo", async () => {
    const store = ready();
    store.getState().setUpload(upload);
    await store.getState().runEngine(engineApi, AT);
    store.getState().clearUpload();
    const s = store.getState();
    expect(s.upload).toBeNull();
    expect(s.results).toEqual({ status: "idle" });
    expect(selectDataMode(s)).toBe("demo");
    expect(s.engineInput(AT)!.loans).toBe(DEMO.loans);
  });

  it("a run on the upload that finishes after Clear is dropped", async () => {
    const store = ready();
    const { engine, pending } = manualEngine();
    store.getState().setUpload(upload);
    const run = store.getState().runEngine(engine, AT);
    store.getState().clearUpload();
    pending[0]!.resolve(runEngine(pending[0]!.input));
    await run;
    expect(store.getState().results).toEqual({ status: "idle" });
  });

  it("never writes to browser storage", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const store = createAppStore();
    await store.getState().loadData(diskFetcher());
    store.getState().setUpload(upload);
    await store.getState().runEngine(engineApi, AT);
    store.getState().clearUpload();
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe("runEngine", () => {
  it("keeps the previous output while running, then replaces it", async () => {
    const store = ready();
    await store.getState().runEngine(engineApi, AT);
    const first = store.getState().results;
    const { engine, pending } = manualEngine();
    store.getState().setHorizon("2050");
    const run = store.getState().runEngine(engine, AT);
    expect(store.getState().results).toEqual({
      status: "running",
      previous: first.status === "ready" ? first.output : null,
    });
    pending[0]!.resolve(runEngine(pending[0]!.input));
    await run;
    const r = store.getState().results;
    expect(r.status === "ready" && r.output.meta.horizon).toBe("2050");
  });

  it("when runs overlap, only the latest result is kept", async () => {
    const store = ready();
    const { engine, pending } = manualEngine();
    const a = store.getState().runEngine(engine, AT);
    store.getState().setHorizon("2030");
    const b = store.getState().runEngine(engine, AT);
    pending[1]!.resolve(runEngine(pending[1]!.input));
    await b;
    pending[0]!.resolve(runEngine(pending[0]!.input));
    await a;
    const r = store.getState().results;
    expect(r.status === "ready" && r.output.meta.horizon).toBe("2030");
  });

  it("an engine error is kept with the last good output", async () => {
    const store = ready();
    await store.getState().runEngine(engineApi, AT);
    const good = store.getState().results;
    const failing: EngineRunner = {
      run: () => Promise.reject(new RangeError("bad input")),
    };
    await store.getState().runEngine(failing, AT);
    expect(store.getState().results).toEqual({
      status: "error",
      error: { kind: "RangeError", message: "bad input" },
      previous: good.status === "ready" ? good.output : null,
    });
  });
});

describe("loadBoundaries", () => {
  it("loads the boundaries once and keeps them", async () => {
    const store = createAppStore();
    const calls: string[] = [];
    const inner = diskFetcher();
    const fetcher: Fetcher = (url) => {
      calls.push(url);
      return inner(url);
    };
    const first = store.getState().loadBoundaries(fetcher);
    const second = store.getState().loadBoundaries(fetcher); // while loading
    await Promise.all([first, second]);
    await store.getState().loadBoundaries(fetcher); // once loaded
    expect(calls).toEqual([DATA_FILES.boundaries]);
    expect(store.getState().boundariesLoad.status).toBe("ready");
    expect(store.getState().boundaries!.features).toHaveLength(775);
  });

  it("reports a failure and can try again", async () => {
    const store = createAppStore();
    await store
      .getState()
      .loadBoundaries(() => Promise.reject(new Error("down")));
    expect(store.getState().boundariesLoad).toMatchObject({
      status: "error",
      error: { kind: "network" },
    });
    await store.getState().loadBoundaries(diskFetcher());
    expect(store.getState().boundariesLoad.status).toBe("ready");
  });
});
