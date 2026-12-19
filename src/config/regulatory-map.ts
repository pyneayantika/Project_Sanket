/**
 * Regulatory mapping (PRD M9, METHODOLOGY.md §15, ADR-076).
 * Mirrors §15.1 (sources), §15.2 (mapping) and §15.3 (not covered); a test keeps them in step.
 * Relation words stay "supports" or "mapped to" (RULES §4): never "compliant".
 */

export type RegulatoryView = "lenders" | "insurers";

export type RegulatorySourceId =
  | "rbi-draft-2024"
  | "rbi-nbfc-cc-2025"
  | "irdai-cg-2024"
  | "ifrs-s2"
  | "brsr"
  | "ind-as-109";

export interface RegulatorySource {
  id: RegulatorySourceId;
  /** Short name for table cells and column headers. */
  short: string;
  title: string;
  issuer: string;
  /** Issuer, date and reference number, as in §15.1. */
  reference: string;
  status: string;
  appliesTo: string;
  url: string;
  /** Read in the issuer's own text on `checkedOn`; false shows a "to verify" tag. */
  checked: boolean;
  /** Which per-regulator views list this source. */
  views: readonly RegulatoryView[];
}

export const REGULATORY_CHECKED_ON = "2026-12-19";

export const REGULATORY_SOURCES: readonly RegulatorySource[] = [
  {
    id: "rbi-draft-2024",
    short: "RBI draft disclosure framework",
    title:
      "Draft Disclosure framework on Climate-related Financial Risks, 2024",
    issuer: "Reserve Bank of India",
    reference: "RBI, 28 Feb 2024, DOR.SFG.REC (draft)",
    status: "Draft; final version not found on 2026-12-19",
    appliesTo:
      "Scheduled commercial banks, AIFIs, Tier-IV UCBs, top and upper layer NBFCs",
    url: "https://www.rbi.org.in/Scripts/bs_viewcontent.aspx?Id=4393",
    checked: true,
    views: ["lenders"],
  },
  {
    id: "rbi-nbfc-cc-2025",
    short: "RBI NBFC climate Directions 2025",
    title:
      "Reserve Bank of India (Non-Banking Financial Companies – Climate Finance and Management of Climate Change Risks) Directions, 2025",
    issuer: "Reserve Bank of India",
    reference: "RBI, 28 Nov 2025, RBI/DOR/2025-26/364",
    status: "In force",
    appliesTo: "Deposit-taking NBFCs and deposit-taking HFCs (para 3)",
    url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12940&Mode=0",
    checked: true,
    views: ["lenders"],
  },
  {
    id: "ind-as-109",
    short: "Ind AS 109",
    title: "Ind AS 109 Financial Instruments (expected credit loss)",
    issuer: "MCA / ICAI",
    reference: "MCA / ICAI; converged with IFRS 9",
    status: "In force",
    appliesTo: "Ind AS reporters",
    url: "https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/",
    checked: false,
    views: ["lenders"],
  },
  {
    id: "irdai-cg-2024",
    short: "IRDAI CG Regulations 2024",
    title: "IRDAI (Corporate Governance for Insurers) Regulations, 2024",
    issuer: "Insurance Regulatory and Development Authority of India",
    reference:
      "IRDAI, notified 21 Mar 2024, F. No. IRDAI/Reg/7/201/2024; Master Circular 22 May 2024",
    status: "In force",
    appliesTo: "All insurers",
    url: "https://irdai.gov.in/document-detail?documentId=4590027",
    checked: true,
    views: ["insurers"],
  },
  {
    id: "ifrs-s2",
    short: "IFRS S2",
    title: "IFRS S2 Climate-related Disclosures",
    issuer: "International Sustainability Standards Board",
    reference: "ISSB, June 2023",
    status: "Issued",
    appliesTo: "Entities applying ISSB standards",
    url: "https://www.ifrs.org/issued-standards/ifrs-sustainability-standards-navigator/ifrs-s2-climate-related-disclosures/",
    checked: true,
    views: ["lenders", "insurers"],
  },
  {
    id: "brsr",
    short: "BRSR",
    title: "Business Responsibility and Sustainability Report format (updated)",
    issuer: "Securities and Exchange Board of India",
    reference:
      "SEBI, 12 Jul 2023, SEBI/HO/CFD/CFD-SEC-2/P/CIR/2023/122, Annexure II",
    status: "In force",
    appliesTo: "Listed entities",
    url: "https://www.sebi.gov.in/sebi_data/commondocs/jul-2023/Annexure_II-Updated-BRSR_p.PDF",
    checked: true,
    views: ["lenders", "insurers"],
  },
];

