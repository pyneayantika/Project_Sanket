/**
 * Upload row schemas (ROADMAP 2.1): DATA.md §3.2–3.5, TESTING.md V-01, V-03, V-06.
 * File-level rules (percent columns, DPD length, blocked columns) are tested in
 * upload-rules.test.ts and privacy.test.ts.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  BETA,
  ENTITIES,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  PERILS,
  SCENARIO_PROXIES,
  SCENARIOS,
  SEGMENTS,
} from "@/config";
import {
  ALL_SEGMENTS,
  AggregatedRowSchema,
  DpdRowSchema,
  EngineContextSchema,
  INSURANCE_ENTITIES,
  LENDING_ENTITIES,
  LoanRowSchema,
  PolicyRowSchema,
  ROW_SCHEMAS,
} from "@/data/schemas";
import { TEMPLATES } from "@/data/templates";

/** A valid loan row as it arrives from a CSV parser: every cell a string. */
const loan = (overrides: Record<string, string> = {}) => ({
  loan_id: "L-1",
  entity: "NBFC",
  segment: "NBFC_MSME",
  district_code: "535",
  ead_inr: "2117272",
  pd_base: "0.0249",
  lgd_base: "0.694",
  secured: "false",
  collateral_insured: "false",
  ...overrides,
});

/** Messages of a failed parse, as `path: message`. */
function errors(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}): string[] {
  if (result.success) return [];
  return result.error!.issues.map(
    (i) => `${i.path.map(String).join(".")}: ${i.message}`,
  );
}

describe("zod configuration", () => {
  it("never compiles validators with eval (the CSP blocks it; ADR-072)", () => {
    expect(z.config().jitless).toBe(true);
  });
});

describe("row schemas follow the templates", () => {
  it.each(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[])(
    "%s: schema columns are the template columns",
    (key) => {
      const spec = TEMPLATES[key];
      const templateColumns = [
        ...spec.columns,
        ...("alternativeColumns" in spec ? spec.alternativeColumns : []),
      ].map((c) => c.name);
      const schema = ROW_SCHEMAS[key];
      const shape = "shape" in schema ? schema.shape : schema.in.shape;
      expect(Object.keys(shape).sort()).toEqual([...templateColumns].sort());
    },
  );

  it.each(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[])(
    "%s: enum columns accept exactly the template's allowed values",
    (key) => {
      for (const column of TEMPLATES[key].columns) {
        if (!("allowed" in column)) continue;
        const values = column.allowed as readonly string[];
        if (column.name === "entity") {
          const expected =
            key === "policies"
              ? INSURANCE_ENTITIES
              : key === "aggregated"
                ? ENTITIES
                : LENDING_ENTITIES;
          expect([...values]).toEqual([...expected]);
        }
        if (column.name === "segment") {
          const expected =
            key === "policies"
              ? INSURANCE_SEGMENTS
              : key === "aggregated"
                ? ALL_SEGMENTS
                : LENDING_SEGMENTS;
          expect([...values]).toEqual([...expected]);
        }
      }
    },
  );

  it("perils and scenarios match the coefficient and proxy tables", () => {
    for (const segment of LENDING_SEGMENTS) {
      expect(Object.keys(BETA[segment]).sort()).toEqual([...PERILS].sort());
    }
    expect(Object.keys(SCENARIO_PROXIES).sort()).toEqual([...SCENARIOS].sort());
  });
});

