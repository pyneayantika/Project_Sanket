/**
 * Frameworks named in METHODOLOGY.md §1.
 * Clause-level rows are not in the methodology yet, so the mapping list is empty.
 * Relation words, when rows are added, stay "supports" or "mapped to".
 */
export const REGULATORY_FRAMEWORKS = [
  {
    id: "bcbs-2022",
    title:
      "BCBS Principles for the effective management and supervision of climate-related financial risks (2022)",
  },
  { id: "ngfs", title: "NGFS scenarios" },
  { id: "ifrs-s2", title: "IFRS S2" },
  { id: "rbi-draft", title: "RBI draft disclosure framework" },
  { id: "ind-as-109", title: "Ind AS 109" },
] as const;

export type RegulatoryRelation = "supports" | "mapped to";

export interface RegulatoryMapping {
  output: string;
  frameworkId: (typeof REGULATORY_FRAMEWORKS)[number]["id"];
  relation: RegulatoryRelation;
  note: string;
}

export const REGULATORY_MAPPINGS: readonly RegulatoryMapping[] = [];