export type SanketOutputId =
  | "hazard"
  | "scenarios"
  | "creditOverlay"
  | "exposureBands"
  | "insuranceExposure"
  | "groupLoss"
  | "eventSim"
  | "assumptions"
  | "exports";

export interface SanketOutput {
  id: SanketOutputId;
  label: string;
  /** The page that shows it. */
  href: string;
  page: string;
}

export const SANKET_OUTPUTS: readonly SanketOutput[] = [
  {
    id: "hazard",
    label: "District hazard scores (heat, rain, cyclone)",
    href: "/map",
    page: "Hazard Map",
  },
  {
    id: "scenarios",
    label: "Scenario × horizon results (NGFS proxies, 2030 and 2050)",
    href: "/scenarios",
    page: "Scenarios",
  },
  {
    id: "creditOverlay",
    label: "Climate-adjusted PD, LGD and ECL overlay (ΔECL)",
    href: "/entities",
    page: "Entities",
  },
  {
    id: "exposureBands",
    label: "Exposure in Amber and Red districts (amount and share)",
    href: "/",
    page: "Overview",
  },
  {
    id: "insuranceExposure",
    label: "Sum insured in Red districts and illustrative expected claims",
    href: "/entities",
    page: "Entities",
  },
  {
    id: "groupLoss",
    label: "Group correlated loss (ΔECL + claims)",
    href: "/",
    page: "Overview",
  },
  {
    id: "eventSim",
    label: "Event loss for a preset or custom event",
    href: "/simulator",
    page: "Event Simulator",
  },
  {
    id: "assumptions",
    label: "Methodology version and assumptions register",
    href: "/assumptions",
    page: "Assumptions",
  },
  {
    id: "exports",
    label: "Excel workbook and board summary, with disclaimer",
    href: "/export",
    page: "Export",
  },
];

export type RegulatoryRelation = "supports" | "mapped to";

export interface RegulatoryMapping {
  id: string;
  output: SanketOutputId;
  source: RegulatorySourceId;
  reference: string;
  relation: RegulatoryRelation;
  checked: boolean;
}

