/**
 * Engine entry point (ROADMAP 2.7): ARCHITECTURE.md §4 contract, METHODOLOGY §6.5 (A-26, v0.9).
 */
import { describe, expect, it } from "vitest";
import { BETA, DAMAGE_RATIOS } from "@/config";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  hazardWeightInputs,
  isCustomAssumptions,
} from "@/engine/index";
import type { EngineAssumptions } from "@/engine/index";

const clone = (a: EngineAssumptions): EngineAssumptions => structuredClone(a);

describe("assumptions", () => {
  it("defaults are not custom, and an equal copy is not custom", () => {
    expect(isCustomAssumptions(DEFAULT_ENGINE_ASSUMPTIONS)).toBe(false);
    expect(isCustomAssumptions(clone(DEFAULT_ENGINE_ASSUMPTIONS))).toBe(false);
  });

  it("any edited value is custom: β, γ, a cap, a damage ratio or a frequency", () => {
    const edits: ((a: EngineAssumptions) => void)[] = [
      (a) => {
        (a.credit.beta.NBFC_MSME as { heat: number }).heat = 0.81;
      },
      (a) => {
        (a.credit.gamma.HFC_HOME as { rain: number }).rain += 0.01;
      },
      (a) => {
        a.credit.caps.upliftMax = 2.5;
      },
      (a) => {
        (a.insurance.damageRatios.GI_MOTOR.rain as { red: number }).red = 0.03;
      },
      (a) => {
        (a.insurance.frequency as { cyclone: number }).cyclone = 0.06;
      },
    ];
    for (const edit of edits) {
      const a = clone(DEFAULT_ENGINE_ASSUMPTIONS);
      edit(a);
      expect(isCustomAssumptions(a)).toBe(true);
    }
  });

  it("an added or missing key is custom", () => {
    const extra = clone(DEFAULT_ENGINE_ASSUMPTIONS) as unknown as Record<
      string,
      unknown
    >;
    extra.other = 1;
    expect(isCustomAssumptions(extra as unknown as EngineAssumptions)).toBe(
      true,
    );
    const missing = clone(DEFAULT_ENGINE_ASSUMPTIONS);
    delete (missing.credit.gamma as Record<string, unknown>).HFC_HOME;
    expect(isCustomAssumptions(missing)).toBe(true);
  });

  it("composite weights come from β and the damage ratios", () => {
    expect(hazardWeightInputs(DEFAULT_ENGINE_ASSUMPTIONS)).toEqual({
      beta: BETA,
      damageRatios: DAMAGE_RATIOS,
    });
  });
});
