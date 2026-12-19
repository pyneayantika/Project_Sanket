// @vitest-environment node
/**
 * Performance budget (ROADMAP 2.9, TESTING V-08 scoring part): 100k rows built from the
 * demo portfolio score in < 3 s, directly and through the Comlink worker round trip
 * (structured clone both ways). Parsing an upload is the 3.6 data layer's part of V-08.
 * Runs in `pnpm test:perf` only (ADR-078): one warm-up, then the median of 3 runs.
 */
import { MessageChannel } from "node:worker_threads";
import { expose, releaseProxy } from "comlink";
import type { Endpoint } from "comlink";
import { beforeAll, describe, expect, it } from "vitest";
import { runEngine } from "@/engine/index";
import type { EngineInput } from "@/engine/index";
import { engineApi } from "@/workers/engine-api";
import { wrapEngine } from "@/workers/engine-client";
import { medianTime } from "@/setup/median-timing";
import { loadDemo, scaleDemo } from "./demo-data";

const ROWS = 100_000;
const BUDGET_MS = 3_000;
const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };

let input: EngineInput;
beforeAll(() => {
  input = {
    ...scaleDemo(loadDemo(), ROWS),
    context: { mode: "chronic", horizon: "2050", scenario: "hothouse" },
    meta: META,
  };
}, 60_000);

describe(`performance: ${ROWS.toLocaleString("en-IN")} rows`, () => {
  it("the scaled demo has 100k rows with unique IDs, all scored", () => {
    expect(input.loans.length + input.policies.length).toBe(ROWS);
    expect(new Set(input.loans.map((l) => l.loan_id)).size).toBe(
      input.loans.length,
    );
    expect(new Set(input.policies.map((p) => p.policy_id)).size).toBe(
      input.policies.length,
    );
    const out = runEngine(input);
    expect(out.group.rows).toBe(ROWS);
    expect(out.excluded.rows).toBe(0);
  });

  it(`runEngine scores them in < ${BUDGET_MS} ms`, async () => {
    const ms = await medianTime(() => runEngine(input));
    console.info(`runEngine, ${ROWS} rows: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(BUDGET_MS);
  }, 60_000);

  it(`the worker round trip (clone in, score, clone out) takes < ${BUDGET_MS} ms`, async () => {
    const { port1, port2 } = new MessageChannel();
    expose(engineApi, port2 as unknown as Endpoint);
    const engine = wrapEngine(port1 as unknown as Endpoint);
    try {
      const ms = await medianTime(() => engine.run(input));
      console.info(`worker round trip, ${ROWS} rows: ${ms.toFixed(0)} ms`);
      expect(ms).toBeLessThan(BUDGET_MS);
    } finally {
      engine[releaseProxy]();
      port1.close();
      port2.close();
    }
  }, 60_000);
});
