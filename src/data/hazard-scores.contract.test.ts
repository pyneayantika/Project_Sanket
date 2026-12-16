// @vitest-environment node
/**
 * Data contract for public/data/hazard_scores.v0.1.json. TESTING.md §6.
 * Every LGD master district is valued (own polygon, or inherited from its parent via the
 * district crosswalk, ADR-025), and every score is in 0–100.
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
  confidence: string;
  inherited_from: string[] | null;
  on_lgd_master: boolean;
  raw: Record<string, { baseline: number | null; unit: string }>;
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

/** Polygons not on the 2026-12-16 LGD master: valued, flagged, outside the master count. */
const NOT_ON_MASTER = { "599": "Mahe", "601": "Yanam" };

const masterCsv = readFileSync(
  path.resolve(
    import.meta.dirname,
    "../../pipeline/reference/lgd_districts_2026-12-16.csv",
  ),
  "utf-8",
);
const masterCount = masterCsv.trim().split("\n").length - 1;

const file = path.resolve(
  import.meta.dirname,
  "../../public/data/hazard_scores.v0.1.json",
);
const data = JSON.parse(readFileSync(file, "utf-8")) as {
  perils_included: string[];
  perils_omitted: string[];
  districts: District[];
};
const cycloneIndex = new Map(
  (
    JSON.parse(
      readFileSync(
        path.resolve(
          import.meta.dirname,
          "../../public/data/cyclone_index.v0.1.json",
        ),
        "utf-8",
      ),
    ) as { districts: { district_code: string; cyclone_index: number }[] }
  ).districts.map((row) => [row.district_code, row.cyclone_index]),
);
const COASTAL = ["369", "354", "568", "515"]; // Puri, Ganjam, Chennai, Nellore
const INLAND = ["102", "396"]; // Jaipur, Bhopal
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

  it("values every LGD master district", () => {
    const master = data.districts.filter((row) => row.on_lgd_master);
    expect(master).toHaveLength(masterCount);
    expect(data.districts.every((row) => row.scores !== null)).toBe(true);
  });

  it("flags only Mahe and Yanam as not on the LGD master", () => {
    const flagged = Object.fromEntries(
      data.districts
        .filter((row) => !row.on_lgd_master)
        .map((row) => [row.district_code, row.district_name]),
    );
    expect(flagged).toEqual(NOT_ON_MASTER);
  });

  it("has a centroid unless inherited; inherited districts are low confidence with valid parents", () => {
    const byCode = new Map(
      data.districts.map((row) => [row.district_code, row]),
    );
    for (const row of data.districts) {
      expect(row.centroid === null).toBe(row.inherited_from !== null);
      if (row.inherited_from === null) continue;
      expect(row.confidence).toBe("low");
      expect(row.inherited_from.length).toBeGreaterThanOrEqual(1);
      expect(row.inherited_from.length).toBeLessThanOrEqual(2);
      for (const code of row.inherited_from) {
        const parent = byCode.get(code);
        expect(parent?.on_lgd_master).toBe(true);
        expect(parent?.inherited_from).toBeNull();
      }
      const parentScores = row.inherited_from.map((code) =>
        flatten(byCode.get(code)?.scores as Scores),
      );
      flatten(row.scores as Scores).forEach((item, index) => {
        const values = parentScores.map(
          (scores) => scores[index]?.value ?? null,
        );
        if (values.includes(null)) {
          expect(item.value).toBeNull();
          return;
        }
        const mean =
          (values as number[]).reduce((sum, value) => sum + value, 0) /
          values.length;
        expect(item.value).toBeCloseTo(mean, 3);
      });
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

  describe("cyclone (task 1.6, METHODOLOGY §3.1–3.3)", () => {
    const baseline = (row: District) =>
      (row.scores as Scores).baseline?.observed?.cyclone ?? null;

    it("is a published peril with a score and raw index for every district", () => {
      expect(data.perils_included).toEqual(["heat", "rain", "cyclone"]);
      expect(data.perils_omitted).toEqual([]);
      for (const row of data.districts) {
        expect(baseline(row)).not.toBeNull();
        expect(row.raw.cyclone?.baseline).not.toBeNull();
      }
    });

    it("uses the same index as cyclone_index.v0.1.json", () => {
      for (const row of data.districts) {
        expect(row.raw.cyclone?.baseline).toBe(
          cycloneIndex.get(row.district_code),
        );
      }
    });

    it("scores 0 where the index is 0, and every horizon equals the baseline (A-08 multiplier)", () => {
      expect(HAZARD.cycloneFutureMultiplier).toBe(1);
      for (const row of data.districts) {
        if (row.inherited_from === null && row.raw.cyclone?.baseline === 0) {
          expect(baseline(row)).toBe(0);
        }
        for (const item of flatten(row.scores as Scores)) {
          if (item.key.endsWith(".cyclone")) {
            expect(item.value).toBe(baseline(row));
          }
        }
      }
    });

    it("passes the coastal / inland spot-check on the published score (TESTING §6)", () => {
      const byCode = new Map(
        data.districts.map((row) => [row.district_code, row]),
      );
      for (const code of COASTAL) {
        expect(baseline(byCode.get(code) as District)).toBeGreaterThan(0);
      }
      for (const code of INLAND) {
        expect(baseline(byCode.get(code) as District)).toBe(0);
      }
    });
  });
});
