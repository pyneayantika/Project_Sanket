// @vitest-environment node
/**
 * Data contract for public/data/hazard_scores.v0.1.json. TESTING.md §6.
 * Every district with a centroid has every published score, and every score is in 0–100.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HAZARD } from "@/config";

type Scores = Record<string, Record<string, Record<string, number | null>>>;
type District = {
  district_code: string;
  district_name: string;
  centroid: [number, number] | null;
  scores: Scores | null;
};

const file = path.resolve(import.meta.dirname, "../../public/data/hazard_scores.v0.1.json");
const data = JSON.parse(readFileSync(file, "utf-8")) as { districts: District[] };

function flatten(scores: Scores): { key: string; value: number | null }[] {
  return Object.entries(scores).flatMap(([horizon, byScenario]) =>
    Object.entries(byScenario).flatMap(([scenario, byPeril]) =>
      Object.entries(byPeril).map(([peril, value]) => ({ key: `${horizon}.${scenario}.${peril}`, value })),
    ),
  );
}

describe("hazard_scores.v0.1.json", () => {
  const valued = data.districts.filter((row) => row.scores !== null);

  it("has scores for every district that has a centroid", () => {
    for (const row of data.districts) {
      expect(row.scores === null).toBe(row.centroid === null);
    }
  });

  it("has no missing score for a valued district", () => {
    const missing = valued.flatMap((row) =>
      flatten(row.scores as Scores)
        .filter((item) => item.value === null)
        .map((item) => `${row.district_name}:${item.key}`),
    );
    expect(missing).toEqual([]);
  });

  it("keeps every score within the configured 0–100 bounds", () => {
    const outside = valued.flatMap((row) =>
      flatten(row.scores as Scores)
        .filter(
          (item) =>
            item.value !== null &&
            (!Number.isFinite(item.value) || item.value < HAZARD.scoreMin || item.value > HAZARD.scoreMax),
        )
        .map((item) => `${row.district_name}:${item.key}=${item.value}`),
    );
    expect(outside).toEqual([]);
  });
});
