// @vitest-environment node
/**
 * Engine worker over Comlink (ROADMAP 2.9). A real Comlink round trip over a Node
 * MessageChannel: the same structured clone a browser Worker uses, without a bundler.
 */
import { MessageChannel } from "node:worker_threads";
import type { MessagePort } from "node:worker_threads";
import { expose, releaseProxy } from "comlink";
import type { Endpoint } from "comlink";
import { afterEach, describe, expect, it, vi } from "vitest";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine/index";
import type { EngineInput } from "@/engine/index";
import { runBacktest } from "@/engine/backtest";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine/index";
import { backtestInputs } from "@/lib/backtest-lab";
import { backtestFixture } from "@/lib/__tests__/backtest-fixture";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DATA_FILES } from "@/config";
import {
  DataLoadError,
  loadBacktestFiles,
  loadStartupData,
} from "@/data/loaders";
import { engineApi, settle, unsettle } from "@/workers/engine-api";
import { wrapEngine } from "@/workers/engine-client";
import type { EngineRemote } from "@/workers/engine-client";

const open: { engine: EngineRemote; ports: MessagePort[] }[] = [];

/** Main thread on port1, "worker" on port2, as in the browser. */
function connect(): EngineRemote {
  const { port1, port2 } = new MessageChannel();
  expose(engineApi, port2 as unknown as Endpoint);
  const engine = wrapEngine(port1 as unknown as Endpoint);
  open.push({ engine, ports: [port1, port2] });
  return engine;
}

afterEach(() => {
  for (const { engine, ports } of open.splice(0)) {
    engine[releaseProxy]();
    for (const p of ports) p.close();
  }
});

const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };

const input = (over: Partial<EngineInput> = {}): EngineInput => ({
  hazard: [
    districtHazard("101", { heat: 80, rain: 55, cyclone: 30 }),
    districtHazard("102", { heat: 20, rain: null, cyclone: 90 }),
  ],
  loans: [
    loan({ district_code: "101" }),
    loan({ loan_id: "L2", district_code: "102", segment: "HFC_HOME" }),
    loan({ loan_id: "L3", district_code: "999" }),
  ],
  policies: [policy({ district_code: "102" })],
  context: { mode: "chronic", horizon: "2050", scenario: "hothouse" },
  meta: META,
  ...over,
});

describe("engine worker (Comlink)", () => {
  it("runs a backtest (4.5.5) with the same result as runBacktest, after structured clone", async () => {
    const engine = connect();
    const { data, hazard } = backtestFixture();
    const inputs = backtestInputs(data, hazard, DEFAULT_ENGINE_ASSUMPTIONS, {
      presetId: "heat_2024",
      stress: {
        thresholdPp: 1.5,
        windowStartMonth: 1,
        windowEndMonth: 3,
        exposureShare: 0.05,
      },
    });
    for (const method of ["chronic", "acute"] as const) {
      expect(await engine.backtest(inputs[method])).toStrictEqual(
        runBacktest(inputs[method]),
      );
    }
  });

  it("returns the same output as runEngine on the main thread, after structured clone both ways", async () => {
    const engine = connect();
    const data = input();
    const out = await engine.run(data);
    expect(out).toStrictEqual(runEngine(data));
    expect(out.excluded.rows).toBe(1);
    expect(out.explain["101"]!.length).toBeGreaterThan(0);
  });

  it("runs event mode and keeps the input untouched", async () => {
    const engine = connect();
    const data = input({
      context: {
        mode: "event",
        horizon: "baseline",
        scenario: "orderly",
        event: { peril: "cyclone", intensity: 85, footprint: ["102"] },
      },
    });
    const copy = structuredClone(data);
    const out = await engine.run(data);
    expect(out).toStrictEqual(runEngine(copy));
    expect(data).toStrictEqual(copy);
    expect(out.meta.mode).toBe("event");
  });

  it("passes engine errors back as a rejected promise with the message", async () => {
    const engine = connect();
    const bad = input({
      context: { mode: "event", horizon: "baseline", scenario: "orderly" },
    });
    await expect(engine.run(bad)).rejects.toThrow(/event/i);
  });

  it("serves several calls on one worker", async () => {
    const engine = connect();
    const outs = await Promise.all([
      engine.run(input()),
      engine.run(input({ policies: [] })),
    ]);
    expect(outs[0]!.group.rows).toBe(3);
    expect(outs[1]!.group.rows).toBe(2);
  });
});

