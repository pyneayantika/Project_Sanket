// @vitest-environment node
/**
 * Data loaders (ROADMAP 3.1): the committed files load and check out; every failure
 * becomes a DataLoadError of the right kind. Files are served from disk by a fake fetcher.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_FILES, METHODOLOGY_VERSION } from "@/config";
import {
  DataLoadError,
  dpdFromCsv,
  loadDemoDpd,
  loadDemoPortfolio,
  loadHazardDailyEvents,
  loadHazardScores,
  loadManifest,
  loadStartupData,
  loansFromCsv,
  parseCsv,
  policiesFromCsv,
} from "@/data/loaders";
import type { Fetcher } from "@/data/loaders";

const publicDir = path.resolve(import.meta.dirname, "../../public");

/** Serves public/ like the Next.js static server; `override` replaces a file's body. */
function diskFetcher(override: Record<string, string | number> = {}): Fetcher {
  return async (url) => {
    const o = override[url];
    if (typeof o === "number") return new Response("", { status: o });
    if (typeof o === "string") return new Response(o);
    return new Response(readFileSync(path.join(publicDir, url), "utf-8"));
  };
}

const manifestText = readFileSync(
  path.join(publicDir, DATA_FILES.manifest),
  "utf-8",
);

async function rejection(p: Promise<unknown>): Promise<DataLoadError> {
  const e = await p.then(
    () => {
      throw new Error("expected a rejection");
    },
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(DataLoadError);
  return e as DataLoadError;
}

describe("loaders on the committed files", () => {
  it("every JSON and CSV in DATA_FILES is a manifest output (hashes: manifest contract test)", () => {
    const manifest = JSON.parse(manifestText) as {
      outputs: { file: string }[];
    };
    const outputs = new Set(manifest.outputs.map((o) => o.file));
    const files = Object.values(DATA_FILES).filter(
      (f) => /\.(json|csv)$/.test(f) && f !== DATA_FILES.manifest,
    );
    expect(files).toContain(DATA_FILES.hazardDailyEvents);
    expect(files).toContain(DATA_FILES.demoDpd);
    for (const file of files) expect(outputs, file).toContain(`public${file}`);
  });

  it(
    "load the manifest, hazard scores and demo portfolio, consistent with each other",
    { timeout: 30_000 },
    async () => {
      const { manifest, hazard, demo } = await loadStartupData(diskFetcher());
      expect(manifest.methodology_version).toBe(METHODOLOGY_VERSION);
      const records = (file: string) =>
        manifest.outputs.find((o) => o.file === `public${file}`)?.records;
      expect(hazard).toHaveLength(records(DATA_FILES.hazardScores)!);
      expect(demo.loans).toHaveLength(records(DATA_FILES.demoLoans)!);
      expect(demo.policies).toHaveLength(records(DATA_FILES.demoPolicies)!);
      const codes = new Set(hazard.map((d) => d.district_code));
      for (const r of [...demo.loans, ...demo.policies]) {
        expect(codes.has(r.district_code)).toBe(true);
        expect(r).not.toHaveProperty("district_name");
        expect(r).not.toHaveProperty("state_name");
      }
    },
  );

  it("only fetch the data files, same-origin paths", async () => {
    const urls: string[] = [];
    const inner = diskFetcher();
    await loadStartupData((url) => {
      urls.push(url);
      return inner(url);
    });
    expect(urls.sort()).toEqual(
      [
        DATA_FILES.manifest,
        DATA_FILES.hazardScores,
        DATA_FILES.demoLoans,
        DATA_FILES.demoPolicies,
      ].sort(),
    );
    for (const u of urls) expect(u.startsWith("/data/")).toBe(true);
  });
});

describe("failures", () => {
  it("HTTP error and a failed request are network errors naming the file", async () => {
    const e1 = await rejection(
      loadHazardScores(diskFetcher({ [DATA_FILES.hazardScores]: 404 })),
    );
    expect(e1.kind).toBe("network");
    expect(e1.file).toBe(DATA_FILES.hazardScores);
    expect(e1.message).toContain("HTTP 404");
    const e2 = await rejection(
      loadManifest(() => Promise.reject(new TypeError("offline"))),
    );
    expect(e2.kind).toBe("network");
    expect(e2.message).toContain("offline");
  });

  it("broken JSON and a file that fails its schema are invalid", async () => {
    const e1 = await rejection(
      loadManifest(diskFetcher({ [DATA_FILES.manifest]: "{not json" })),
    );
    expect(e1.kind).toBe("invalid");
    const e2 = await rejection(
      loadHazardScores(
        diskFetcher({
          [DATA_FILES.hazardScores]: JSON.stringify({
            methodology_version: METHODOLOGY_VERSION,
          }),
        }),
      ),
    );
    expect(e2.kind).toBe("invalid");
    expect(e2.message).toMatch(/perils_included|districts/);
  });

  it("a manifest or hazard file from another methodology version is a version error", async () => {
    const old = manifestText.replace(
      `"methodology_version": "${METHODOLOGY_VERSION}"`,
      '"methodology_version": "v0.1"',
    );
    const e1 = await rejection(
      loadManifest(diskFetcher({ [DATA_FILES.manifest]: old })),
    );
    expect(e1.kind).toBe("version");
    expect(e1.message).toContain(`expects ${METHODOLOGY_VERSION}`);

    const hazard = JSON.parse(
      readFileSync(path.join(publicDir, DATA_FILES.hazardScores), "utf-8"),
    ) as Record<string, unknown>;
    const e2 = await rejection(
      loadHazardScores(
        diskFetcher({
          [DATA_FILES.hazardScores]: JSON.stringify({
            ...hazard,
            methodology_version: "v9.9",
          }),
        }),
      ),
    );
    expect(e2.kind).toBe("version");
  });

  it("a bad demo row stops the load and names the row", async () => {
    const loans =
      "loan_id,entity,segment,district_code,ead_inr,pd_base,lgd_base,secured,collateral_insured\n" +
      "L1,NBFC,NBFC_MSME,535,1000,0.02,0.5,false,false\n" +
      "L2,NBFC,NBFC_MSME,535,-5,0.02,0.5,false,false\n";
    const e = await rejection(
      loadDemoPortfolio(diskFetcher({ [DATA_FILES.demoLoans]: loans })),
    );
    expect(e.kind).toBe("invalid");
    expect(e.message).toMatch(/data row 2: ead_inr/);
  });
});

describe("backtest data (ROADMAP 4.5.3)", () => {
  it("loads the dated event windows and the demo DPD history", async () => {
    const events = await loadHazardDailyEvents(diskFetcher());
    expect(events.windows.map((w) => w.id)).toEqual([
      "heat_2024",
      "chennai_floods_2023",
    ]);
    const dpd = await loadDemoDpd(diskFetcher());
    expect(dpd).toHaveLength(67_800);
    expect(dpd[0]).toEqual({
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "1",
      month: "2023-01",
      exposure_inr: 2_280_976,
      dpd30_rate: 0.00938,
    });
  });

  it("an event file that fails its schema or version is rejected", async () => {
    const e1 = await rejection(
      loadHazardDailyEvents(
        diskFetcher({
          [DATA_FILES.hazardDailyEvents]: JSON.stringify({
            methodology_version: METHODOLOGY_VERSION,
          }),
        }),
      ),
    );
    expect(e1.kind).toBe("invalid");
    const events = JSON.parse(
      readFileSync(path.join(publicDir, DATA_FILES.hazardDailyEvents), "utf-8"),
    ) as Record<string, unknown>;
    const e2 = await rejection(
      loadHazardDailyEvents(
        diskFetcher({
          [DATA_FILES.hazardDailyEvents]: JSON.stringify({
            ...events,
            methodology_version: "v9.9",
          }),
        }),
      ),
    );
    expect(e2.kind).toBe("version");
  });

  it("a bad DPD row names the row", () => {
    const csv =
      "entity,segment,district_code,month,exposure_inr,dpd30_rate\n" +
      "NBFC,NBFC_MSME,1,2024-01,100,0.02\n" +
      "NBFC,NBFC_MSME,1,2024-13,100,0.02\n";
    expect(() => dpdFromCsv(csv)).toThrow(/data row 2: month/);
  });
});

describe("CSV reading", () => {
  const header =
    "loan_id,entity,segment,district_code,district_name,state_name,ead_inr,pd_base,lgd_base,secured,collateral_insured";

  it("parses quoted cells and skips blank lines", () => {
    expect(parseCsv('a,b\n"x, y",2\n\n3,"4"\n')).toEqual([
      { a: "x, y", b: "2" },
      { a: "3", b: "4" },
    ]);
  });

  it("rejects a malformed file", () => {
    expect(() => parseCsv('a,b\n"open,2\n', "f.csv")).toThrow(DataLoadError);
  });

  it("applies the segment default for a blank secured flag and drops name columns", () => {
    const [loan] = loansFromCsv(
      `${header}\nL1,HFC,HFC_HOME,535,Somewhere,Some State,1000,0.02,0.3,,\n`,
    );
    expect(loan).toEqual({
      loan_id: "L1",
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "535",
      ead_inr: 1000,
      pd_base: 0.02,
      lgd_base: 0.3,
      secured: true,
      collateral_insured: false,
    });
  });

  it("needs an LGD code: names alone are matched later, in the upload flow", () => {
    expect(() =>
      loansFromCsv(
        `${header}\nL1,NBFC,NBFC_MSME,,Somewhere,Some State,1000,0.02,0.5,false,false\n`,
      ),
    ).toThrow(/data row 1: no district_code/);
  });

  it("reads policies", () => {
    expect(
      policiesFromCsv(
        "policy_id,entity,segment,district_code,sum_insured_inr\nP1,GI,GI_MOTOR,97,500000\n",
      ),
    ).toEqual([
      {
        policy_id: "P1",
        entity: "GI",
        segment: "GI_MOTOR",
        district_code: "97",
        sum_insured_inr: 500000,
      },
    ]);
  });
});

describe("boundaries", () => {
  it("turn the committed TopoJSON into GeoJSON features with codes", async () => {
    const { loadBoundaries } = await import("@/data/loaders");
    const shapes = await loadBoundaries(diskFetcher());
    expect(shapes.type).toBe("FeatureCollection");
    expect(shapes.features).toHaveLength(775);
    const analysed = shapes.features.filter((f) => f.properties.in_analysis);
    expect(analysed).toHaveLength(773);
    for (const f of analysed) {
      expect(f.properties.district_code).toMatch(/^\d+$/);
      expect(["Polygon", "MultiPolygon"]).toContain(f.geometry.type);
    }
    // Every analysed shape has a hazard record.
    const hazard = await loadHazardScores(diskFetcher());
    const codes = new Set(hazard.map((d) => d.district_code));
    for (const f of analysed)
      expect(codes.has(f.properties.district_code!)).toBe(true);
  });

  it("reject a file that is not the district topology", async () => {
    const { loadBoundaries } = await import("@/data/loaders");
    const e = await rejection(
      loadBoundaries(
        diskFetcher({
          [DATA_FILES.boundaries]: '{"type":"FeatureCollection"}',
        }),
      ),
    );
    expect(e.kind).toBe("invalid");
  });
});
