// @vitest-environment node
/**
 * Every file in public/data/ parses with its Zod schema (ROADMAP 2.1, TESTING.md §6,
 * PROMPT.md): the precomputed JSON, the synthetic CSVs and the template example rows.
 * A file the app would load must not fail validation in the browser. The detailed QA rules
 * (counts, nulls, ranges, sums) live in the other *.contract.test.ts files.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_FILES, METHODOLOGY_VERSION } from "@/config";
import {
  CycloneIndexFileSchema,
  DistrictsTopologySchema,
  HazardDailyEventsFileSchema,
  HazardRawFileSchema,
  HazardScoresFileSchema,
  ManifestSchema,
  ROW_SCHEMAS,
  SamplePointsFileSchema,
} from "@/data/schemas";
import { TEMPLATES } from "@/data/templates";

const dataDir = path.resolve(import.meta.dirname, "../../public/data");
const text = (name: string) =>
  readFileSync(path.join(dataDir, name), "utf-8").replace(/\r\n/g, "\n");

/** These files hold no quoted cells (checked below), so a plain split is a full parse. */
function csvRows(name: string): Record<string, string>[] {
  const body = text(name);
  expect(body).not.toContain('"');
  const [header, ...lines] = body.trimEnd().split("\n");
  const columns = header.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  });
}

/** First failing issues, readable in the test output. */
function issues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}): string[] {
  return result.success
    ? []
    : result
        .error!.issues.slice(0, 5)
        .map((i) => `${i.path.map(String).join(".")}: ${i.message}`);
}

const JSON_FILES = {
  "hazard_scores.v0.1.json": HazardScoresFileSchema,
  "hazard_raw.v0.1.json": HazardRawFileSchema,
  "cyclone_index.v0.1.json": CycloneIndexFileSchema,
  "hazard_daily_events.v0.1.json": HazardDailyEventsFileSchema,
  "districts.topo.json": DistrictsTopologySchema,
  "district_sample_points.v0.1.geojson": SamplePointsFileSchema,
  "manifest.json": ManifestSchema,
} as const;

describe("public/data JSON files parse with their schemas", () => {
  it("every JSON file in public/data/ has a schema", () => {
    const files = readdirSync(dataDir).filter((f) =>
      /\.(json|geojson)$/.test(f),
    );
    expect(files.sort()).toEqual(Object.keys(JSON_FILES).sort());
  });

  it.each(Object.entries(JSON_FILES))("%s", (name, schema) => {
    const result = schema.safeParse(JSON.parse(text(name)));
    expect(issues(result)).toEqual([]);
  });

  it("the manifest carries the app's data release (DATA_FILES.version)", () => {
    expect(JSON.parse(text("manifest.json")).data_version).toBe(
      DATA_FILES.version,
    );
  });

  it("the versioned files carry the current methodology version", () => {
    for (const name of [
      "hazard_scores.v0.1.json",
      "hazard_raw.v0.1.json",
      "cyclone_index.v0.1.json",
      "hazard_daily_events.v0.1.json",
      "manifest.json",
    ]) {
      expect(JSON.parse(text(name)).methodology_version, name).toBe(
        METHODOLOGY_VERSION,
      );
    }
  });
});

const SYNTHETIC = {
  loans: "synthetic/loans.v0.1.csv",
  policies: "synthetic/policies.v0.1.csv",
  aggregated: "synthetic/aggregated.v0.1.csv",
  dpd_history: "synthetic/dpd_history.v0.1.csv",
} as const satisfies Record<keyof typeof TEMPLATES, string>;

describe("synthetic CSVs and template examples parse row by row", () => {
  it("every CSV in synthetic/ and templates/ is covered", () => {
    const synthetic = readdirSync(path.join(dataDir, "synthetic"))
      .filter((f) => f.endsWith(".csv"))
      .map((f) => `synthetic/${f}`);
    expect(synthetic.sort()).toEqual(Object.values(SYNTHETIC).sort());
  });

  it.each(Object.entries(SYNTHETIC))("synthetic %s", (key, file) => {
    const schema = ROW_SCHEMAS[key as keyof typeof SYNTHETIC];
    const rows = csvRows(file);
    expect(rows.length).toBeGreaterThan(0);
    const bad = rows
      .map((row, i) => ({ i, errors: issues(schema.safeParse(row)) }))
      .filter((r) => r.errors.length > 0);
    expect(bad.slice(0, 3)).toEqual([]);
  });

  it.each(Object.keys(TEMPLATES))("template %s example rows", (key) => {
    const spec = TEMPLATES[key as keyof typeof TEMPLATES];
    const schema = ROW_SCHEMAS[key as keyof typeof TEMPLATES];
    const rows = csvRows(`templates/${spec.file}`);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(issues(schema.safeParse(row))).toEqual([]);
  });
});
