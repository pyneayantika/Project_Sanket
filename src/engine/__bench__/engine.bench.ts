// @vitest-environment node
/**
 * `pnpm bench` (Vitest 5 benchmarks run inside tests via the `bench` fixture): scoring speed on the demo portfolio scaled to 10k, 70k (as shipped)
 * and 100k rows, chronic and event mode (ROADMAP 2.9). Numbers only; the pass / fail
 * budget lives in `engine.perf.test.ts`, which runs in CI.
 */
import { test } from "vitest";
import { loadDemo, scaleDemo } from "@/engine/__tests__/demo-data";
import { runEngine } from "@/engine/index";
import type { EngineInput } from "@/engine/index";

const demo = loadDemo();
const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };
const footprint = demo.hazard.slice(0, 40).map((d) => d.district_code);

for (const rows of [10_000, 70_000, 100_000]) {
  const data = scaleDemo(demo, rows);
  const chronic: EngineInput = {
    ...data,
    context: { mode: "chronic", horizon: "2050", scenario: "hothouse" },
    meta: META,
  };
  const event: EngineInput = {
    ...data,
    context: {
      mode: "event",
      horizon: "baseline",
      scenario: "orderly",
      event: { peril: "cyclone", intensity: 85, footprint },
    },
    meta: META,
  };
  test(`runEngine, ${rows} rows`, async ({ bench }) => {
    await bench.compare(
      bench("chronic 2050 hothouse", () => void runEngine(chronic)),
      bench("event (cyclone, 40 districts)", () => void runEngine(event)),
      { iterations: 5, time: 0 },
    );
  }, 120_000);
}