describe("loan rows (DATA.md §3.2)", () => {
  it("V-01: a valid row parses to numbers and booleans", () => {
    expect(LoanRowSchema.parse(loan())).toEqual({
      loan_id: "L-1",
      entity: "NBFC",
      segment: "NBFC_MSME",
      district_code: "535",
      ead_inr: 2117272,
      pd_base: 0.0249,
      lgd_base: 0.694,
      secured: false,
      collateral_insured: false,
    });
  });

  it("accepts Excel cell types and trims spaces", () => {
    const row = LoanRowSchema.parse(
      loan({
        district_code: 535 as unknown as string,
        ead_inr: 100 as unknown as string,
        secured: " TRUE ",
        segment: " NBFC_2W ",
      }),
    );
    expect(row).toMatchObject({
      district_code: "535",
      ead_inr: 100,
      secured: true,
      segment: "NBFC_2W",
    });
  });

  it("V-03: a negative EAD rejects the row with a reason", () => {
    expect(errors(LoanRowSchema.safeParse(loan({ ead_inr: "-5" })))).toEqual([
      "ead_inr: must not be negative",
    ]);
  });

  it("V-06: an unknown segment rejects the row and lists the allowed values", () => {
    expect(
      errors(LoanRowSchema.safeParse(loan({ segment: "NBFC_GOLD" }))),
    ).toEqual([
      "segment: must be one of NBFC_MSME, NBFC_2W, NBFC_CONSUMER, HFC_HOME",
    ]);
  });

  it("blank is missing, never 0: a blank EAD or PD is required, not zero", () => {
    expect(
      errors(LoanRowSchema.safeParse(loan({ ead_inr: " ", pd_base: "" }))),
    ).toEqual(["ead_inr: required", "pd_base: required"]);
  });

  it("text in a number column is an error", () => {
    expect(
      errors(LoanRowSchema.safeParse(loan({ ead_inr: "12,00,000" }))),
    ).toEqual(["ead_inr: must be a number"]);
  });

  it("rates must be decimals in [0, 1] (the percent rule runs before, per column)", () => {
    expect(errors(LoanRowSchema.safeParse(loan({ pd_base: "3" })))).toEqual([
      "pd_base: must be between 0 and 1",
    ]);
    expect(errors(LoanRowSchema.safeParse(loan({ lgd_base: "-0.1" })))).toEqual(
      ["lgd_base: must be between 0 and 1"],
    );
  });

  it("the entity must hold the segment", () => {
    expect(
      errors(
        LoanRowSchema.safeParse(loan({ entity: "HFC", segment: "NBFC_2W" })),
      ),
    ).toEqual(["entity: segment NBFC_2W belongs to entity NBFC"]);
  });

  it("a district code, or both district and state name, is required", () => {
    const noCode = loan({ district_code: "" });
    expect(errors(LoanRowSchema.safeParse(noCode))).toEqual([
      "district_code: required, or give both district_name and state_name",
    ]);
    expect(
      errors(LoanRowSchema.safeParse({ ...noCode, district_name: "Pune" })),
    ).toHaveLength(1);
    expect(
      LoanRowSchema.safeParse({
        ...noCode,
        district_name: "Pune",
        state_name: "Maharashtra",
      }).success,
    ).toBe(true);
    expect(
      errors(LoanRowSchema.safeParse(loan({ district_code: "PN-01" }))),
    ).toEqual(["district_code: must be an LGD district code (digits only)"]);
  });

  it("blank secured uses the segment default; blank collateral_insured is false", () => {
    for (const segment of LENDING_SEGMENTS) {
      const entity = SEGMENTS[segment].entity;
      const row = LoanRowSchema.parse(
        loan({ segment, entity, secured: "", collateral_insured: "" }),
      );
      expect(row.secured).toBe(SEGMENTS[segment].securedByDefault);
      expect(row.collateral_insured).toBe(false);
    }
  });

  it("an explicit secured value overrides the default (V-15 warning is upload-rules)", () => {
    expect(
      LoanRowSchema.parse(loan({ segment: "NBFC_MSME", secured: "true" }))
        .secured,
    ).toBe(true);
    expect(
      LoanRowSchema.parse(
        loan({ entity: "HFC", segment: "HFC_HOME", secured: "false" }),
      ).secured,
    ).toBe(false);
  });

  it("'yes' is not a boolean", () => {
    expect(errors(LoanRowSchema.safeParse(loan({ secured: "yes" })))).toEqual([
      "secured: must be true or false",
    ]);
  });

  it("extra columns are dropped, never passed on", () => {
    const row = LoanRowSchema.parse({ ...loan(), branch: "X" });
    expect(row).not.toHaveProperty("branch");
  });

  it("property: any non-negative EAD and any decimal rate parse to the same numbers", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1e12 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (ead, rate) => {
          const row = LoanRowSchema.parse(
            loan({ ead_inr: String(ead), pd_base: String(rate) }),
          );
          return row.ead_inr === ead && row.pd_base === rate;
        },
      ),
    );
  });
});

