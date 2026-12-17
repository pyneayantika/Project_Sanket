import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BETA,
  CAPS,
  DAMAGE_RATIOS,
  FREQUENCY_SCALARS,
  GAMMA,
  RUPEES_PER_CRORE,
} from "@/config";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  isCustomAssumptions,
  runEngine,
  type EngineAssumptions,
} from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import {
  ALL_CELLS,
  cellId,
  changedCells,
  checkInput,
  displayValue,
  limitsOf,
  readCell,
  scaleBeta,
  sensitivityRows,
  writeCell,
  type Cell,
} from "@/lib/assumptions";

const D = DEFAULT_ENGINE_ASSUMPTIONS;
const MSME_HEAT: Cell = { kind: "beta", segment: "NBFC_MSME", peril: "heat" };
const MOTOR_RAIN_RED: Cell = {
  kind: "damageRatio",
  segment: "GI_MOTOR",
  peril: "rain",
  band: "red",
};
const MOTOR_RAIN_AMBER: Cell = { ...MOTOR_RAIN_RED, band: "amber" };

describe("cells", () => {
  it("cover every editable value once, read from the defaults in config", () => {
    const ids = ALL_CELLS.map(cellId);
    expect(new Set(ids).size).toBe(ids.length);
    // 4 lending segments × 3 perils + 2 × 2 γ + U_MAX + k_ins + 2 × 2 × 2 DR + 2 frequencies
    expect(ids).toHaveLength(12 + 4 + 2 + 8 + 2);
    expect(readCell(D, MSME_HEAT)).toBe(BETA.NBFC_MSME.heat);
    expect(
      readCell(D, { kind: "gamma", segment: "HFC_HOME", peril: "cyclone" }),
    ).toBe(GAMMA.HFC_HOME.cyclone);
    expect(readCell(D, { kind: "upliftMax" })).toBe(CAPS.upliftMax);
    expect(readCell(D, { kind: "insuredCollateralFactor" })).toBe(
      CAPS.insuredCollateralFactor,
    );
    expect(readCell(D, MOTOR_RAIN_RED)).toBe(DAMAGE_RATIOS.GI_MOTOR.rain.red);
    expect(readCell(D, { kind: "frequency", peril: "cyclone" })).toBe(
      FREQUENCY_SCALARS.cyclone,
    );
    expect(cellId(MOTOR_RAIN_RED)).toBe("damageRatio.GI_MOTOR.rain.red");
    expect(cellId({ kind: "upliftMax" })).toBe("upliftMax");
  });

  it("write changes one value only and leaves the input untouched", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CELLS),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (cell, value) => {
          const before = JSON.stringify(D);
          const next = writeCell(D, cell, value);
          expect(JSON.stringify(D)).toBe(before);
          expect(readCell(next, cell)).toBe(value);
          for (const other of ALL_CELLS) {
            if (cellId(other) !== cellId(cell)) {
              expect(readCell(next, other)).toBe(readCell(D, other));
            }
          }
          expect([...changedCells(next)]).toEqual(
            value === readCell(D, cell) ? [] : [cellId(cell)],
          );
        },
      ),
    );
  });

  it("writing the default back is not custom any more (badge clears)", () => {
    const edited = writeCell(D, MSME_HEAT, 1.2);
    expect(isCustomAssumptions(edited)).toBe(true);
    const back = writeCell(edited, MSME_HEAT, BETA.NBFC_MSME.heat);
    expect(isCustomAssumptions(back)).toBe(false);
    expect(changedCells(back).size).toBe(0);
  });
});

