/**
 * Synthetic generator settings match DATA.md §4 and METHODOLOGY.md §12.5 (ROADMAP 1.10).
 */
import { describe, expect, it } from "vitest";
import {
  LENDING_SEGMENTS,
  SEGMENTS,
  SYNTHETIC_DPD,
  SYNTHETIC_LABEL,
  SYNTHETIC_PORTFOLIO,
} from "@/config";

describe("synthetic generator config", () => {
  it("uses the documented seeds and label", () => {
    expect(SYNTHETIC_PORTFOLIO.seed).toBe(42);
    expect(SYNTHETIC_DPD.seed).toBe(7);
    expect(SYNTHETIC_LABEL).toBe(
      "Synthetic, illustrative, not representative of any institution.",
    );
  });

  it("covers every segment with the DATA.md §4 rows and ranges", () => {
    const segments = SYNTHETIC_PORTFOLIO.segments;
    expect(Object.keys(segments).sort()).toEqual(Object.keys(SEGMENTS).sort());
    expect(segments.NBFC_MSME).toMatchObject({
      rows: 15000,
      ticketMinInr: 200000,
      ticketMaxInr: 2500000,
      pdMin: 0.02,
      pdMax: 0.06,
      lgdMin: 0.55,
      lgdMax: 0.7,
    });
    expect(segments.HFC_HOME).toMatchObject({
      rows: 8000,
      pdMin: 0.005,
      pdMax: 0.015,
    });
    expect(segments.GI_PROPERTY).toMatchObject({
      rows: 7000,
      ticketMinInr: 1000000,
      ticketMaxInr: 10000000,
    });
    for (const spec of Object.values(segments)) {
      expect(spec.ticketMinInr).toBeLessThan(spec.ticketMaxInr);
      expect(Object.keys(SYNTHETIC_PORTFOLIO.weighting)).toContain(
        spec.weighting,
      );
    }
  });

  it("has a DPD base level for every lending segment and 12 season values", () => {
    expect(Object.keys(SYNTHETIC_DPD.basePp).sort()).toEqual(
      [...LENDING_SEGMENTS].sort(),
    );
    expect(SYNTHETIC_DPD.seasonPp).toHaveLength(12);
    for (const value of SYNTHETIC_DPD.seasonPp)
      expect(Math.abs(value)).toBeLessThanOrEqual(0.3);
    expect(SYNTHETIC_DPD.shockMinPp).toBeLessThan(SYNTHETIC_DPD.shockMaxPp);
  });
});
