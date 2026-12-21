import { describe, expect, it } from "vitest";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import {
  AGGREGATE_TOOL_DEFINITIONS,
  executeAggregateTool,
  PROVIDER_TOOL_DEFINITIONS,
} from "@/lib/llm/tools";

type Params = {
  properties: Record<string, { type: unknown; enum?: unknown[] }>;
  required?: string[];
};

describe("provider tool definitions (ADR-082)", () => {
  it("every optional parameter also accepts null; required ones do not", () => {
    PROVIDER_TOOL_DEFINITIONS.forEach((tool, i) => {
      const base = AGGREGATE_TOOL_DEFINITIONS[i]!.function
        .parameters as unknown as Params;
      const sent = tool.function.parameters as unknown as Params;
      expect(tool.function.name).toBe(
        AGGREGATE_TOOL_DEFINITIONS[i]!.function.name,
      );
      expect(Object.keys(sent.properties)).toEqual(
        Object.keys(base.properties),
      );
      for (const [key, schema] of Object.entries(sent.properties)) {
        const required = (base.required ?? []).includes(key);
        if (required) {
          expect(schema).toEqual(base.properties[key]);
          continue;
        }
        expect(schema.type).toEqual([base.properties[key]!.type, "null"]);
        if (base.properties[key]!.enum) {
          expect(schema.enum).toEqual([...base.properties[key]!.enum!, null]);
        }
      }
    });
  });

  it("the band filter that failed live now allows null", () => {
    const top = PROVIDER_TOOL_DEFINITIONS.find(
      (t) => t.function.name === "getTopDistricts",
    )!.function.parameters as unknown as Params;
    expect(top.properties.band!.enum).toContain(null);
  });

  it("a null argument means not given", () => {
    const hazard = [
      districtHazard("101", { heat: 80, rain: 20, cyclone: 0 }),
      districtHazard("102", { heat: 30, rain: 75, cyclone: 0 }),
    ];
    const engine = runEngine({
      hazard,
      loans: [
        loan({ district_code: "101", ead_inr: 1e8 }),
        loan({ district_code: "102", ead_inr: 5e7 }),
      ],
      policies: [],
      context: { mode: "chronic", horizon: "baseline", scenario: "delayed" },
      meta: { dataVersion: "test", computedAt: "2026-01-01T00:00:00.000Z" },
    });
    const ctx = { engine, hazard };
    const withNulls = executeAggregateTool(
      "getTopDistricts",
      { limit: 2, band: null, peril: null, segment: null, sort: null },
      ctx,
    ) as { districts: unknown[]; filters: unknown };
    const plain = executeAggregateTool(
      "getTopDistricts",
      { limit: 2 },
      ctx,
    ) as {
      districts: unknown[];
      filters: unknown;
    };
    expect(withNulls.districts).toEqual(plain.districts);
    expect(withNulls.districts).toHaveLength(2);
    expect(withNulls.filters).toEqual({ limit: 2 });
  });
});
