/**
 * Zod schemas and types for every data file and upload row: DATA.md §3, ARCHITECTURE.md §4
 * (ROADMAP 2.1, ADR-035).
 *
 * Two kinds of schema:
 * - **Upload rows** (`LoanRowSchema`, `PolicyRowSchema`, `AggregatedRowSchema`,
 *   `DpdRowSchema`): one CSV/Excel row after column mapping. Cells arrive as strings (or
 *   numbers and booleans from Excel); blanks are missing, never 0. Column names and allowed
 *   values come from `TEMPLATES` (`src/data/templates.ts`); a test keeps them in step.
 * - **Static files** (`HazardScoresFileSchema`, `CycloneIndexFileSchema`,
 *   `HazardDailyEventsFileSchema`, `ManifestSchema`): the precomputed JSON in `public/data/`.
 *
 * Row schemas check one row. File-level rules run before them, in the upload step
 * (ROADMAP 3.6): the percent rule per column (`readRateColumn`), DPD history length
 * (`dpdCoverage`), blocked column names (`isForbiddenColumn`), unique ids and known district
 * codes. Rates here must already be decimals in [0, 1].
 */
import { z } from "zod";
import {
  BASELINE_SCENARIO,
  CONFIDENCE_LEVELS,
  ENTITIES,
  HAZARD,
  HORIZONS,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  PERILS,
  SCENARIOS,
  SEGMENTS,
} from "@/config";
import type { EntityCode, SegmentCode } from "@/config";

// No eval-compiled validators: the CSP blocks `eval`, and Zod's probe for it would log a CSP
// violation on every page (SECURITY.md §2, ADR-072). Validation is the same either way.
z.config({ jitless: true });

// ---------------------------------------------------------------------------
// Shared enums
// ---------------------------------------------------------------------------

export const PerilSchema = z.enum(PERILS);
export const HorizonSchema = z.enum(HORIZONS);
export const ScenarioSchema = z.enum(SCENARIOS);
export const ConfidenceSchema = z.enum(CONFIDENCE_LEVELS);
export const EntitySchema = z.enum(ENTITIES);

/** Entities that hold the given segments, in `ENTITIES` order. */
function entitiesOf(segments: readonly SegmentCode[]): EntityCode[] {
  const held = new Set(segments.map((s) => SEGMENTS[s].entity));
  return ENTITIES.filter((e) => held.has(e));
}

export const LENDING_ENTITIES = entitiesOf(LENDING_SEGMENTS);
export const INSURANCE_ENTITIES = entitiesOf(INSURANCE_SEGMENTS);
export const ALL_SEGMENTS = [
  ...LENDING_SEGMENTS,
  ...INSURANCE_SEGMENTS,
] as const satisfies readonly SegmentCode[];

// ---------------------------------------------------------------------------
// CSV cells
// ---------------------------------------------------------------------------

/** Blank strings and null are missing values (undefined), never 0 or false. */
function blankToUndefined(value: unknown): unknown {
  if (value === null) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return value;
}

const requiredOr = (message: string) => (issue: { input: unknown }) =>
  issue.input === undefined ? "required" : message;

/** A number cell: "1200", 1200 or "1.2e3". Text that is not a number is an error. */
const csvNumber = z.preprocess(
  (value) => {
    const v = blankToUndefined(value);
    if (typeof v !== "string") return v;
    const n = Number(v);
    return Number.isNaN(n) ? v : n;
  },
  z.number({ error: requiredOr("must be a number") }),
);

/** Rupee amount: whole or fractional rupees, never negative (TESTING V-03). */
const csvAmount = csvNumber.pipe(
  z.number().min(0, { error: "must not be negative" }),
);

/** Rate or probability as a decimal in [0, 1], after the percent rule (ADR-033). */
const csvRate = csvNumber.pipe(
  z
    .number()
    .min(0, { error: "must be between 0 and 1" })
    .max(1, { error: "must be between 0 and 1" }),
);

const csvCount = csvNumber.pipe(
  z
    .number()
    .int({ error: "must be a whole number" })
    .min(0, { error: "must not be negative" }),
);

