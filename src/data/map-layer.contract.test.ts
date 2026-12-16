// @vitest-environment node
/**
 * Data contracts for the files the map and tooltips read (ROADMAP 1.12, TESTING.md §6):
 * public/data/districts.topo.json, hazard_raw.v0.1.json and district_sample_points.v0.1.geojson.
 * pipeline/30_qa.py runs the same checks (M-01 to M-03) and draws the review maps.
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { METHODOLOGY_VERSION } from "@/config";

const dataDir = path.resolve(import.meta.dirname, "../../public/data");
const read = <T>(name: string) =>
  JSON.parse(readFileSync(path.join(dataDir, name), "utf-8")) as T;

type Props = {
  district_code: string | null;
  district_name: string;
  state_name: string;
  on_lgd_master: boolean;
  in_analysis: boolean;
};
type Topology = {
  type: string;
  objects: Record<
    string,
    { geometries: { type: string; properties: Props }[] }
  >;
};

const scores = read<{
  districts: {
    district_code: string;
    district_name: string;
    on_lgd_master: boolean;
    inherited_from: string[] | null;
  }[];
}>("hazard_scores.v0.1.json");
const ownPolygon = new Set(
  scores.districts
    .filter((row) => row.inherited_from === null)
    .map((row) => row.district_code),
);
const byCode = new Map(scores.districts.map((row) => [row.district_code, row]));

/** DATA.md §2: the simplified boundaries stay under 3 MB. */
const MAP_MAX_BYTES = 3_000_000;
/** DATA.md §1.3: centroid plus up to 4 interior points. */
const MAX_INTERIOR_POINTS = 4;

describe("districts.topo.json", () => {
  const topology = read<Topology>("districts.topo.json");
  const geometries = Object.values(topology.objects).flatMap(
    (object) => object.geometries,
  );
  const coded = geometries.filter((g) => g.properties.district_code !== null);

  it("is a TopoJSON topology under 3 MB with polygon geometries", () => {
    expect(topology.type).toBe("Topology");
    expect(
      statSync(path.join(dataDir, "districts.topo.json")).size,
    ).toBeLessThan(MAP_MAX_BYTES);
    for (const g of geometries) {
      expect(["Polygon", "MultiPolygon"]).toContain(g.type);
    }
  });

  it("has exactly one polygon per own-polygon district in the hazard file", () => {
    const codes = coded.map((g) => g.properties.district_code as string);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(codes)).toEqual(ownPolygon);
  });

  it("matches the hazard file's names and master flag for every coded polygon", () => {
    for (const g of coded) {
      const row = byCode.get(g.properties.district_code as string);
      expect(g.properties.district_name).toBe(row?.district_name);
      expect(g.properties.on_lgd_master).toBe(row?.on_lgd_master);
      expect(g.properties.in_analysis).toBe(true);
    }
  });

  it("keeps uncoded polygons as outline only (ADR-025)", () => {
    const outline = geometries.filter(
      (g) => g.properties.district_code === null,
    );
    expect(outline.map((g) => g.properties.district_name).sort()).toEqual([
      "Mirpur",
      "Muzaffarabad",
    ]);
    for (const g of outline) expect(g.properties.in_analysis).toBe(false);
  });
});

describe("hazard_raw.v0.1.json", () => {
  const raw = read<{
    methodology_version: string;
    districts: Record<string, unknown>[];
  }>("hazard_raw.v0.1.json");

  it("matches the methodology version and the hazard file's districts, in order", () => {
    expect(raw.methodology_version).toBe(METHODOLOGY_VERSION);
    expect(raw.districts.map((row) => row.district_code)).toEqual(
      scores.districts.map((row) => row.district_code),
    );
  });

  it("has only finite, non-negative raw values (no NaN)", () => {
    const bad: string[] = [];
    const walk = (value: unknown, at: string) => {
      if (typeof value === "number") {
        if (!Number.isFinite(value) || value < 0) bad.push(`${at}=${value}`);
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        for (const [key, inner] of Object.entries(value))
          walk(inner, `${at}.${key}`);
      }
    };
    for (const row of raw.districts) {
      for (const peril of ["heat", "rain", "cyclone"]) {
        walk(row[peril], `${String(row.district_name)}.${peril}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("district_sample_points.v0.1.geojson", () => {
  const points = read<{
    type: string;
    features: {
      geometry: { type: string; coordinates: [number, number] };
      properties: {
        district_code: string;
        kind: string;
        lon: number;
        lat: number;
      };
    }[];
  }>("district_sample_points.v0.1.geojson");

  it("has one centroid and at most 4 interior points per own-polygon district", () => {
    expect(points.type).toBe("FeatureCollection");
    const kinds = new Map<string, { centroid: number; interior: number }>();
    for (const feature of points.features) {
      const { district_code: code, kind } = feature.properties;
      expect(["centroid", "interior"]).toContain(kind);
      const count = kinds.get(code) ?? { centroid: 0, interior: 0 };
      count[kind as "centroid" | "interior"] += 1;
      kinds.set(code, count);
    }
    expect(new Set(kinds.keys())).toEqual(ownPolygon);
    for (const count of kinds.values()) {
      expect(count.centroid).toBe(1);
      expect(count.interior).toBeLessThanOrEqual(MAX_INTERIOR_POINTS);
    }
  });

  it("places every point inside India's bounding box, matching its properties", () => {
    for (const { geometry, properties } of points.features) {
      expect(geometry.type).toBe("Point");
      const [lon, lat] = geometry.coordinates;
      expect(lon).toBeCloseTo(properties.lon, 6);
      expect(lat).toBeCloseTo(properties.lat, 6);
      expect(lon).toBeGreaterThan(67);
      expect(lon).toBeLessThan(98);
      expect(lat).toBeGreaterThan(6);
      expect(lat).toBeLessThan(38);
    }
  });
});
