# Sanket: Product Requirements (MVP v0.1)

> Read with `BRIEF.md` (why) and `METHODOLOGY.md` (how numbers are calculated).
> Priority: **Must** = MVP blocker · **Should** = MVP target · **Could** = if time allows.

---

## 1. Navigation

```
Sanket
├── Overview        (M4 Group Overview — landing page)
├── Hazard Map      (M1)
├── Entities        (M3 Lending scorecards, M3b Insurance exposure)
├── Event Simulator (M5)
├── Scenarios       (M6)
├── Early Warning   (M7, V1)
├── Data            (M2 Portfolio: Demo / Your data)
├── Assumptions     (M8)
├── Backtest Lab    (M12)
├── Business Case   (M13)
├── Regulatory      (M9)
├── Ask Sanket      (M10, optional)
└── Export          (M11, also available as a button on each page)
```

Global header, always visible:
- **Data mode banner:** `DEMO · synthetic data` or `YOUR DATA · processed in your browser only`
- **Methodology version** (e.g., `Methodology v0.1`) and `custom assumptions` badge if any coefficient is changed
- **Scenario / horizon selector** (baseline · 2030 · 2050; orderly · delayed · hothouse)

---

## 2. Modules and user stories

### M1 Hazard Map (Must)

**Story:** As a risk analyst, I want to see every Indian district coloured by climate hazard so I can spot hotspots quickly.

Acceptance criteria:
- [ ] Choropleth of ≈780 districts; peril toggle: Heat · Rain · Cyclone · All perils (max)
- [ ] Colour scale 0–100 with RAG legend (Green < 40, Amber 40–70, Red > 70), colour-blind-safe palette
- [ ] Hover tooltip: district, state, score per peril, raw metric with units, confidence flag
- [ ] A peril excluded for a district (`partial_hazard`) is drawn grey with the label "No reliable rain data" (or the peril concerned), in the map, tooltip, legend and table alternative; never coloured as 0 / Green
- [ ] Click a district → side panel: scores, group exposure in that district by entity, top segments
- [ ] Responds to scenario / horizon selector
- [ ] Optional overlay: exposure bubbles (size = group exposure)
- [ ] Data source attribution shown in map footer

### M2 Portfolio: Demo and Bring-Your-Own-Data (Must)

**Story (demo):** As a visitor, I want the app to load a realistic synthetic portfolio automatically so I can explore without any setup.

**Story (BYOD):** As a risk analyst, I want to upload my own portfolio in a template, without it leaving my machine, so I can see real results.

Acceptance criteria:
- [ ] Demo portfolio loads by default (seeded, reproducible)
- [ ] Download templates: loan-level CSV, policy-level CSV, aggregated (district × segment) CSV, plus data dictionary
- [ ] Upload CSV / XLSX; column-mapping screen when headers differ from template
- [ ] Validation report before scoring: row count, rejected rows with reason, warnings (unknown district, PD outside [0,1], negative amounts, unknown segment)
- [ ] All parsing and scoring in the browser (Web Worker); no network call carries portfolio data
- [ ] "Clear my data" button; data never persisted (no localStorage for portfolio)
- [ ] Banner switches to `YOUR DATA` mode; AI Analyst limited to aggregates (see M10)

### M3 Risk Engine and Entity Scorecards (Must)

**Story:** As a credit risk analyst, I want climate-adjusted PD, LGD and ECL by segment so I can propose a defensible overlay.

Acceptance criteria:
- [ ] One scorecard per entity (NBFC, HFC, GI)
- [ ] Lending KPIs: total EAD, EWCRS, ECL base, ECL climate, ΔECL (₹ cr and % of EAD), average PD base vs climate
- [ ] Insurance KPIs: total SI, EWCRS, SI in Red districts, AAL (chronic) or event claims (event mode)
- [ ] Segment table: segment × KPIs, sortable
- [ ] Top 10 districts by ΔECL / claims, with "why this score" (top peril contributions, labelled "Contribution to climate risk score" in points and %, not rupees; METHODOLOGY §3.4, A-25)
- [ ] Every number traceable to formula in METHODOLOGY.md (info icon links to section)
- [ ] Districts with `partial_hazard` are flagged wherever their composite score, PD uplift or ΔECL is shown (METHODOLOGY §3.4, §6.1)