describe("checkInput", () => {
  it("accepts numbers in range and stores damage ratios as decimals", () => {
    expect(checkInput(D, MSME_HEAT, " 1.25 ")).toEqual({
      ok: true,
      value: 1.25,
    });
    expect(checkInput(D, MOTOR_RAIN_RED, "2.5%")).toEqual({
      ok: true,
      value: 0.025,
    });
    expect(checkInput(D, { kind: "upliftMax" }, "1")).toEqual({
      ok: true,
      value: 1,
    });
  });

  it("rejects blanks, text and values out of range with the range in the message", () => {
    expect(checkInput(D, MSME_HEAT, "")).toEqual({
      ok: false,
      message: "Enter a number.",
    });
    expect(checkInput(D, MSME_HEAT, "abc").ok).toBe(false);
    expect(checkInput(D, MSME_HEAT, "-0.1")).toEqual({
      ok: false,
      message: "Enter a value from 0 to 5.",
    });
    expect(checkInput(D, { kind: "upliftMax" }, "0.9")).toEqual({
      ok: false,
      message: "Enter a value from 1 to 10.",
    });
    expect(checkInput(D, MOTOR_RAIN_RED, "101")).toEqual({
      ok: false,
      message: "Enter a value from 0% to 100%.",
    });
  });

  it("keeps Amber at or below Red", () => {
    // Defaults: motor rain Amber 0.5%, Red 2%.
    expect(checkInput(D, MOTOR_RAIN_AMBER, "3")).toEqual({
      ok: false,
      message: "Amber cannot be above Red.",
    });
    expect(checkInput(D, MOTOR_RAIN_RED, "0.4")).toEqual({
      ok: false,
      message: "Red cannot be below Amber.",
    });
    expect(checkInput(D, MOTOR_RAIN_AMBER, "2").ok).toBe(true);
  });

  it("shows values in display units without float noise", () => {
    expect(displayValue(0.07, MOTOR_RAIN_RED)).toBe("7");
    expect(displayValue(0.005, MOTOR_RAIN_AMBER)).toBe("0.5");
    expect(displayValue(0.8, MSME_HEAT)).toBe("0.8");
    expect(limitsOf(MOTOR_RAIN_RED)).toEqual({ min: 0, max: 100, step: 0.5 });
  });
});

describe("sensitivity", () => {
  it("scales every β and nothing else", () => {
    const s = scaleBeta(D, 1.5);
    expect(s.credit.beta.NBFC_MSME).toEqual({
      heat: BETA.NBFC_MSME.heat * 1.5,
      rain: BETA.NBFC_MSME.rain * 1.5,
      cyclone: BETA.NBFC_MSME.cyclone * 1.5,
    });
    expect(s.credit.gamma).toBe(D.credit.gamma);
    expect(s.credit.caps).toBe(D.credit.caps);
    expect(s.insurance).toBe(D.insurance);
  });

  it("gives ΔECL low ≤ current ≤ high for the group and each lending entity", () => {
    const cr = RUPEES_PER_CRORE;
    const run = (assumptions: EngineAssumptions) =>
      runEngine({
        hazard: [districtHazard("101", { heat: 80, rain: 60, cyclone: 30 })],
        loans: [
          loan({ ead_inr: 50 * cr, pd_base: 0.03, lgd_base: 0.6 }),
          loan({
            loan_id: "L2",
            entity: "HFC",
            segment: "HFC_HOME",
            ead_inr: 80 * cr,
            pd_base: 0.01,
            lgd_base: 0.25,
            secured: true,
          }),
        ],
        policies: [policy({ sum_insured_inr: 10 * cr })],
        assumptions,
        context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
        meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
      });
    const rows = sensitivityRows(
      run(scaleBeta(D, 0.5)),
      run(D),
      run(scaleBeta(D, 1.5)),
    );
    expect(rows.map((r) => r.key)).toEqual(["group", "NBFC", "HFC"]);
    for (const r of rows) {
      expect(r.low).toBeLessThan(r.current);
      expect(r.current).toBeLessThan(r.high);
    }
    const [group, nbfc, hfc] = rows;
    expect(group!.current).toBeCloseTo(nbfc!.current + hfc!.current, 6);
  });
});
