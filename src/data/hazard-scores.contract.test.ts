// @vitest-environment node
/**
 * Data contract for public/data/hazard_scores.v0.1.json. TESTING.md §6.
 * Every district with a centroid has every published score, and every score is in 0–100.
 * The only allowed missing scores are the approved peril exclusions below (ADR-023,
 * pipeline/reference/excluded_perils.csv); missing is never 0.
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
  partial_hazard?: boolean;
  excluded_perils?: Record<string, string>;
};

type RawDistrict = {
  heat: { future: Record<string, { median: number | null }> } | null;
};

/** Approved exclusions: district code → district name and excluded perils. */
const EXCLUDED: Record<string, { name: string; perils: string[] }> = {
  "553": { name: "Lakshadweep District", perils: ["rain"] },
  "602": { name: "South Andamans", perils: ["rain"] },
  "603": { name: "Nicobars", perils: ["rain"] },
  "632": { name: "North And Middle Andaman", perils: ["rain"] },
};

const file = path.resolve(
  import.meta.dirname,
  "../../public/data/hazard_scores.v0.1.json",
);
const data = JSON.parse(readFileSync(file, "utf-8")) as {
  districts: District[];
};
const rawFile = path.resolve(
  import.meta.dirname,
  "../../public/data/hazard_raw.v0.1.json",
);
const raw = JSON.parse(readFileSync(rawFile, "utf-8")) as {
  districts: RawDistrict[];
};

function flatten(scores: Scores): { key: string; value: number | null }[] {
  return Object.entries(scores).flatMap(([horizon, byScenario]) =>
    Object.entries(byScenario).flatMap(([scenario, byPeril]) =>
      Object.entries(byPeril).map(([peril, value]) => ({
        key: `${horizon}.${scenario}.${peril}`,
        value,
      })),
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

  it("has no missing score except an approved peril exclusion", () => {
    const unexpected = valued.flatMap((row) =>
      flatten(row.scores as Scores)
        .filter((item) => item.value === null)
        .filter(
          (item) =>
            !EXCLUDED[row.district_code]?.perils.includes(
              item.key.split(".")[2] ?? "",
            ),
        )
        .map((item) => `${row.district_name}:${item.key}`),
    );
    expect(unexpected).toEqual([]);
  });

  it("marks exactly the approved districts as partial, with a reason, and never stores 0 for an excluded peril", () => {
    const partial = valued
      .filter((row) => row.partial_hazard)
      .map((row) => row.district_code);
    expect(partial.sort()).toEqual(Object.keys(EXCLUDED).sort());
    for (const [code, expected] of Object.entries(EXCLUDED)) {
      const row = valued.find((item) => item.district_code === code);
      expect(row?.district_name).toBe(expected.name);
      expect(Object.keys(row?.excluded_perils ?? {})).toEqual(expected.perils);
      for (const peril of expected.perils) {
        expect(row?.excluded_perils?.[peril]).toMatch(/^No reliable rain data/);
        const values = flatten(row?.scores as Scores).filter((item) =>
          item.key.endsWith(`.${peril}`),
        );
        expect(values.every((item) => item.value === null)).toBe(true);
      }
    }
  });

  it("keeps every score within the configured 0–100 bounds", () => {
    const outside = valued.flatMap((row) =>
      flatten(row.scores as Scores)
        .filter(
          (item) =>
            item.value !== null &&
            (!Number.isFinite(item.value) ||
              item.value < HAZARD.scoreMin ||
              item.value > HAZARD.scoreMax),
        )
        .map((item) => `${row.district_name}:${item.key}=${item.value}`),
    );
    expect(outside).toEqual([]);
  });

  it("passes the scenario checks that replace the 90% hothouse ≥ orderly test (ADR-024)", () => {
    const heat = raw.districts
      .map((row) => row.heat?.future)
      .filter((future): future is Record<string, { median: number | null }> =>
        Boolean(future),
      )
      .map((future) => ({
        hot50: future["2050.hothouse"]?.median ?? null,
        ord50: future["2050.orderly"]?.median ?? null,
        hot30: future["2030.hothouse"]?.median ?? null,
      }))
      .filter((row): row is { hot50: number; ord50: number; hot30: number } =>
        [row.hot50, row.ord50, row.hot30].every((value) => value !== null),
      );
    const mean = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean(heat.map((row) => row.hot50))).toBeGreaterThanOrEqual(
      mean(heat.map((row) => row.ord50)),
    );
    const share =
      heat.filter((row) => row.hot50 >= row.hot30).length / heat.length;
    expect(share).toBeGreaterThanOrEqual(0.9);
  });
});
