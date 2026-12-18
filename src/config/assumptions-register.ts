/**
 * Assumptions register: a copy of METHODOLOGY.md §9 for the Assumptions Panel (PRD M8).
 * Same order and text as the document; `assumptions-register.test.ts` keeps them in step.
 * Backticks from the document are kept as written. Business-case assumptions A-12 to A-16
 * are in §13 and shown on the Business Case page.
 */
export type RegisterRow = {
  id: string;
  assumption: string;
  value: string;
  owner: string;
  status: string;
};

export const ASSUMPTIONS_REGISTER: readonly RegisterRow[] = [
  {
    id: "A-01",
    assumption: "β matrix (PD sensitivity)",
    value: "Section 6.1",
    owner: "Credit risk",
    status: "Illustrative",
  },
  {
    id: "A-02",
    assumption: "γ matrix (LGD haircut)",
    value: "Section 6.2",
    owner: "Credit risk",
    status: "Illustrative",
  },
  {
    id: "A-03",
    assumption: "Uplift cap `U_MAX`",
    value: "3.0",
    owner: "Credit risk",
    status: "Illustrative",
  },
  {
    id: "A-04",
    assumption: "Damage ratios",
    value: "Section 6.4",
    owner: "Actuarial",
    status: "Illustrative",
  },
  {
    id: "A-05",
    assumption: "Annual event frequency scalars",
    value: "rain 0.10, cyclone 0.05",
    owner: "Actuarial",
    status: "Illustrative",
  },
  {
    id: "A-06",
    assumption: "Heat threshold for hot days",
    value: "40 °C",
    owner: "ESG / risk",
    status: "Based on IMD heatwave practice (simplified)",
  },
  {
    id: "A-07",
    assumption: "Very heavy rain threshold",
    value: "115.6 mm/day",
    owner: "ESG",
    status: "IMD classification",
  },
  {
    id: "A-08",
    assumption: "Cyclone future multiplier",
    value: "1.0",
    owner: "ESG / risk",
    status: "Placeholder",
  },
  {
    id: "A-09",
    assumption: "NGFS ↔ SSP mapping",
    value: "Section 4",
    owner: "Risk",
    status: "Approximation",
  },
  {
    id: "A-10",
    assumption: "Insured collateral halves LGD haircut",
    value: "k_ins = 0.5",
    owner: "Credit risk",
    status: "Illustrative",
  },
  {
    id: "A-11",
    assumption: "12-month PD horizon only",
    value: "—",
    owner: "Finance",
    status: "Simplification",
  },
  {
    id: "A-17",
    assumption:
      "(Retired: scenario scaling no longer needed; real SSPs from CCKP)",
    value: "—",
    owner: "—",
    status: "Retired",
  },
  {
    id: "A-18",
    assumption:
      "Future very-heavy-rain days scale with the model's relative change in days > 50 mm",
    value: "ratio method",
    owner: "ESG / risk",
    status: "Proxy: CCKP has no 115.6 mm index",
  },
  {
    id: "A-19",
    assumption: "Model reference 1995–2014 vs IMD baseline 1991–2020",
    value: "accepted",
    owner: "ESG",
    status: "Minor period mismatch",
  },
  {
    id: "A-30",
    assumption:
      "Business-case backtest link uses recall from the early-warning (acute) method on the user's own DPD history only",
    value: "§13.1 (v0.12)",
    owner: "Finance / risk",
    status: "Demo and chronic recall never adjust PreventableShare",
  },
  {
    id: "A-29",
    assumption:
      "Chronic backtest flag per district: any segment with ≥ 5% of the district's exposure has baseline composite ≥ 40",
    value: "§12.2 (v0.12)",
    owner: "Risk",
    status: "Definition; mirrors the §12.3 stress rule",
  },
  {
    id: "A-28",
    assumption:
      "Event intensity labels: band plus an IMD-style category per peril (0–39, 40–55, 56–70, 71–85, 86–100)",
    value: "§6.4 (v0.11)",
    owner: "ESG / risk",
    status: "Display only; intensity is a score, not a physical measure",
  },
  {
    id: "A-27",
    assumption:
      "Reported average PD and LGD are EAD-weighted over the loans in the set",
    value: "§6.3 (v0.10)",
    owner: "Credit risk",
    status: "Display only; matches aggregated uploads (DATA §3.4)",
  },
  {
    id: "A-26",
    assumption:
      "Event mode: scores, EWCRS, CI10, hotspots and drivers stay chronic (selected horizon and scenario); only losses use the event",
    value: "§6.5 (v0.9)",
    owner: "Risk",
    status: "Event-only scores would be 0 outside the footprint",
  },
  {
    id: "A-25",
    assumption:
      "Peril contribution = w_p × H_p (points), exposure-weighted at district level; score explanation, not a rupee split",
    value: "§3.4 (v0.8)",
    owner: "Risk",
    status: "Display only; no number changes",
  },
  {
    id: "A-24",
    assumption:
      "Hotspot top decile = top ⌈10%⌉ of an entity's exposed districts, ties included",
    value: "§6.5 (v0.7)",
    owner: "Risk",
    status: "Same idea as ranking cyclone among exposed districts (ADR-027)",
  },
  {
    id: "A-23",
    assumption:
      "Group district score = exposure-weighted CRS of the segments in the district",
    value: "§6.5 (v0.7)",
    owner: "Risk",
    status: "Used for CI10 and the hotspot Red test",
  },
  {
    id: "A-22",
    assumption:
      "Climate PD floored at the base PD (a base PD above 0.99 gets no PD uplift)",
    value: "§6.1 (v0.6)",
    owner: "Credit risk",
    status: "Keeps ΔECL ≥ 0; affects only base PDs above 0.99",
  },
  {
    id: "A-21",
    assumption: "Insurance composite weights ∝ Red damage ratios (heat 0)",
    value: "§3.4 (v0.5)",
    owner: "Actuarial / risk",
    status: "Illustrative; follows A-04",
  },
  {
    id: "A-20",
    assumption:
      "Scenario medians use different CCKP model sets (SSP1-2.6: 28 models, SSP3-7.0: 24, 1995–2014 reference: 29)",
    value: "accepted for MVP",
    owner: "ESG / risk",
    status:
      "2050 heat can be lower under hothouse than orderly by up to ~6 days/yr, mainly in Uttar Pradesh, Bihar, West Bengal and Jharkhand; V1 recomputes on a common model subset",
  },
];
