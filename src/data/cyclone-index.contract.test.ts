// @vitest-environment node
/**
 * Data contract for public/data/cyclone_index.v0.1.json (ROADMAP 1.5).
 * TESTING.md §6: coastal spot-check districts > 0, inland = 0; no NaN; bounds.
 * Reads the committed file only; the pipeline is not run here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CYCLONE_INTENSITY_WEIGHTS,
  HAZARD,
  METHODOLOGY_VERSION,
} from "@/config";

type CycloneRow = {
  district_code: string;
  district_name: string;
  cyclone_index: number | null;
  inherited_from?: string[];
  tracks?: { weight: number; season: number }[];
};

const dataDir = path.resolve(import.meta.dirname, "../../public/data");
const cyclone = JSON.parse(
  readFileSync(path.join(dataDir, "cyclone_index.v0.1.json"), "utf-8"),
) as {
  methodology_version: string;
  weights: { weight: number; min_wind_kmh: number | null }[];
  districts: CycloneRow[];
};
const hazard = JSON.parse(
  readFileSync(path.join(dataDir, "hazard_scores.v0.1.json"), "utf-8"),
) as {
  districts: {
    district_code: string;
    centroid: unknown;
    inherited_from: string[] | null;
  }[];
};

const byCode = new Map(
  cyclone.districts.map((row) => [row.district_code, row]),
);
const years = HAZARD.cycloneYearEnd - HAZARD.cycloneYearStart + 1;
const maxWeight = Math.max(
  ...CYCLONE_INTENSITY_WEIGHTS.map((band) => band.weight),
);

describe("cyclone_index.v0.1.json", () => {
  it("matches the methodology version and the configured weights", () => {
    expect(cyclone.methodology_version).toBe(METHODOLOGY_VERSION);
    expect(cyclone.weights.map((band) => band.weight)).toEqual(
      CYCLONE_INTENSITY_WEIGHTS.map((band) => band.weight),
    );
  });

  it("covers the same districts as the hazard file and values every one", () => {
    expect([...byCode.keys()].sort()).toEqual(
      hazard.districts.map((row) => row.district_code).sort(),
    );
    for (const row of cyclone.districts) {
      expect(row.cyclone_index).not.toBeNull();
    }
  });

  it("gives inherited districts their parent's index, or the mean of two parents (ADR-025)", () => {
    const inherited = hazard.districts.filter((row) => row.inherited_from);
    expect(inherited.length).toBeGreaterThan(0);
    for (const row of inherited) {
      const parents = row.inherited_from ?? [];
      const values = parents.map(
        (code) => byCode.get(code)?.cyclone_index ?? Number.NaN,
      );
      const mean =
        values.reduce((total, value) => total + value, 0) / values.length;
      expect(byCode.get(row.district_code)?.inherited_from).toEqual(parents);
      expect(byCode.get(row.district_code)?.cyclone_index).toBeCloseTo(mean, 5);
    }
  });

  it("has finite, non-negative values equal to the listed track weights over the period", () => {
    for (const row of cyclone.districts) {
      if (row.cyclone_index === null || row.inherited_from) continue;
      expect(Number.isFinite(row.cyclone_index)).toBe(true);
      expect(row.cyclone_index).toBeGreaterThanOrEqual(0);
      const tracks = row.tracks ?? [];
      const sum = tracks.reduce((total, track) => total + track.weight, 0);
      expect(row.cyclone_index).toBeCloseTo(sum / years, 5);
      for (const track of tracks) {
        expect(track.season).toBeGreaterThanOrEqual(HAZARD.cycloneYearStart);
        expect(track.season).toBeLessThanOrEqual(HAZARD.cycloneYearEnd);
        expect(track.weight).toBeLessThanOrEqual(maxWeight);
      }
    }
  });

  it.each([
    ["369", "Puri"],
    ["354", "Ganjam"],
    ["568", "Chennai"],
    ["515", "Sri Potti Sriramulu Nellore"],
  ])("coastal district %s (%s) is above 0", (code, name) => {
    const row = byCode.get(code);
    expect(row?.district_name).toBe(name);
    expect(row?.cyclone_index).toBeGreaterThan(0);
  });

  it.each([
    ["102", "Jaipur"],
    ["396", "Bhopal"],
  ])("inland district %s (%s) is 0", (code, name) => {
    const row = byCode.get(code);
    expect(row?.district_name).toBe(name);
    expect(row?.cyclone_index).toBe(0);
  });
});
