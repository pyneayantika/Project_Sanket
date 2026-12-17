/**
 * Engine-level property tests (ROADMAP 2.8, TESTING.md §3) on random portfolios through
 * runEngine: P-02 (scores 0–100), P-03 (ΔECL ≥ 0), P-04 (sums agree), P-05 (deterministic),
 * P-06 (scaling), P-08 (event footprint), plus exclusions. Function-level versions live in
 * credit, insurance, hazard, aggregate and explain tests.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  HORIZONS,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  PERILS,
  SCENARIOS,
  SEGMENTS,
} from "@/config";
import type { Loan, Policy } from "@/data/schemas";
import { ragBand } from "@/engine/hazard";
import { runEngine } from "@/engine/index";
import type { EngineInput, EngineOutput } from "@/engine/index";
import { districtHazard } from "@/engine/__tests__/fixtures";

const CODES = ["1", "2", "3", "4"] as const;
const UNKNOWN = "9";
const META = { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" };

const score = fc.option(fc.double({ min: 0, max: 100, noNaN: true }), {
  nil: null,
  freq: 8,
});
const set3 = fc.record({ heat: score, rain: score, cyclone: score });
// 0, or at least one paisa (subnormal amounts underflow; ADR-040).
const money = fc.oneof(
  fc.constant(0),
  fc.double({ min: 0.01, max: 1e10, noNaN: true }),
);
const rate = fc.double({ min: 0, max: 1, noNaN: true });
const district = fc.constantFrom<string>(...CODES, ...CODES, UNKNOWN);

const loanArb: fc.Arbitrary<Loan> = fc
  .record({
    segment: fc.constantFrom(...LENDING_SEGMENTS),
    district_code: district,
    ead_inr: money,
    pd_base: rate,
    lgd_base: rate,
    secured: fc.boolean(),
    collateral_insured: fc.boolean(),
  })
  .map((r) => ({ loan_id: "L", entity: SEGMENTS[r.segment].entity, ...r }));

const policyArb: fc.Arbitrary<Policy> = fc
  .record({
    segment: fc.constantFrom(...INSURANCE_SEGMENTS),
    district_code: district,
    sum_insured_inr: money,
  })
  .map((r) => ({ policy_id: "P", entity: SEGMENTS[r.segment].entity, ...r }));

const contextArb: fc.Arbitrary<EngineInput["context"]> = fc.oneof(
  fc.record({
    mode: fc.constant("chronic" as const),
    horizon: fc.constantFrom(...HORIZONS),
    scenario: fc.constantFrom(...SCENARIOS),
  }),
  fc.record({
    mode: fc.constant("event" as const),
    horizon: fc.constantFrom(...HORIZONS),
    scenario: fc.constantFrom(...SCENARIOS),
    event: fc.record({
      peril: fc.constantFrom(...PERILS),
      intensity: fc.double({ min: 0, max: 100, noNaN: true }),
      footprint: fc.subarray([...CODES]),
    }),
  }),
);

const inputArb: fc.Arbitrary<EngineInput> = fc.record({
  hazard: fc
    .tuple(...CODES.map(() => fc.tuple(set3, set3)))
    .map((sets) =>
      sets.map(([base, future], i) => districtHazard(CODES[i]!, base, future)),
    ),
  loans: fc.array(loanArb, { maxLength: 25 }),
  policies: fc.array(policyArb, { maxLength: 15 }),
  context: contextArb,
  meta: fc.constant(META),
});

const MONEY_KEYS = [
  "exposure",
  "eclBase",
  "eclClimate",
  "deltaEcl",
  "insuranceLoss",
  "loss",
] as const;
const close = (a: number, b: number, rel = 1e-9) =>
  Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));

const scaled = (input: EngineInput, k: number): EngineInput => ({
  ...input,
  loans: input.loans.map((l) => ({ ...l, ead_inr: l.ead_inr * k })),
  policies: input.policies.map((p) => ({
    ...p,
    sum_insured_inr: p.sum_insured_inr * k,
  })),
});

const allTotals = (out: EngineOutput) => [
  ...out.byDistrict,
  ...out.bySegment,
  ...out.byEntity,
  out.group,
];

describe("runEngine properties (TESTING.md §3)", () => {
  it("P-02 every EWCRS is within 0–100 and every hotspot is Red", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const out = runEngine(input);
        for (const t of allTotals(out)) {
          if (t.ewcrs === null) continue;
          expect(t.ewcrs).toBeGreaterThanOrEqual(0);
          expect(t.ewcrs).toBeLessThanOrEqual(100);
          expect(t.band).toBe(ragBand(t.ewcrs));
        }
        for (const h of out.group.hotspots)
          expect(ragBand(h.score)).toBe("red");
        expect(out.group.concentration.ci10).toBeGreaterThanOrEqual(0);
        expect(out.group.concentration.ci10).toBeLessThanOrEqual(1 + 1e-12);
      }),
    );
  });

  it("P-03 ΔECL ≥ 0 in every district, segment, entity and the group", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        for (const t of allTotals(runEngine(input))) {
          expect(t.deltaEcl).toBeGreaterThanOrEqual(0);
          expect(t.insuranceLoss).toBeGreaterThanOrEqual(0);
        }
      }),
    );
  });

  it("P-04 district, segment and entity sums equal the group total", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const out = runEngine(input);
        for (const list of [out.byDistrict, out.bySegment, out.byEntity]) {
          for (const key of MONEY_KEYS) {
            const sum = list.reduce((s, t) => s + t[key], 0);
            expect(close(sum, out.group[key])).toBe(true);
          }
          expect(list.reduce((s, t) => s + t.rows, 0)).toBe(out.group.rows);
        }
      }),
    );
  });

  it("P-05 same input twice gives deep-equal output", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        expect(runEngine(input)).toEqual(runEngine(structuredClone(input)));
      }),
    );
  });

  it("P-06 scaling every EAD and SI by k scales every money figure by k; scores unchanged", () => {
    fc.assert(
      fc.property(
        inputArb,
        fc.double({ min: 0.5, max: 20, noNaN: true }),
        (input, k) => {
          const a = runEngine(input);
          const b = runEngine(scaled(input, k));
          const ta = allTotals(a);
          const tb = allTotals(b);
          expect(tb).toHaveLength(ta.length);
          ta.forEach((t, i) => {
            for (const key of MONEY_KEYS)
              expect(close(tb[i]![key], t[key] * k, 1e-9)).toBe(true);
            if (t.ewcrs === null) expect(tb[i]!.ewcrs).toBeNull();
            else expect(tb[i]!.ewcrs!).toBeCloseTo(t.ewcrs, 9);
          });
          expect(close(b.excluded.exposure, a.excluded.exposure * k)).toBe(
            true,
          );
        },
      ),
    );
  });

  it("P-08 event mode: districts outside the footprint have ΔECL = 0 and claims = 0", () => {
    const eventInput = inputArb.filter((i) => i.context.mode === "event");
    fc.assert(
      fc.property(eventInput, (input) => {
        const footprint = new Set(input.context.event!.footprint);
        for (const d of runEngine(input).byDistrict) {
          if (footprint.has(d.district_code)) continue;
          expect(d.deltaEcl).toBe(0);
          expect(d.insuranceLoss).toBe(0);
        }
      }),
    );
  });

  it("rows outside the hazard file are excluded, counted and in no total", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const out = runEngine(input);
        const unknownLoans = input.loans.filter(
          (l) => l.district_code === UNKNOWN,
        );
        const unknownPolicies = input.policies.filter(
          (p) => p.district_code === UNKNOWN,
        );
        const unknown = unknownLoans.length + unknownPolicies.length;
        const exposure =
          unknownLoans.reduce((s, l) => s + l.ead_inr, 0) +
          unknownPolicies.reduce((s, p) => s + p.sum_insured_inr, 0);
        expect(out.excluded.rows).toBe(unknown);
        expect(close(out.excluded.exposure, exposure)).toBe(true);
        expect(out.excluded.districts).toEqual(unknown > 0 ? [UNKNOWN] : []);
        expect(out.group.rows).toBe(
          input.loans.length + input.policies.length - unknown,
        );
        expect(out.byDistrict.some((d) => d.district_code === UNKNOWN)).toBe(
          false,
        );
      }),
    );
  });
});
