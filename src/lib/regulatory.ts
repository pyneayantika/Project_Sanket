/**
 * Regulatory mapping views (PRD M9, METHODOLOGY §15, ADR-076). Pure: shapes the config into the
 * all-frameworks matrix and the per-regulator lists.
 */
import {
  REGULATORY_MAPPINGS,
  REGULATORY_NOT_COVERED,
  REGULATORY_SOURCES,
  SANKET_OUTPUTS,
  type RegulatoryMapping,
  type RegulatorySource,
  type RegulatoryView,
  type SanketOutput,
} from "@/config/regulatory-map";

/** The part of a reference before the first colon, e.g. "Para 22" or "Annex 1, Strategy, enhanced". */
export function shortReference(reference: string): string {
  const i = reference.indexOf(":");
  return i < 0 ? reference : reference.slice(0, i);
}

export interface MatrixRow {
  output: SanketOutput;
  /** Mappings for each source, in REGULATORY_SOURCES order; empty when the output has none there. */
  cells: RegulatoryMapping[][];
}

/** Every output against every source (PRD M9 first criterion). */
export function regulatoryMatrix(
  mappings: readonly RegulatoryMapping[] = REGULATORY_MAPPINGS,
  sources: readonly RegulatorySource[] = REGULATORY_SOURCES,
  outputs: readonly SanketOutput[] = SANKET_OUTPUTS,
): { sources: readonly RegulatorySource[]; rows: MatrixRow[] } {
  return {
    sources,
    rows: outputs.map((output) => ({
      output,
      cells: sources.map((s) =>
        mappings.filter((m) => m.output === output.id && m.source === s.id),
      ),
    })),
  };
}

export interface ViewSection {
  source: RegulatorySource;
  rows: { mapping: RegulatoryMapping; output: SanketOutput }[];
}

/** One regulator's view: its sources, each with its rows in output order, then what is not covered. */
export function regulatoryView(
  view: RegulatoryView,
  mappings: readonly RegulatoryMapping[] = REGULATORY_MAPPINGS,
  sources: readonly RegulatorySource[] = REGULATORY_SOURCES,
  outputs: readonly SanketOutput[] = SANKET_OUTPUTS,
) {
  const order = new Map(outputs.map((o, i) => [o.id, i]));
  const byId = new Map(outputs.map((o) => [o.id, o]));
  const sections: ViewSection[] = sources
    .filter((s) => s.views.includes(view))
    .map((source) => ({
      source,
      rows: mappings
        .filter((m) => m.source === source.id)
        .sort((a, b) => order.get(a.output)! - order.get(b.output)!)
        .map((mapping) => {
          const output = byId.get(mapping.output);
          if (!output) throw new Error(`unknown output ${mapping.output}`);
          return { mapping, output };
        }),
    }));
  return {
    sections,
    notCovered: REGULATORY_NOT_COVERED.filter((n) => n.views.includes(view)),
  };
}