describe("engine.worker.ts", () => {
  it("exposes the engine API", async () => {
    vi.resetModules();
    const expose = vi.fn();
    vi.doMock("comlink", () => ({ expose }));
    const { engineApi: api } = await import("@/workers/engine-api");
    await import("@/workers/engine.worker");
    expect(expose).toHaveBeenCalledWith(api);
    vi.doUnmock("comlink");
  });
});

describe("createEngineWorker", () => {
  it("starts a module worker on engine.worker.ts and terminates it", async () => {
    const made: { url: URL; options: WorkerOptions; terminated: boolean }[] =
      [];
    class FakeWorker {
      terminated = false;
      constructor(url: URL, options: WorkerOptions) {
        made.push(Object.assign(this, { url, options }));
      }
      addEventListener() {}
      removeEventListener() {}
      postMessage() {}
      terminate() {
        this.terminated = true;
      }
    }
    vi.stubGlobal("Worker", FakeWorker);
    try {
      const { createEngineWorker } = await import("@/workers/engine-client");
      const { engine, terminate } = createEngineWorker();
      expect(made).toHaveLength(1);
      expect(made[0]!.url.pathname).toMatch(/engine\.worker\.ts$/);
      expect(made[0]!.options.type).toBe("module");
      expect(typeof engine.run).toBe("function");
      terminate();
      expect(made[0]!.terminated).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const publicDir = path.resolve(import.meta.dirname, "../../../public");

/** Rows kept from each CSV: the round trip is under test here, not parsing 70,000 rows (loaders tests). */
const CSV_ROWS = 500;

/**
 * `fetch` for the worker's same-origin paths, served from public/; CSVs cut to their header and
 * first CSV_ROWS rows, so this test stays light next to the timing budgets (V-08). `status`
 * overrides per file.
 */
function stubFetch(status: Record<string, number> = {}) {
  vi.stubGlobal("fetch", async (url: string) => {
    if (status[url]) return new Response("", { status: status[url] });
    const text = await readFile(path.join(publicDir, url), "utf8");
    if (!url.endsWith(".csv")) return new Response(text);
    const lines = text.split("\n");
    return new Response(lines.slice(0, CSV_ROWS + 1).join("\n"));
  });
}

describe("data loads in the worker (4.6, ADR-073)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads the start-up data off the main thread, equal to the main-thread loader", async () => {
    stubFetch();
    const engine = connect();
    const settled = await engine.loadStartup();
    expect(settled.ok).toBe(true);
    const data = unsettle(settled);
    expect(data.demo.loans).toHaveLength(CSV_ROWS);
    expect(data).toStrictEqual(await loadStartupData());
  }, 30_000);

  it("loads the Backtest Lab files, equal to the main-thread loader", async () => {
    stubFetch();
    const engine = connect();
    expect(unsettle(await engine.loadBacktest())).toStrictEqual(
      await loadBacktestFiles(),
    );
  }, 30_000);

  it("a load error comes back as the same DataLoadError (kind, file, message)", async () => {
    stubFetch({ [DATA_FILES.demoPolicies]: 503 });
    const engine = connect();
    const settled = await engine.loadStartup();
    expect(settled.ok).toBe(false);
    let direct: unknown;
    await loadStartupData().catch((e) => (direct = e));
    let hopped: unknown;
    try {
      unsettle(settled);
    } catch (e) {
      hopped = e;
    }
    expect(hopped).toBeInstanceOf(DataLoadError);
    expect(hopped).toMatchObject({
      kind: "network",
      file: DATA_FILES.demoPolicies,
      message: (direct as Error).message,
    });
  });

  it("any other error keeps its name and message", async () => {
    const settled = await settle(Promise.reject(new TypeError("boom")));
    expect(() => unsettle(settled)).toThrow("boom");
    try {
      unsettle(settled);
    } catch (e) {
      expect(e).toMatchObject({ name: "TypeError", message: "boom" });
    }
    const odd = await settle(Promise.reject("plain"));
    expect(() => unsettle(odd)).toThrow("plain");
  });
});
