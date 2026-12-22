/**
 * Where each displayed number is defined (PRD M3: "every number traceable", info icon links to
 * the section). `heading` must match a heading in docs/METHODOLOGY.md exactly; a test checks it.
 */
import { METHODOLOGY_PAGE } from "@/config/version";

/** The in-app methodology page (ADR-094), not the repository: it works for trial users too. */
export const METHODOLOGY_DOC_URL = METHODOLOGY_PAGE;

export type MethodologyRef = {
  section: string;
  /** Heading text after the "###" / "##", as in METHODOLOGY.md. */
  heading: string;
  /** Short formula shown in the popover. */
  formula: string;
};

export const METHODOLOGY_REFS = {
  regulatory: {
    section: "§15",
    heading: "15. Regulatory mapping (M9)",
    formula:
      "supports = a direct input to the item; mapped to = relevant background only",
  },
  scenarios: {
    section: "§4",
    heading: "4. Scenarios (NGFS proxies)",
    formula:
      "orderly = SSP1-2.6, delayed = SSP2-4.5, hothouse = SSP3-7.0; 2030 = 2020–2039, 2050 = 2040–2059",
  },
  groupScore: {
    section: "§6.5",
    heading: "6.5 Group aggregation",
    formula: "GDS_d = Σ_seg Exposure_d,seg × CRS_d,seg / Σ_seg Exposure_d,seg",
  },
  ead: {
    section: "§5",
    heading: "5. Layer 2: Exposure",
    formula: "EAD = outstanding (ead_inr), summed over the entity's loans",
  },
  ewcrs: {
    section: "§6.5",
    heading: "6.5 Group aggregation",
    formula: "EWCRS = Σ EAD × CRS / Σ EAD",
  },
  crs: {
    section: "§3.4",
    heading: "3.4 Composite hazard score (per district, for a segment)",
    formula: "CRS = Σ_p w_p × H_p; contribution c_p = w_p × H_p (points)",
  },
  ecl: {
    section: "§6.3",
    heading: "6.3 Expected credit loss",
    formula:
      "ECL_base = PD_base × LGD_base × EAD; ECL_climate = PD_climate × LGD_climate × EAD",
  },
  deltaEcl: {
    section: "§6.3",
    heading: "6.3 Expected credit loss",
    formula: "ΔECL = ECL_climate − ECL_base (≥ 0); % of EAD = ΔECL / Σ EAD",
  },
  pd: {
    section: "§6.1, §6.3",
    heading: "6.1 PD uplift (lending)",
    formula:
      "PD_climate = max(PD_base, min(0.99, PD_base × min(3, 1 + Σ β h))); average = Σ EAD × PD / Σ EAD",
  },
  lgd: {
    section: "§6.2, §6.3",
    heading: "6.2 LGD uplift (secured lending only)",
    formula:
      "LGD_climate = min(1, LGD_base + Σ γ h × k_ins), secured only; average = Σ EAD × LGD / Σ EAD",
  },
  si: {
    section: "§5",
    heading: "5. Layer 2: Exposure",
    formula: "SI = sum_insured_inr, summed over the entity's policies",
  },
  siRed: {
    section: "§6.6",
    heading: "6.6 Insurance exposure layer (MVP)",
    formula:
      "SI_Red(h, s) = Σ SI where CRS_d,seg(h, s) > 70; ΔSI_Red = SI_Red(h, s) − SI_Red(baseline); % = ΔSI_Red / Σ SI",
  },
  aal: {
    section: "§6.4",
    heading: "6.4 Insurance: expected claims",
    formula:
      "AAL = Σ SI × DR_red(seg, p) × f_p × h_p, p ∈ {rain, cyclone}; event claims = Σ SI × DR(seg, peril, band). Illustrative",
  },
  ci10: {
    section: "§6.5",
    heading: "6.5 Group aggregation",
    formula:
      "CI10 = share of exposure in the 10 districts with the highest score (over the line's own rows)",
  },
  register: {
    section: "§9",
    heading: "9. Assumptions register",
    formula:
      "Every coefficient is an illustrative assumption with an owner to validate it; any edit stamps outputs as custom assumptions",
  },
} as const satisfies Record<string, MethodologyRef>;

export type MethodologyRefKey = keyof typeof METHODOLOGY_REFS;

/** The heading's anchor, as GitHub makes it, so section links read the same in both places: lower case, punctuation dropped, spaces to "-". */
export function headingAnchor(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

export function methodologyUrl(ref: MethodologyRef): string {
  return `${METHODOLOGY_DOC_URL}#${headingAnchor(ref.heading)}`;
}