/** `true` or `false`, any letter case. Blank is missing (the caller applies the default). */
const csvBoolean = z.preprocess(
  (value) => {
    const v = blankToUndefined(value);
    if (typeof v !== "string") return v;
    const lower = v.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    return v;
  },
  z.boolean({ error: requiredOr("must be true or false") }),
);

/** Free text, trimmed; blank is missing. */
const csvText = z.preprocess(
  blankToUndefined,
  z.string({ error: requiredOr("must be text") }),
);

/** LGD district code: digits only. Numbers from Excel are accepted ("535" or 535). */
const csvDistrictCode = z.preprocess(
  (value) => {
    const v = blankToUndefined(value);
    return typeof v === "number" ? String(v) : v;
  },
  z
    .string({ error: requiredOr("must be an LGD district code") })
    .regex(/^\d+$/, { error: "must be an LGD district code (digits only)" }),
);

/** Calendar month `YYYY-MM`. */
const csvMonth = z.preprocess(
  blankToUndefined,
  z
    .string({ error: requiredOr("must be a month as YYYY-MM") })
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: "must be a month as YYYY-MM" }),
);

/** Enum cell; the error lists the allowed values (TESTING V-06). */
function csvEnum<const T extends readonly [string, ...string[]]>(values: T) {
  const message = `must be one of ${values.join(", ")}`;
  return z.preprocess(
    blankToUndefined,
    z.enum(values, { error: requiredOr(message) }),
  );
}

/**
 * An optional cell. Blank must become undefined before `.optional()` sees it: Zod checks
 * for undefined ahead of the inner preprocess, so `csvX.optional()` would call "" required.
 */
function optionalCell<T extends z.ZodType>(schema: T) {
  return z.preprocess(blankToUndefined, schema.optional());
}

type Ctx = z.RefinementCtx;

/** The entity must be the one that holds the segment (SEGMENTS[segment].entity). */
function checkEntity(
  row: { entity: EntityCode; segment: SegmentCode },
  ctx: Ctx,
): void {
  const expected = SEGMENTS[row.segment].entity;
  if (row.entity !== expected) {
    ctx.addIssue({
      code: "custom",
      path: ["entity"],
      message: `segment ${row.segment} belongs to entity ${expected}`,
    });
  }
}

/** `district_code`, or both `district_name` and `state_name` (matched later with confirmation). */
function checkDistrict(
  row: { district_code?: string; district_name?: string; state_name?: string },
  ctx: Ctx,
): void {
  if (row.district_code !== undefined) return;
  if (row.district_name !== undefined && row.state_name !== undefined) return;
  ctx.addIssue({
    code: "custom",
    path: ["district_code"],
    message: "required, or give both district_name and state_name",
  });
}

// ---------------------------------------------------------------------------
// Upload rows (DATA.md §3.2–3.5)
// ---------------------------------------------------------------------------

export const LoanRowSchema = z
  .object({
    loan_id: csvText,
    entity: csvEnum(LENDING_ENTITIES as [EntityCode, ...EntityCode[]]),
    segment: csvEnum(LENDING_SEGMENTS),
    district_code: optionalCell(csvDistrictCode),
    district_name: optionalCell(csvText),
    state_name: optionalCell(csvText),
    ead_inr: csvAmount,
    pd_base: csvRate,
    lgd_base: csvRate,
    secured: optionalCell(csvBoolean),
    collateral_insured: optionalCell(csvBoolean),
  })
  .superRefine((row, ctx) => {
    checkEntity(row, ctx);
    checkDistrict(row, ctx);
  })
  .transform((row) => ({
    ...row,
    /** Blank → segment default (DATA.md §3.2, ADR-033). */
    secured: row.secured ?? SEGMENTS[row.segment].securedByDefault,
    collateral_insured: row.collateral_insured ?? false,
  }));

export const PolicyRowSchema = z
  .object({
    policy_id: csvText,
    entity: csvEnum(INSURANCE_ENTITIES as [EntityCode, ...EntityCode[]]),
    segment: csvEnum(INSURANCE_SEGMENTS),
    district_code: optionalCell(csvDistrictCode),
    district_name: optionalCell(csvText),
    state_name: optionalCell(csvText),
    sum_insured_inr: csvAmount,
  })
  .superRefine((row, ctx) => {
    checkEntity(row, ctx);
    checkDistrict(row, ctx);
  });

