/**
 * Node-only loader for the committed hazard file and synthetic demo portfolio, shared by
 * the integration test and the 2.9 benchmark. Reads committed files only; no network.
 * CSVs go through the app's own loaders (`src/data/loaders.ts`), read from disk.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { DATA_FILES } from "@/config";
import { loansFromCsv, policiesFromCsv } from "@/data/loaders";
import { HazardScoresFileSchema } from "@/data/schemas";
import type { DistrictHazard, Loan, Policy } from "@/data/schemas";

const publicDir = path.resolve(import.meta.dirname, "../../../public");
const read = (file: string) =>
  readFileSync(path.join(publicDir, file), "utf-8");

export type DemoData = {
  hazard: DistrictHazard[];
  loans: Loan[];
  policies: Policy[];
};

export function loadDemo(): DemoData {
  return {
    hazard: HazardScoresFileSchema.parse(
      JSON.parse(read(DATA_FILES.hazardScores)),
    ).districts,
    loans: loansFromCsv(read(DATA_FILES.demoLoans)),
    policies: policiesFromCsv(read(DATA_FILES.demoPolicies)),
  };
}

const cycle = <T extends object>(
  rows: T[],
  n: number,
  id: (r: T, copy: number) => T,
): T[] =>
  Array.from({ length: n }, (_, i) =>
    id(rows[i % rows.length]!, Math.floor(i / rows.length)),
  );

/**
 * The demo portfolio grown (or cut) to `rows` rows by repeating it, keeping its
 * loan / policy mix; copies get a `~k` suffix on their IDs so every ID stays unique.
 */
export function scaleDemo(demo: DemoData, rows: number): DemoData {
  const total = demo.loans.length + demo.policies.length;
  const nLoans = Math.round((rows * demo.loans.length) / total);
  return {
    hazard: demo.hazard,
    loans: cycle(demo.loans, nLoans, (r, k) =>
      k === 0 ? r : { ...r, loan_id: `${r.loan_id}~${k}` },
    ),
    policies: cycle(demo.policies, rows - nLoans, (r, k) =>
      k === 0 ? r : { ...r, policy_id: `${r.policy_id}~${k}` },
    ),
  };
}