### M3b Insurance Exposure Layer (Must)

**Story:** As an insurance risk / actuarial lead, I want to see where our sum insured sits relative to climate hazard today and how that shifts by 2030 / 2050, so I can strengthen the IRDAI climate self-assessment and complement our existing NatCat modelling.

Acceptance criteria:
- [ ] Lines: motor own-damage, property (MVP)
- [ ] Sum insured by district on the hazard map; EWCRS for the insurance book
- [ ] **Climate-shifted exposure:** SI in Red districts at baseline vs selected scenario and horizon, with change in ₹ cr and % (METHODOLOGY.md §6.6)
- [ ] Concentration: share of SI in top-10 hazard districts (CI10), by line
- [ ] Event simulator claims and indicative AAL shown with label **"Illustrative, not a catastrophe model. Replace with NatCat outputs in V1."**
- [ ] No PML, EP curves or reinsurance figures in MVP

### M4 Group Overview (Must, landing page)

**Story:** As a Group CRO, I want one view of correlated climate exposure across all entities so I can brief the board.

Acceptance criteria:
- [ ] Headline KPIs: group exposure, group EWCRS, CI10 (concentration), total ΔECL + AAL
- [ ] Stacked bar: exposure by entity × RAG band
- [ ] **Group hotspots** list (Section 6.5 rule) with entity breakdown
- [ ] Mini-map of hotspots
- [ ] One-click "Board summary" export (M11)

### M5 Event Simulator (Must)

**Story:** As a Group CRO, when a cyclone or flood is forecast, I want to simulate its footprint and see group impact in minutes.

Acceptance criteria:
- [ ] Choose peril (rain / cyclone / heat) and intensity (0–100 slider, with IMD-category labels)
- [ ] Choose footprint: select districts on map, pick a state, or a preset (e.g., "Odisha coast cyclone", "Chennai urban flood", "North India heatwave")
- [ ] Output: GroupEventLoss and split by entity, segment and district; waterfall chart (base → ΔECL lending → claims → group)
- [ ] Suggested actions list per METHODOLOGY.md Section 8
- [ ] Save scenario to session; compare up to 3 events side by side
- [ ] Demo preset reproduces golden example (METHODOLOGY.md Section 10)

### M6 Scenario Explorer (Must)

**Story:** As an ESG / disclosure lead, I want to see how risk changes by 2030 and 2050 under NGFS-type scenarios for IFRS S2 resilience disclosure.

Acceptance criteria:
- [ ] Matrix: 3 scenarios × 3 horizons, showing group ΔECL + AAL and EWCRS
- [ ] Map compare (baseline vs selected) with change layer
- [ ] Districts with biggest score increase
- [ ] Caveat panel: proxy mapping, cyclone multiplier assumption
- [ ] Caveat (A-20): scenario medians use different CMIP6 model sets (orderly 28, hothouse 24, reference 29), so 2050 heat can be lower under hothouse than orderly in some districts (up to ~6 hot days/yr, mainly Uttar Pradesh, Bihar, West Bengal, Jharkhand). Shown next to the scenario matrix and the biggest-movers list

### M7 Early Warning (V1, not in MVP; see RELEASE-PLAN.md §4)

**Story:** As a collections head, I want next-7-day alerts for districts where we have exposure so I can plan field activity.

Acceptance criteria:
- [ ] Fetch Open-Meteo forecast for district centroids (batched), cache 6 h, show "last updated"
- [ ] Alert table: district, peril, Amber / Red, day, exposure by entity, suggested action
- [ ] If API fails: show last cached snapshot with a warning; never a blank page
- [ ] Attribution "Weather data by Open-Meteo.com" (CC BY 4.0)

