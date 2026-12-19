// @vitest-environment node
/**
 * V-08, parsing part (TESTING.md §4, ROADMAP 3.6): a 100k-row loan CSV built from the demo
 * book is read, mapped and validated in < 3 s by the upload session the worker runs.
 * Scoring the same size is covered by `engine.perf.test.ts`. Runs in `pnpm test:perf` only
 * (ADR-078): one warm-up, then the median of 3 runs, each on a fresh upload session.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createUploadSession } from "@/data/upload";
import { medianTime } from "@/setup/median-timing";

const ROWS = 100_000;
const BUDGET_MS = 3_000;

let csv: ArrayBuffer;
let districts: {
  district_code: string;
  district_name: string;
  state_name: string;
}[];

beforeAll(() => {
  const dir = join(process.cwd(), "public/data");
  const loans = readFileSync(join(dir, "synthetic/loans.v0.1.csv"), "utf8")
    .trim()
    .split("\n");
  const [header, ...rows] = loans;
  const out = [header];
  for (let i = 0; out.length <= ROWS; i++) {
    const row = rows[i % rows.length]!;
    // Unique loan_id per copy.
    out.push(row.replace(/^[^,]*/, `U${i}`));
  }
  csv = new TextEncoder().encode(out.join("\n")).buffer as ArrayBuffer;
  const hazard = JSON.parse(
    readFileSync(join(dir, "hazard_scores.v0.1.json"), "utf8"),
  ) as { districts: typeof districts };
  districts = hazard.districts.map(
    ({ district_code, district_name, state_name }) => ({
      district_code,
      district_name,
      state_name,
    }),
  );
}, 60_000);

describe("V-08 upload parsing budget", () => {
  it(`reads and validates ${ROWS.toLocaleString("en")} rows in < ${BUDGET_MS} ms`, async () => {
    const readAndValidate = async () => {
      const session = createUploadSession(districts);
      const loaded = await session.load("big.csv", csv);
      if (!loaded.ok) throw new Error(loaded.message);
      const result = session.validate("loans", loaded.mapping!);
      expect(result).toMatchObject({
        ok: true,
        report: { rowCount: ROWS, acceptedCount: ROWS, rejectedCount: 0 },
      });
    };
    const ms = await medianTime(readAndValidate);
    console.log(`upload read + validate ${ROWS} rows: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(BUDGET_MS);
  }, 60_000);
});