describe("policy rows (DATA.md §3.3)", () => {
  const policy = (overrides: Record<string, string> = {}) => ({
    policy_id: "P-1",
    entity: "GI",
    segment: "GI_PROPERTY",
    district_code: "202",
    sum_insured_inr: "60779",
    ...overrides,
  });

  it("parses a valid row", () => {
    expect(PolicyRowSchema.parse(policy())).toEqual({
      policy_id: "P-1",
      entity: "GI",
      segment: "GI_PROPERTY",
      district_code: "202",
      sum_insured_inr: 60779,
    });
  });

  it("rejects a lending segment and a negative sum insured", () => {
    expect(
      errors(
        PolicyRowSchema.safeParse(
          policy({ segment: "HFC_HOME", sum_insured_inr: "-1" }),
        ),
      ),
    ).toEqual([
      "segment: must be one of GI_MOTOR, GI_PROPERTY",
      "sum_insured_inr: must not be negative",
    ]);
  });
});

describe("aggregated rows (DATA.md §3.4)", () => {
  it("lending rows need PD and LGD; insurance rows must leave them blank", () => {
    const lending = {
      entity: "NBFC",
      segment: "NBFC_2W",
      district_code: "1",
      exposure_inr: "1000",
      count: "",
      pd_base: "",
      lgd_base: "0.4",
    };
    expect(errors(AggregatedRowSchema.safeParse(lending))).toEqual([
      "pd_base: required for lending segments",
    ]);
    const insurance = {
      entity: "GI",
      segment: "GI_MOTOR",
      district_code: "1",
      exposure_inr: "2004979",
      count: "4",
      pd_base: "0.02",
      lgd_base: "",
    };
    expect(errors(AggregatedRowSchema.safeParse(insurance))).toEqual([
      "pd_base: must be blank for insurance segments",
    ]);
    expect(
      AggregatedRowSchema.parse({ ...insurance, pd_base: "" }),
    ).toMatchObject({ count: 4, exposure_inr: 2004979 });
  });

  it("count must be a whole number", () => {
    expect(
      errors(
        AggregatedRowSchema.safeParse({
          entity: "GI",
          segment: "GI_MOTOR",
          district_code: "1",
          exposure_inr: "1",
          count: "2.5",
        }),
      ),
    ).toEqual(["count: must be a whole number"]);
  });
});

describe("DPD rows (DATA.md §3.5)", () => {
  const dpd = (overrides: Record<string, string> = {}) => ({
    entity: "HFC",
    segment: "HFC_HOME",
    district_code: "1",
    month: "2023-01",
    exposure_inr: "2280976",
    dpd30_rate: "0.00938",
    ...overrides,
  });

  it("parses a valid row", () => {
    expect(DpdRowSchema.parse(dpd())).toMatchObject({
      month: "2023-01",
      dpd30_rate: 0.00938,
    });
  });

  it.each(["2023-13", "2023-1", "Jan-2023", "2023-01-01"])(
    "rejects month %s",
    (month) => {
      expect(errors(DpdRowSchema.safeParse(dpd({ month })))).toEqual([
        "month: must be a month as YYYY-MM",
      ]);
    },
  );

  it("insurance segments are not allowed", () => {
    expect(
      DpdRowSchema.safeParse(dpd({ entity: "GI", segment: "GI_MOTOR" }))
        .success,
    ).toBe(false);
  });
});

describe("engine context (ARCHITECTURE.md §4)", () => {
  it("accepts the configured horizons and scenarios only", () => {
    expect(
      EngineContextSchema.safeParse({
        mode: "chronic",
        horizon: "2050",
        scenario: "hothouse",
      }).success,
    ).toBe(true);
    expect(
      EngineContextSchema.safeParse({
        mode: "chronic",
        horizon: "2040",
        scenario: "hothouse",
      }).success,
    ).toBe(false);
  });
});