### M8 Assumptions Panel (Must)

**Story:** As a risk reviewer, I want to see and change every coefficient so I can test sensitivity and challenge the model.

Acceptance criteria:
- [ ] Editable tables for β, γ, damage ratios, frequency scalars, U_MAX, thresholds
- [ ] Reset to defaults; changed cells highlighted; `custom assumptions` badge in header and exports
- [ ] Sensitivity: "±50% on all β" button shows ΔECL range
- [ ] Assumptions register view (ID, value, owner, status) mirrors METHODOLOGY.md Section 9

### M9 Regulatory Alignment (Must)

**Story:** As an ESG / disclosure lead, I want to know which output supports which requirement.

Acceptance criteria:
- [ ] Table: Sanket output → RBI draft disclosure (pillar), RBI NBFC climate Directions (Nov 2025), **IRDAI climate risk self-assessment and risk management plan (Corporate Governance Regulations 2024)**, IFRS S2 area, BRSR Core / BRSR principle, Ind AS 109 use
- [ ] Separate view per regulator: "For lenders (RBI)" and "For insurers (IRDAI)"
- [ ] Wording says "supports" / "mapped to", never "compliant with"
- [ ] Links to source documents

### M10 Ask Sanket: AI Analyst (Should, MVP v0.2)

**Story:** As a busy executive, I want to ask "Which MSME districts are Red for heat this year?" in plain language.

Acceptance criteria:
- [ ] Server route calls the **pluggable LLM adapter** (ARCHITECTURE.md §9): Groq open model by default, falling back to OpenRouter (DeepSeek V3 free) and Gemini; Ollama locally; self-hosted open weights in enterprise
- [ ] Sends **only aggregated results** (district / segment summaries) through tool calls, never row-level data
- [ ] Shows which provider and model answered, and the aggregate payload sent
- [ ] On rate limit or provider failure, falls back automatically; if all fail, shows a friendly "busy" message
- [ ] Model choice validated with the evaluation question set (ARCHITECTURE.md §9.6) before release
- [ ] Answers cite the numbers it used and link to the relevant screen; no numbers invented (tool-calling over a fixed query API on aggregates)
- [ ] Refuses to give compliance verdicts or investment / credit advice
- [ ] Disabled gracefully when no API key or rate-limited
- [ ] In `YOUR DATA` mode, a confirmation toggle is required before any aggregate leaves the browser; off by default

### M11 Exports (Must)

Acceptance criteria:
- [ ] Board summary PDF (2 pages): headline KPIs, hotspots, event result, assumptions badge, methodology version, data mode, date
- [ ] Excel: sheets for districts, segments, entities, assumptions, metadata
- [ ] Every export footer: "Illustrative prototype. Coefficients not validated. Not regulatory advice."

### M12 Backtest Lab (Must)

**Story:** As a Group CRO, I want evidence that Sanket would have flagged past climate stress in advance, so I can trust it enough to act on its alerts.

Acceptance criteria:
- [ ] Event presets using **real historical hazard data**: "North India heatwave 2024" and "Chennai floods Dec 2023"
- [ ] Two flag methods, selectable: **chronic** (baseline score, computed only from pre-event climatology) and **acute** (observed hazard crossing thresholds, flag date = first crossing)
- [ ] Point-in-time enforcement: engine receives only hazard data dated before each flag date; UI shows the cut-off date
- [ ] Stress definition editable: DPD30+ rise vs same month last year above threshold (default +1.5 pp), observation window (default 1–3 months after flag)
- [ ] Results: hit rate (recall), precision, lift, median lead time (weeks), confusion matrix, map of hits / misses / false alarms, segment breakdown
- [ ] Headline sentence auto-generated: *"Sanket would have flagged X% of districts that later saw DPD stress, a median of Y weeks ahead."*
- [ ] **Demo mode banner on results:** "Method demo: synthetic DPD history with a planted climate effect. Not evidence of real-world performance."
- [ ] Both methods side by side under the banner, with their roles (METHODOLOGY §12.6, v0.12): "The chronic score shows where risk lives. It is not designed to catch short-term anomalies. Anomaly-based early warning shows when it bites." Never describe either method as failed.
- [ ] On demo data, one line beside the banner: "Synthetic data. The DPD effect is planted from heat above each district's own normal, so this shows the two methods behave differently, not that either works on a real book."
- [ ] Metric definitions shown with the results (§12.4): the flagging rule behind recall for the selected method, which districts are counted, and that lift compares the stress rate of flagged districts with that of unflagged districts in the same backtest
- [ ] BYOD: upload DPD history template (district × segment × month), processed in browser only; banner switches to YOUR DATA
- [ ] Export: one-slide PDF of the headline result + metrics + method notes

