/**
 * Loaders for the static data in public/data (ROADMAP 3.1, ADR-046). Each one fetches a
 * same-origin file, checks it against its Zod schema and the app's methodology version,
 * and returns typed data. `fetcher` is injectable so tests run without a server.
 * Nothing here sends portfolio data anywhere: the demo files are read, never written.
 */
import Papa from "papaparse";
import { feature } from "topojson-client";
import { DATA_FILES, METHODOLOGY_VERSION } from "@/config";
import {
  DistrictsTopologySchema,
  DpdRowSchema,
  HazardDailyEventsFileSchema,
  HazardScoresFileSchema,
  LoanRowSchema,
  ManifestSchema,
  PolicyRowSchema,
} from "@/data/schemas";
import type {
  DistrictHazard,
  DpdRow,
  HazardDailyEventsFile,
  Loan,
  LoanRow,
  Manifest,
  Policy,
  PolicyRow,
} from "@/data/schemas";

export type Fetcher = (url: string) => Promise<Response>;

export type DataLoadErrorKind = "network" | "invalid" | "version";

/** A file could not be loaded (network), read (invalid) or matched to this build (version). */
export class DataLoadError extends Error {
  readonly kind: DataLoadErrorKind;
  readonly file: string;
  /** The message without the file name, so the error can be rebuilt after a worker hop. */
  readonly detail: string;
  constructor(kind: DataLoadErrorKind, file: string, message: string) {
    super(`${file}: ${message}`);
    this.name = "DataLoadError";
    this.kind = kind;
    this.file = file;
    this.detail = message;
  }
}

const defaultFetcher: Fetcher = (url) => fetch(url);

async function fetchText(fetcher: Fetcher, file: string): Promise<string> {
  let response: Response;
  try {
    response = await fetcher(file);
  } catch (e) {
    throw new DataLoadError("network", file, (e as Error).message);
  }
  if (!response.ok) {
    throw new DataLoadError("network", file, `HTTP ${response.status}`);
  }
  return response.text();
}

async function fetchJson(fetcher: Fetcher, file: string): Promise<unknown> {
  const text = await fetchText(fetcher, file);
  try {
    return JSON.parse(text);
  } catch {
    throw new DataLoadError("invalid", file, "not valid JSON");
  }
}