const LENDING = new Set<string>(LENDING_SEGMENTS);

export const AggregatedRowSchema = z
  .object({
    entity: csvEnum(ENTITIES),
    segment: csvEnum(ALL_SEGMENTS),
    district_code: csvDistrictCode,
    exposure_inr: csvAmount,
    count: optionalCell(csvCount),
    pd_base: optionalCell(csvRate),
    lgd_base: optionalCell(csvRate),
  })
  .superRefine((row, ctx) => {
    checkEntity(row, ctx);
    const lending = LENDING.has(row.segment);
    for (const key of ["pd_base", "lgd_base"] as const) {
      if (lending && row[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "required for lending segments",
        });
      }
      if (!lending && row[key] !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "must be blank for insurance segments",
        });
      }
    }
  });

export const DpdRowSchema = z
  .object({
    entity: csvEnum(LENDING_ENTITIES as [EntityCode, ...EntityCode[]]),
    segment: csvEnum(LENDING_SEGMENTS),
    district_code: csvDistrictCode,
    month: csvMonth,
    exposure_inr: csvAmount,
    dpd30_rate: csvRate,
  })
  .superRefine(checkEntity);

/** Template key → row schema. A test checks the keys match `TEMPLATES` columns. */
export const ROW_SCHEMAS = {
  loans: LoanRowSchema,
  policies: PolicyRowSchema,
  aggregated: AggregatedRowSchema,
  dpd_history: DpdRowSchema,
} as const;

export type LoanRow = z.output<typeof LoanRowSchema>;
export type PolicyRow = z.output<typeof PolicyRowSchema>;
export type AggregatedRow = z.output<typeof AggregatedRowSchema>;
export type DpdRow = z.output<typeof DpdRowSchema>;

/** Engine inputs: rows whose district has been resolved to an LGD code. */
export type Loan = Omit<
  LoanRow,
  "district_code" | "district_name" | "state_name"
> & { district_code: string };
export type Policy = Omit<
  PolicyRow,
  "district_code" | "district_name" | "state_name"
> & { district_code: string };

// ---------------------------------------------------------------------------
// Static files (public/data/)
// ---------------------------------------------------------------------------

const Score = z.number().min(HAZARD.scoreMin).max(HAZARD.scoreMax).nullable();
/** Missing only for an approved peril exclusion (ADR-023); never 0 in its place. */
const PerilScores = z.strictObject({
  heat: Score,
  rain: Score,
  cyclone: Score,
});
const FutureScores = z.strictObject({
  orderly: PerilScores,
  delayed: PerilScores,
  hothouse: PerilScores,
});

const Centroid = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
const DistrictCode = z.string().regex(/^\d+$/);

export const DistrictHazardSchema = z.strictObject({
  district_code: DistrictCode,
  district_name: z.string().min(1),
  state_name: z.string().min(1),
  /** [lon, lat]; null for a district inherited from its parent (ADR-025). */
  centroid: Centroid.nullable(),
  scores: z.strictObject({
    baseline: z.strictObject({ [BASELINE_SCENARIO]: PerilScores }),
    "2030": FutureScores,
    "2050": FutureScores,
  }),
  raw: z.record(
    PerilSchema,
    z.strictObject({
      baseline: z.number().min(0).nullable(),
      unit: z.string().min(1),
    }),
  ),
  confidence: ConfidenceSchema,
  inherited_from: z.array(DistrictCode).min(1).nullable(),
  on_lgd_master: z.boolean(),
  exceeds_baseline: z.record(PerilSchema, z.boolean()),
  partial_hazard: z.boolean(),
  excluded_perils: z.partialRecord(PerilSchema, z.string().min(1)),
});

export const HazardScoresFileSchema = z.strictObject({
  methodology_version: z.string().regex(/^v\d+\.\d+$/),
  perils_included: z.array(PerilSchema),
  perils_omitted: z.array(PerilSchema),
  cyclone_future_note: z.string(),
  districts: z.array(DistrictHazardSchema).min(1),
});

