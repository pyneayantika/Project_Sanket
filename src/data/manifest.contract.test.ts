// @vitest-environment node
/**
 * Data contract for public/data/manifest.json (ROADMAP 1.9, DATA.md §1.1, SECURITY.md).
 * Every committed data file is listed with a matching checksum, every source carries a
 * date and a licence, and the manifest agrees with the config and the hazard file.
 * Checksums are over LF-normalised bytes, so a Windows checkout gives the same result.
 * Reads the committed files only; the pipeline is not run here.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { METHODOLOGY_VERSION } from "@/config";

type Source = Record<string, unknown> & { id: string };
type Output = {
  file: string;
  bytes_lf: number;
  sha256_lf: string;
  methodology_version: string | null;
  records?: number;
  lgd_master_districts?: number;
  produced_by: string;
  script_commit: string;
  sources: string[];
  label?: string;
};
type Manifest = {
  methodology_version: string;
  generated_on: string;
  data_mode: string;
  mock: boolean;
  build: { built_from_commit: string; pipeline_and_config_clean: boolean };
  lgd_master_as_of: string;
  boundary_depiction: string;
  sources: Source[];
  outputs: Output[];
  toolchain: {
    python: string;
    packages: Record<string, string>;
    requirements_mismatches: string[];
    node: string;
    pnpm: string;
    prettier: string;
    mapshaper: string;
  };
};

const root = path.resolve(import.meta.dirname, "../..");
const dataDir = path.join(root, "public/data");
const manifest = JSON.parse(
  readFileSync(path.join(dataDir, "manifest.json"), "utf-8"),
) as Manifest;

const lf = (file: string) =>
  Buffer.from(
    readFileSync(path.join(root, file))
      .toString("latin1")
      .replace(/\r\n/g, "\n"),
    "latin1",
  );
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

describe("manifest.json", () => {
  it("matches the methodology version in config", () => {
    expect(manifest.methodology_version).toBe(METHODOLOGY_VERSION);
    expect(manifest.generated_on).toMatch(ISO_DATE);
    expect(manifest.mock).toBe(false);
  });

  it("lists every file in public/data, and only those", () => {
    const committed = readdirSync(dataDir, {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .filter((entry) => !["manifest.json", ".gitkeep"].includes(entry.name))
      .map((entry) =>
        path
          .relative(root, path.join(entry.parentPath, entry.name))
          .split(path.sep)
          .join("/"),
      )
      .sort();
    expect(manifest.outputs.map((output) => output.file).sort()).toEqual(
      committed,
    );
  });

  it.each(manifest.outputs.map((output) => [output.file, output] as const))(
    "%s matches its size and SHA-256",
    (file, output) => {
      const bytes = lf(file);
      expect(bytes.length).toBe(output.bytes_lf);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(
        output.sha256_lf,
      );
    },
  );

  it("gives every output a script, a commit, a version and known sources", () => {
    const ids = new Set(manifest.sources.map((source) => source.id));
    for (const output of manifest.outputs) {
      expect(output.produced_by.length).toBeGreaterThan(0);
      expect(output.script_commit).toMatch(/^[0-9a-f]{7,}$/);
      if (output.methodology_version !== null) {
        expect(output.methodology_version).toBe(METHODOLOGY_VERSION);
      }
      expect(output.sources.length).toBeGreaterThan(0);
      for (const id of output.sources) expect(ids.has(id)).toBe(true);
    }
  });

  it("gives every source a location, a date and a licence or licence status", () => {
    const ids = manifest.sources.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const source of manifest.sources) {
      const where = source.url ?? source.source ?? source.bucket ?? source.file;
      expect(where, source.id).toBeTruthy();
      const when =
        source.download_date ??
        source.access_date ??
        source.observed_on ??
        source.compiled_on ??
        source.release_published;
      expect(String(when), source.id).toMatch(ISO_DATE);
      const licence = source.licence ?? source.licence_note;
      expect(
        typeof licence === "string" && licence.length > 10,
        source.id,
      ).toBe(true);
    }
  });

  it("records the boundary source for the map (RULES.md §9)", () => {
    const polygons = manifest.sources.find(
      (source) => source.id === "lgd-district-polygons",
    );
    expect(polygons?.source).toBe("LGD / Bharatmaps");
    expect(manifest.boundary_depiction).toMatch(/LGD/);
  });

  it("has a full IMD entry covering the 1991-2020 baseline", () => {
    const imd = manifest.sources.find((source) => source.id === "imd-gridded");
    expect(JSON.stringify(imd?.years)).toMatch(/1991-2020/);
    expect(JSON.stringify(imd?.url)).toMatch(/imdpune\.gov\.in/);
    expect(
      manifest.sources.some((source) => source.id === "imd-event-windows"),
    ).toBe(false);
  });

  it("has the LGD master count within ±2% of the master list (TESTING.md)", () => {
    const master = manifest.sources.find(
      (source) => source.id === "lgd-district-list",
    );
    const expected = Number(master?.row_count);
    const scores = manifest.outputs.find((output) =>
      output.file.endsWith("hazard_scores.v0.1.json"),
    );
    expect(expected).toBe(790);
    expect(
      Math.abs((scores?.lgd_master_districts ?? 0) - expected) / expected,
    ).toBeLessThanOrEqual(0.02);
  });

  it("labels every synthetic output and records the population source", () => {
    const synthetic = manifest.outputs.filter((output) =>
      output.file.startsWith("public/data/synthetic/"),
    );
    expect(synthetic.map((output) => output.file).sort()).toEqual([
      "public/data/synthetic/README.md",
      "public/data/synthetic/aggregated.v0.1.csv",
      "public/data/synthetic/dpd_history.v0.1.csv",
      "public/data/synthetic/loans.v0.1.csv",
      "public/data/synthetic/policies.v0.1.csv",
    ]);
    for (const output of synthetic) {
      expect(output.label).toMatch(
        /^Synthetic, illustrative, not representative of any institution\./,
      );
    }
    const population = manifest.sources.find(
      (source) => source.id === "ghsl-pop-2020",
    );
    expect(String(population?.licence)).toMatch(/CC BY 4\.0/);
  });

  it("records the toolchain with no drift from requirements.txt", () => {
    expect(manifest.toolchain.python).toMatch(/^3\.11\./);
    expect(manifest.toolchain.packages.imdlib).toBe("0.4.0");
    expect(manifest.toolchain.requirements_mismatches).toEqual([]);
    expect(manifest.build.built_from_commit).toMatch(/^[0-9a-f]{40}$/);
  });
});