### M13 Business Case (Must)

**Story:** As a CFO, I want to see the annual value and payback of acting on Sanket, using our own numbers, so I can decide whether to fund it.

Acceptance criteria:
- [ ] Benefit levers pre-filled from engine outputs for the selected scenario (chronic ΔECL, for B1 and B3) and editable defaults for the rest (METHODOLOGY.md §13). Exposed premium is a user input: the data has no premium (PO 2026-12-18, ADR-069)
- [ ] Toggle each lever on / off; green growth off by default
- [ ] Case selector: Conservative / Base / Optimistic (multipliers on benefit inputs)
- [ ] Cost inputs: one-time build, annual run (cloud, LLM, data), internal team-months × loaded cost
- [ ] Outputs: annual benefit by lever (bar), net annual benefit, payback (months), 3-year ROI, 3-year cumulative chart
- [ ] Optional link to Backtest Lab: use measured hit rate to scale "preventable share" (switch, off by default). Available only for early-warning (acute) recall on the user's own DPD history; on demo data or the chronic method the switch stays off and says why (METHODOLOGY §13.1, A-30). B1 always uses the engine's chronic ΔECL, never a recall.
- [ ] Excel export **with live formulas** (inputs sheet, calculations sheet, summary sheet) so finance can audit and change it
- [ ] Every input shows its source: "from engine", "default assumption" or "user input"

---

## 3. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | First load < 3 s on 4G after cache; scoring 100k rows < 3 s (Web Worker); map interaction 60 fps on desktop |
| Privacy | No PII fields in templates; portfolio never sent over network; no analytics on uploaded data |
| Reliability | Graceful degradation: forecast API down → cached snapshot; AI down → hidden; corrupt upload → validation report |
| Accessibility | WCAG 2.1 AA: keyboard navigation, contrast, colour-blind-safe palette, table alternative for every chart and map |
| Transparency | Methodology version, data mode, assumptions state visible on every screen and export |
| Responsiveness | Desktop-first (1280px+); usable on tablet; read-only summary on mobile |
| Browser support | Latest Chrome, Edge, Safari, Firefox |
| Cost | ₹0 running cost on free tiers within stated limits |

---

## 4. Out of scope (MVP)

See RELEASE-PLAN.md §3.4 for the full list and the release each item moves to. In short: no stochastic catastrophe model / PML / reinsurance; no early warning, historical replay, drought or flood-zone layers (V1); no crop, health, pincode, policy terms, lifetime PD or transition risk (V2); no real data on the public deployment.

---

## 5. Release criteria (MVP "done")

- [ ] M1, M2, M3, M3b, M4, M5, M6, M8, M9, M11, M12, M13 complete with acceptance criteria met (v0.1.5); M10 for v0.2.0
- [ ] MVP gate in RELEASE-PLAN.md §3.7 assessed
- [ ] All golden tests and unit tests pass in CI
- [ ] E2E demo flow passes (TESTING.md §5)
- [ ] Lighthouse: Performance ≥ 80, Accessibility ≥ 90
- [ ] Deployed on Vercel with README, attribution and disclaimers
