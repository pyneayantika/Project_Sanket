/**
 * Node-only loader for the committed hazard file and synthetic demo portfolio, shared by
 * the integration test and the 2.9 benchmark. Reads committed files only; no network.
 * A stand-in for the 3.6 data layer, which will parse uploads in the browser.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  HazardScoresFileSchema,
  LoanRowSchema,
  PolicyRowSchema,
} from "@/data/schemas";
import type { DistrictHazard, Loan, Policy } from "@/data/schemas";

const dir = path.resolve(import.meta.dirname, "../../../public/data");

const csv = (name: string) => {
  const [header, ...lines] = readFileSync(
    path.join(dir, "synthetic", name),
    "utf-8",
  )
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .split("\n");
  const columns = header!.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  });
};

/** Synthetic rows always carry an LGD code; drop the name columns the engine does not use. */
const resolved = <
  T extends {
    district_code?: string;
    district_name?: string;
    state_name?: string;
  },
>(
  r: T,
): Omit<T, "district_code" | "district_name" | "state_name"> & {
  district_code: string;
} => {
  if (!r.district_code) throw new Error("synthetic row without district code");
  const out: Record<string, unknown> = { ...r };
  delete out.district_name;
  delete out.state_name;
  return out as Omit<T, "district_code" | "district_name" | "state_name"> & {
    district_code: string;
  };
};

export type DemoData = {
  hazard: DistrictHazard[];
  loans: Loan[];
  policies: Policy[];
};

export function loadDemo(): DemoData {
  const hazard = HazardScoresFileSchema.parse(
    JSON.parse(
      readFileSync(path.join(dir, "hazard_scores.v0.1.json"), "utf-8"),
    ),
  ).districts;
  const loans = csv("loans.v0.1.csv").map((r) =>
    resolved(LoanRowSchema.parse(r)),
  );
  const policies = csv("policies.v0.1.csv").map((r) =>
    resolved(PolicyRowSchema.parse(r)),
  );
  return { hazard, loans, policies };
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