const CycloneWeightCategory = z.enum([
  "depression",
  "cyclonic-storm",
  "severe-cyclonic-storm",
  "very-severe-and-above",
]);

const CycloneTrack = z.strictObject({
  sid: z.string().min(1),
  season: z.number().int(),
  name: z.string(),
  max_wind_kmh: z.number().min(0),
  weight: z.number().min(0),
  closest_km: z.number().min(0),
});

/** Own polygon: the full track list. Inherited: parent mean only (ADR-025). */
const CycloneDistrict = z.union([
  z.strictObject({
    district_code: DistrictCode,
    district_name: z.string().min(1),
    state_name: z.string().min(1),
    centroid: Centroid,
    cyclone_index: z.number().min(0),
    tracks_within_radius: z.number().int().min(0),
    tracks_by_weight: z.record(CycloneWeightCategory, z.number().int().min(0)),
    tracks: z.array(CycloneTrack),
  }),
  z.strictObject({
    district_code: DistrictCode,
    district_name: z.string().min(1),
    state_name: z.string().min(1),
    centroid: z.null(),
    cyclone_index: z.number().min(0),
    inherited_from: z.array(DistrictCode).min(1),
  }),
]);

export const CycloneIndexFileSchema = z.strictObject({
  methodology_version: z.string().regex(/^v\d+\.\d+$/),
  peril: z.literal("cyclone"),
  metric: z.literal("cyclone_index"),
  unit: z.string(),
  definition: z.string(),
  wind_source: z.string(),
  weights: z.array(
    z.strictObject({
      category: CycloneWeightCategory,
      min_wind_kmh: z.number().nullable(),
      weight: z.number().min(0),
    }),
  ),
  future_multiplier_note: z.string(),
  source: z.strictObject({
    url: z.url(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    last_modified: z.string(),
  }),
  districts: z.array(CycloneDistrict).min(1),
});

const IsoDate = z.iso.date();
const Values = z.array(z.number().nullable());

export const HazardDailyEventsFileSchema = z.strictObject({
  methodology_version: z.string().regex(/^v\d+\.\d+$/),
  source: z.unknown(),
  point_in_time_rule: z.string(),
  district_codes: z.array(DistrictCode).min(1),
  inherited_from: z.record(DistrictCode, z.array(DistrictCode).min(1)),
  windows: z.array(
    z.strictObject({
      id: z.string().min(1),
      label: z.string(),
      peril: PerilSchema,
      variable: z.enum(["tmax", "rain"]),
      unit: z.enum(["degC", "mm/day"]),
      start: IsoDate,
      end: IsoDate,
      chronic_flag_date: IsoDate,
      nearest_cell_fills: z.record(z.string(), z.unknown()),
      days: z.array(z.strictObject({ date: IsoDate, values: Values })).min(1),
    }),
  ),
  monthly_hot_days: z.strictObject({
    threshold_c: z.number(),
    unit: z.string(),
    definition: z.string(),
    months: z.array(
      z.strictObject({
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        values: Values,
      }),
    ),
    climatology_1991_2020: z.array(
      z.strictObject({
        month: z.string().regex(/^(0[1-9]|1[0-2])$/),
        values: Values,
      }),
    ),
  }),
});

/**
 * Raw metrics behind the scores (tooltips, side panel). Identity fields are strict; the
 * per-peril source blocks are open, as their keys name sources and periods.
 */
export const HazardRawFileSchema = z.strictObject({
  methodology_version: z.string().regex(/^v\d+\.\d+$/),
  districts: z
    .array(
      z.strictObject({
        district_code: DistrictCode,
        district_name: z.string().min(1),
        state_name: z.string().min(1),
        confidence: ConfidenceSchema,
        heat_cells: z.number().int().min(0),
        rain_cells: z.number().int().min(0),
        fills: z.record(z.enum(["heat", "rain"]), z.unknown()),
        inherited_from: z.array(DistrictCode).min(1).nullable(),
        on_lgd_master: z.boolean(),
        dissolved: z.array(z.unknown()),
        heat: z.looseObject({ future: z.unknown() }),
        rain: z.looseObject({ future: z.unknown() }),
        cyclone: z.looseObject({
          unit: z.string(),
          future: z.record(z.string(), z.number().min(0)),
        }),
      }),
    )
    .min(1),
});

/**
 * District boundaries (TopoJSON, ADR-025). Arcs are checked by the map-layer contract;
 * here the properties each polygon carries. `district_code` null: outline only.
 */
export const DistrictsTopologySchema = z.looseObject({
  type: z.literal("Topology"),
  arcs: z.array(z.array(z.array(z.number()))),
  transform: z.strictObject({
    scale: z.tuple([z.number(), z.number()]),
    translate: z.tuple([z.number(), z.number()]),
  }),
  objects: z.strictObject({
    districts: z.strictObject({
      type: z.literal("GeometryCollection"),
      geometries: z
        .array(
          z.looseObject({
            type: z.enum(["Polygon", "MultiPolygon"]),
            properties: z.strictObject({
              district_code: DistrictCode.nullable(),
              district_name: z.string().min(1),
              state_name: z.string().min(1),
              state_code: z.string().regex(/^\d+$/).nullable(),
              on_lgd_master: z.boolean(),
              in_analysis: z.boolean(),
            }),
          }),
        )
        .min(1),
    }),
  }),
});

/** Forecast sample points (V1 early warning): one centroid and interior points per district. */
export const SamplePointsFileSchema = z.looseObject({
  type: z.literal("FeatureCollection"),
  features: z
    .array(
      z.strictObject({
        type: z.literal("Feature"),
        properties: z.strictObject({
          district_code: DistrictCode,
          kind: z.enum(["centroid", "interior"]),
          lon: z.number().min(-180).max(180),
          lat: z.number().min(-90).max(90),
        }),
        geometry: z.strictObject({
          type: z.literal("Point"),
          coordinates: z.tuple([z.number(), z.number()]),
        }),
      }),
    )
    .min(1),
});

/** Manifest (DATA.md §6). Open objects: provenance fields may grow; the core is checked. */
export const ManifestSchema = z.looseObject({
  methodology_version: z.string().regex(/^v\d+\.\d+$/),
  /** The data release (DATA_FILES.version); optional for manifests written before v0.1.1. */
  data_version: z
    .string()
    .regex(/^v\d+\.\d+(\.\d+)?$/)
    .optional(),
  generated_on: IsoDate,
  /** The public build ships demo data only (RULES.md §1). */
  data_mode: z.literal("demo"),
  mock: z.boolean(),
  build: z.looseObject({ built_from_commit: z.string().min(7) }),
  lgd_master_as_of: IsoDate,
  boundary_depiction: z.string().min(1),
  sources: z.array(z.looseObject({ id: z.string().min(1) })).min(1),
  outputs: z
    .array(
      z.looseObject({
        file: z.string().min(1),
        bytes_lf: z.number().int().min(0),
        sha256_lf: z.string().regex(/^[0-9a-f]{64}$/),
        /** null for files that carry no methodology values (boundaries, templates). */
        methodology_version: z.string().nullable(),
        records: z.number().int().min(0).optional(),
        produced_by: z.string().min(1),
        script_commit: z.string(),
        sources: z.array(z.string()),
      }),
    )
    .min(1),
  toolchain: z.looseObject({}),
});

export type DistrictHazard = z.output<typeof DistrictHazardSchema>;
export type HazardScoresFile = z.output<typeof HazardScoresFileSchema>;
export type CycloneIndexFile = z.output<typeof CycloneIndexFileSchema>;
export type HazardDailyEventsFile = z.output<
  typeof HazardDailyEventsFileSchema
>;
export type Manifest = z.output<typeof ManifestSchema>;
export type HazardRawFile = z.output<typeof HazardRawFileSchema>;
export type SamplePointsFile = z.output<typeof SamplePointsFileSchema>;

// ---------------------------------------------------------------------------
// Engine context (ARCHITECTURE.md §4). Outputs are typed with the engine (ROADMAP 2.5–2.7).
// ---------------------------------------------------------------------------

export const EngineContextSchema = z.strictObject({
  mode: z.enum(["chronic", "event"]),
  horizon: HorizonSchema,
  scenario: ScenarioSchema,
});

export type EngineContext = z.output<typeof EngineContextSchema>;