export const REGULATORY_MAPPINGS: readonly RegulatoryMapping[] = [
  {
    id: "R-01",
    output: "scenarios",
    source: "rbi-draft-2024",
    reference:
      "Annex 1, Strategy, enhanced: how and when climate scenario analysis was carried out, scenarios used, time horizons",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-02",
    output: "creditOverlay",
    source: "rbi-draft-2024",
    reference:
      "Annex 1, Strategy, baseline: current and anticipated effects of climate-related financial risks on the business model",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-03",
    output: "creditOverlay",
    source: "rbi-draft-2024",
    reference:
      "Annex 1, Risk Management, baseline: how the impact of climate-related risk drivers on credit risk profiles is assessed",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-04",
    output: "hazard",
    source: "rbi-draft-2024",
    reference:
      "Annex 1, Risk Management, baseline: how climate-related financial risks are monitored",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-05",
    output: "exposureBands",
    source: "rbi-draft-2024",
    reference:
      "Annex 1, Metrics and Targets, enhanced: amount and percentage of assets vulnerable to physical and transition risks",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-06",
    output: "assumptions",
    source: "rbi-draft-2024",
    reference:
      "Para 8: disclose assumptions / proxies used for the metrics; Annex 1, Risk Management, enhanced: inputs and parameters",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-07",
    output: "hazard",
    source: "rbi-nbfc-cc-2025",
    reference:
      "Introduction: stated objective of a comprehensive assessment of climate change risks, integrated into risk management",
    relation: "mapped to",
    checked: true,
  },
  {
    id: "R-08",
    output: "creditOverlay",
    source: "ind-as-109",
    reference:
      "Para 5.5.17: ECL reflects reasonable and supportable information about current conditions and forecasts of future economic conditions",
    relation: "mapped to",
    checked: false,
  },
  {
    id: "R-09",
    output: "hazard",
    source: "irdai-cg-2024",
    reference:
      "Regulation 11(2): Board-established Climate Risk Management framework",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-10",
    output: "insuranceExposure",
    source: "irdai-cg-2024",
    reference:
      "Regulation 11(2): Climate Risk Management framework, sized to the insurer's operations",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-11",
    output: "eventSim",
    source: "irdai-cg-2024",
    reference: "Regulation 11(2): Climate Risk Management framework",
    relation: "mapped to",
    checked: true,
  },
  {
    id: "R-12",
    output: "exports",
    source: "irdai-cg-2024",
    reference:
      "Regulation 11(1): Board-approved ESG framework, monitored and reviewed by the Board each year",
    relation: "mapped to",
    checked: true,
  },
  {
    id: "R-13",
    output: "scenarios",
    source: "ifrs-s2",
    reference:
      "Para 22: climate resilience, using climate-related scenario analysis",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-14",
    output: "creditOverlay",
    source: "ifrs-s2",
    reference: "Paras 15–16: current and anticipated financial effects",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-15",
    output: "insuranceExposure",
    source: "ifrs-s2",
    reference: "Paras 15–16: current and anticipated financial effects",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-16",
    output: "hazard",
    source: "ifrs-s2",
    reference:
      "Para 25(a): processes to identify, assess, prioritise and monitor climate-related risks",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-17",
    output: "exposureBands",
    source: "ifrs-s2",
    reference:
      "Para 29(c): amount and percentage of assets or business activities vulnerable to physical risks",
    relation: "supports",
    checked: true,
  },
  {
    id: "R-18",
    output: "groupLoss",
    source: "brsr",
    reference:
      "Section A, Q26: material issues that present a risk, with their financial implications",
    relation: "supports",
    checked: true,
  },
];

/** §15.3: what Sanket does not cover, shown on the page so the mapping is not read as complete. */
export const REGULATORY_NOT_COVERED: readonly {
  title: string;
  text: string;
  views: readonly RegulatoryView[];
}[] = [
  {
    title: "RBI NBFC Directions 2025, paras 6–19",
    text: "Green deposits, financing framework, use of proceeds, verification, impact assessment and reporting. Sanket does not track green deposits or green finance.",
    views: ["lenders"],
  },
  {
    title: "Emissions metrics (RBI draft 2024; IFRS S2 para 29(a)–(b))",
    text: "Financed emissions and transition risk are planned for V2.",
    views: ["lenders", "insurers"],
  },
  {
    title: "BRSR Core (Annexure I)",
    text: "Its KPIs cover the entity's own operations (energy, emissions, water, waste and so on). Sanket produces none of them.",
    views: ["lenders", "insurers"],
  },
  {
    title: "IRDAI climate risk self-assessment",
    text: "Neither the CG Regulations 2024 nor the 22 May 2024 Master Circular use those words; the requirement found is Regulation 11(2). To verify.",
    views: ["insurers"],
  },
  {
    title: "Governance items (Board oversight, remuneration)",
    text: "Sanket gives inputs to them, not the items themselves.",
    views: ["lenders", "insurers"],
  },
  {
    title: "Ind AS 109 staging and lifetime ECL",
    text: "v0.1 uses a 12-month PD (METHODOLOGY §6.3); staging is V2.",
    views: ["lenders"],
  },
];