/** First few Zod issues as one line, e.g. "districts.0.district_code: …". */
function issues(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): string {
  return error.issues
    .slice(0, 3)
    .map((i) => `${i.path.map(String).join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

function checkVersion(file: string, found: string): void {
  if (found !== METHODOLOGY_VERSION) {
    throw new DataLoadError(
      "version",
      file,
      `methodology ${found}, this build expects ${METHODOLOGY_VERSION}`,
    );
  }
}

/**
 * CSV text → one record per row, keyed by header. Cells stay strings (the row schemas
 * read them); blank lines are skipped. Throws on a malformed file.
 */
export function parseCsv(text: string, file = "CSV"): Record<string, string>[] {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
  });
  const error = result.errors[0];
  if (error) {
    const row = error.row === undefined ? "" : ` (data row ${error.row + 1})`;
    throw new DataLoadError("invalid", file, `${error.message}${row}`);
  }
  return result.data;
}

/** A parsed row with an LGD code → the engine's Loan / Policy (name columns dropped). */
function withCode<T extends LoanRow | PolicyRow>(
  row: T,
  file: string,
  index: number,
): Omit<T, "district_code" | "district_name" | "state_name"> & {
  district_code: string;
} {
  const { district_code, district_name, state_name, ...rest } = row;
  void district_name;
  void state_name;
  if (district_code === undefined) {
    throw new DataLoadError(
      "invalid",
      file,
      `data row ${index + 1}: no district_code (names are matched in the upload flow, 3.6)`,
    );
  }
  return { ...rest, district_code };
}

function parseRows<S extends typeof LoanRowSchema | typeof PolicyRowSchema>(
  schema: S,
  records: Record<string, string>[],
  file: string,
) {
  return records.map((record, i) => {
    const parsed = schema.safeParse(record);
    if (!parsed.success) {
      throw new DataLoadError(
        "invalid",
        file,
        `data row ${i + 1}: ${issues(parsed.error)}`,
      );
    }
    return withCode(parsed.data, file, i);
  });
}

/** Demo / template loan CSV text → engine loans. Every row must be valid and coded. */
export function loansFromCsv(text: string, file = "loans CSV"): Loan[] {
  return parseRows(LoanRowSchema, parseCsv(text, file), file) as Loan[];
}

/** Demo / template policy CSV text → engine policies. Every row must be valid and coded. */
export function policiesFromCsv(text: string, file = "policies CSV"): Policy[] {
  return parseRows(PolicyRowSchema, parseCsv(text, file), file) as Policy[];
}

/** manifest.json; its methodology version must match this build (ARCHITECTURE §5). */
export async function loadManifest(
  fetcher: Fetcher = defaultFetcher,
): Promise<Manifest> {
  const file = DATA_FILES.manifest;
  const parsed = ManifestSchema.safeParse(await fetchJson(fetcher, file));
  if (!parsed.success) {
    throw new DataLoadError("invalid", file, issues(parsed.error));
  }
  checkVersion(file, parsed.data.methodology_version);
  return parsed.data;
}

/** hazard_scores: the per-district scores the engine reads. */
export async function loadHazardScores(
  fetcher: Fetcher = defaultFetcher,
): Promise<DistrictHazard[]> {
  const file = DATA_FILES.hazardScores;
  const parsed = HazardScoresFileSchema.safeParse(
    await fetchJson(fetcher, file),
  );
  if (!parsed.success) {
    throw new DataLoadError("invalid", file, issues(parsed.error));
  }
  checkVersion(file, parsed.data.methodology_version);
  return parsed.data.districts;
}

/**
 * hazard_daily_events: dated daily hazard for the Backtest Lab presets (METHODOLOGY §12.1).
 * Returned whole; the backtest engine keeps only records dated on or before each flag date.
 */
export async function loadHazardDailyEvents(
  fetcher: Fetcher = defaultFetcher,
): Promise<HazardDailyEventsFile> {
  const file = DATA_FILES.hazardDailyEvents;
  const parsed = HazardDailyEventsFileSchema.safeParse(
    await fetchJson(fetcher, file),
  );
  if (!parsed.success) {
    throw new DataLoadError("invalid", file, issues(parsed.error));
  }
  checkVersion(file, parsed.data.methodology_version);
  return parsed.data;
}

/** Demo / template DPD history CSV text → rows (§12.5). Every row must be valid. */
export function dpdFromCsv(text: string, file = "DPD history CSV"): DpdRow[] {
  return parseCsv(text, file).map((record, i) => {
    const parsed = DpdRowSchema.safeParse(record);
    if (!parsed.success) {
      throw new DataLoadError(
        "invalid",
        file,
        `data row ${i + 1}: ${issues(parsed.error)}`,
      );
    }
    return parsed.data;
  });
}

/** The demo DPD history (synthetic, planted heat effect: METHODOLOGY §12.5). */
export async function loadDemoDpd(
  fetcher: Fetcher = defaultFetcher,
): Promise<DpdRow[]> {
  const file = DATA_FILES.demoDpd;
  return dpdFromCsv(await fetchText(fetcher, file), file);
}

export type BacktestFiles = {
  events: HazardDailyEventsFile;
  dpd: DpdRow[];
};

/** What the Backtest Lab needs: the dated event windows and the demo DPD history. */
export async function loadBacktestFiles(
  fetcher: Fetcher = defaultFetcher,
): Promise<BacktestFiles> {
  const [events, dpd] = await Promise.all([
    loadHazardDailyEvents(fetcher),
    loadDemoDpd(fetcher),
  ]);
  return { events, dpd };
}

/** Properties of a district boundary (`districts.topo.json`). */
export type DistrictShapeProps = {
  /** null for outline-only areas (ADR-025), never analysed. */
  district_code: string | null;
  district_name: string;
  state_name: string;
  state_code: string | null;
  on_lgd_master: boolean;
  in_analysis: boolean;
};

type Position = number[];
/** A district as GeoJSON (the subset Leaflet reads; written here to avoid two type packages). */
export type DistrictShape = {
  type: "Feature";
  id?: string | number;
  properties: DistrictShapeProps;
  geometry:
    | { type: "Polygon"; coordinates: Position[][] }
    | { type: "MultiPolygon"; coordinates: Position[][][] };
};
export type DistrictShapes = {
  type: "FeatureCollection";
  features: DistrictShape[];
};

/** District boundaries, TopoJSON → GeoJSON (only the map needs them; ≈ 2.9 MB). */
export async function loadBoundaries(
  fetcher: Fetcher = defaultFetcher,
): Promise<DistrictShapes> {
  const file = DATA_FILES.boundaries;
  const parsed = DistrictsTopologySchema.safeParse(
    await fetchJson(fetcher, file),
  );
  if (!parsed.success) {
    throw new DataLoadError("invalid", file, issues(parsed.error));
  }
  type Topo = Parameters<typeof feature>[0];
  const topology = parsed.data as unknown as Topo;
  return feature(
    topology,
    topology.objects.districts!,
  ) as unknown as DistrictShapes;
}

export type Portfolio = { loans: Loan[]; policies: Policy[] };

/** The synthetic demo portfolio (loans and policies). */
export async function loadDemoPortfolio(
  fetcher: Fetcher = defaultFetcher,
): Promise<Portfolio> {
  const [loans, policies] = await Promise.all([
    fetchText(fetcher, DATA_FILES.demoLoans).then((t) =>
      loansFromCsv(t, DATA_FILES.demoLoans),
    ),
    fetchText(fetcher, DATA_FILES.demoPolicies).then((t) =>
      policiesFromCsv(t, DATA_FILES.demoPolicies),
    ),
  ]);
  return { loans, policies };
}

export type StartupData = {
  manifest: Manifest;
  hazard: DistrictHazard[];
  demo: Portfolio;
};

/** Everything the app needs at start, loaded in parallel. Rejects with a DataLoadError. */
export async function loadStartupData(
  fetcher: Fetcher = defaultFetcher,
): Promise<StartupData> {
  const [manifest, hazard, demo] = await Promise.all([
    loadManifest(fetcher),
    loadHazardScores(fetcher),
    loadDemoPortfolio(fetcher),
  ]);
  return { manifest, hazard, demo };
}
