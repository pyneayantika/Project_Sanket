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
import { engineApi } from "@/workers/engine-api";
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
