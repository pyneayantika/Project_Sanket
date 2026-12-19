import { describe, expect, it } from "vitest";
import {
  REGULATORY_MAPPINGS,
  REGULATORY_SOURCES,
  SANKET_OUTPUTS,
  type RegulatoryMapping,
} from "@/config/regulatory-map";
import { regulatoryMatrix, regulatoryView, shortReference } from "./regulatory";

describe("shortReference", () => {
  it("keeps the part before the first colon", () => {
    expect(shortReference("Para 22: climate resilience")).toBe("Para 22");
    expect(shortReference("Annex 1, Strategy, enhanced: a: b")).toBe(
      "Annex 1, Strategy, enhanced",
    );
    expect(shortReference("No colon")).toBe("No colon");
  });
});

describe("regulatoryMatrix", () => {
  it("puts every mapping in exactly one cell", () => {
    const { sources, rows } = regulatoryMatrix();
    expect(rows).toHaveLength(SANKET_OUTPUTS.length);
    expect(sources).toBe(REGULATORY_SOURCES);
    const placed = rows.flatMap((r) => r.cells.flat()).map((m) => m.id);
    expect(placed.sort()).toEqual(REGULATORY_MAPPINGS.map((m) => m.id).sort());
    for (const row of rows) {
      row.cells.forEach((cell, i) =>
        cell.forEach((m) => {
          expect(m.output).toBe(row.output.id);
          expect(m.source).toBe(sources[i]!.id);
        }),
      );
    }
  });

  it("gives the hazard scores a cell under IFRS S2 and IRDAI", () => {
    const { sources, rows } = regulatoryMatrix();
    const hazard = rows.find((r) => r.output.id === "hazard")!;
    const at = (id: string) =>
      hazard.cells[sources.findIndex((s) => s.id === id)]!;
    expect(at("ifrs-s2").map((m) => m.id)).toEqual(["R-16"]);
    expect(at("irdai-cg-2024").map((m) => m.id)).toEqual(["R-09"]);
    expect(at("brsr")).toEqual([]);
  });
});

describe("regulatoryView", () => {
  it("lenders see RBI, Ind AS 109, IFRS S2 and BRSR, not IRDAI", () => {
    const { sections, notCovered } = regulatoryView("lenders");
    expect(sections.map((s) => s.source.id)).toEqual([
      "rbi-draft-2024",
      "rbi-nbfc-cc-2025",
      "ind-as-109",
      "ifrs-s2",
      "brsr",
    ]);
    expect(notCovered.map((n) => n.title)).toContain(
      "RBI NBFC Directions 2025, paras 6–19",
    );
    expect(notCovered.map((n) => n.title)).not.toContain(
      "IRDAI climate risk self-assessment",
    );
  });

  it("insurers see IRDAI, IFRS S2 and BRSR, not RBI", () => {
    const { sections, notCovered } = regulatoryView("insurers");
    expect(sections.map((s) => s.source.id)).toEqual([
      "irdai-cg-2024",
      "ifrs-s2",
      "brsr",
    ]);
    expect(notCovered.map((n) => n.title)).toContain(
      "IRDAI climate risk self-assessment",
    );
  });

  it("orders rows by output, as the outputs are listed", () => {
    const { sections } = regulatoryView("lenders");
    const rbi = sections[0]!.rows.map((r) => r.output.id);
    expect(rbi).toEqual([
      "hazard",
      "scenarios",
      "creditOverlay",
      "creditOverlay",
      "exposureBands",
      "assumptions",
    ]);
  });

  it("throws on a mapping to an unknown output", () => {
    const bad = [
      {
        ...REGULATORY_MAPPINGS[0]!,
        output: "nope",
      } as unknown as RegulatoryMapping,
    ];
    expect(() => regulatoryView("lenders", bad)).toThrow("unknown output nope");
  });
});
