# Sanket: Product Brief and Problem Statement

> **Sanket** (Hindi / Bengali / Sanskrit: *signal, early indication*)
> **Climate risk signals for Indian finance**
>
> Status: MVP prototype · Owner: Product Owner (ESG & Sustainability) · Methodology version: v0.1 · Last updated: Dec 2026

---

## 1. One-line summary

Sanket is a district-level climate risk engine for India's retail-heavy financial groups. It turns heat, extreme rain and cyclone signals into credit, claims and growth decisions across every entity of a group: lending, housing finance and insurance, together.

---

## 2. Context

Climate risk in Indian finance does not arrive through sovereign bonds or large corporates. It arrives through **millions of small borrowers and policyholders**: an MSME owner whose shop floods, a gig worker on a two-wheeler loan who cannot work through a heatwave, a farmer household whose kharif crop fails, a motor policy written in a cyclone-prone coastal district.

Evidence that this is already a P&L problem, not a 2050 scenario:

- Heatwaves in 2025 reduced lender collection efficiency in the June quarter across field-dependent loan portfolios, with similar projections for 2026 across northern and central India. ([Mongabay India, Jun 2026](https://india.mongabay.com/2026/06/indias-banks-are-sitting-on-a-heat-risk-they-have-barely-begun-to-price-commentary/))
- Around 60% of India's ₹3.81 trillion microfinance portfolio is concentrated in agriculture and allied activities, and eastern India, among the most climate-vulnerable regions, holds about a third of it. ([Mongabay India, May 2026](https://india.mongabay.com/short-article/2026/05/climate-shocks-strain-the-microfinance-sector-says-a-policy-brief/))
- Microfinance asset quality worsened in Q1 FY25 partly due to heatwaves hitting borrower incomes and collections (Sa-Dhan, reported by Business Standard).

Regulation is moving in the same direction:

- RBI Draft Disclosure Framework on Climate-related Financial Risks (Feb 2024)
- RBI (NBFC – Climate Finance and Management of Climate Change Risks) Directions, 2025 (28 Nov 2025)
- RBI guidance note on Climate Scenario Analysis and Stress Testing (announced, under development)
- SEBI BRSR / BRSR Core for listed entities; Ind AS 109 for expected credit loss (ECL)

---

## 3. Problem statement

### 3.1 The core problem

> **Indian retail-focused financial groups cannot see, quantify or act on how physical climate events will hit their loan books and insurance portfolios, at the granularity where the risk actually lives (district / pincode), and across entities at the same time.**

### 3.2 What this looks like today

| Pain | Who feels it | Consequence |
|---|---|---|
| Climate stress is visible only *after* DPD buckets rise | Credit risk, collections | Losses are reacted to, not prevented |
| No quantified climate ECL overlay: either ignored or a blanket buffer | CFO, finance, auditors | Audit observations, or capital locked in over-provisioning |
| Each entity sees only its own book | Group CRO, Board Risk Committee | Correlated loss in one event (lending + housing + insurance) is invisible |
| Insurance accumulation in hazard zones is not tracked against lending exposure in the same zones | Actuarial, CRO | Concentration risk builds silently |
| Climate disclosures are qualitative and consultant-driven | ESG, Company Secretary | High cost, low decision value, weak ESG ratings |
| Green lending opportunities are not sized by geography | Business heads | Missed EV, rooftop solar and green home loan growth |

### 3.3 Why existing solutions fail

| Alternative | Why it falls short for Indian retail BFSI |
|---|---|
| Global climate risk platforms (MSCI, Moody's, S&P and similar) | Built for sovereigns, listed corporates and large assets; generic coefficients; priced for large global banks; little retail / MSME granularity |
| Consultant-led stress tests | One-off, expensive, not operational, not repeatable each quarter |
| Public NGFS / CMIP6 data | Raw data only; no link to PD, LGD, ECL or claims; needs specialist processing |
| In-house Excel analysis | Not scalable, not auditable, no cross-entity view |

### 3.4 Problem framing (Jobs to be Done)

- **Group CRO:** *"When a cyclone forecast hits our coast, I want to know our total group exposure in the next hour, so I can brief the board and act before losses land."*
- **Credit risk analyst:** *"When I set the ECL overlay, I want a defensible, segment-level climate adjustment, so auditors accept it and we neither over- nor under-provision."*
- **Collections head:** *"Before a heatwave season, I want to know which districts and segments will see collection stress, so I can change field schedules and push digital collections."*
- **BGIL actuary:** *"I want to see how much sum insured sits in flood and cyclone zones, alongside our lending exposure there, so I can control accumulation and price better."*
- **ESG / disclosure lead:** *"I want one engine that feeds RBI, BRSR Core and IFRS S2 climate disclosures with numbers, not narratives."*

---

## 4. Product vision and UVP

### 4.1 Vision

Make climate risk an everyday input into lending, collections, underwriting and capital decisions across Indian financial groups, not an annual disclosure exercise.

### 4.2 Unique value proposition

> **The only climate risk engine built for how Indian finance actually works: millions of small borrowers and policyholders, district by district, across lending and insurance together, turned into decisions, not just disclosures.**

### 4.3 Differentiators

| Dimension | Global tools | Sanket |
|---|---|---|
| Unit of analysis | Countries, corporates, assets | Districts (MVP) → pincodes (v2), retail and MSME books |
| View | One institution, one risk type | **Cross-entity group view** (lending + housing + insurance in one event) |
| Output | Disclosure reports | **Decisions**: early warnings, ECL overlay, collections and pricing inputs |
| Coefficients | Generic | Transparent, editable; calibrated on own book over time |
| Local fit | Global definitions | IMD / NDMA definitions; mapped to RBI, SEBI, Ind AS 109 |
| Privacy | Data sent to vendor | Portfolio processed in the browser; never leaves the user's machine |
| Cost | Expensive licences | Built on open data and a near-zero-cost stack |

---

## 5. Target users

| Persona | Primary need | Primary screen |
|---|---|---|
| Group CRO / Board Risk Committee | Group-level correlated exposure, board-ready view | Group Overview, Event Simulator |
| Credit risk analyst (NBFC, HFC) | Climate-adjusted PD, ECL overlay by segment | Entity Scorecard, Assumptions |
| Collections / operations head | Forward-looking district alerts | Early Warning |
| Actuary / underwriting (general insurance) | Accumulation of sum insured in hazard zones | Entity Scorecard (insurance), Hazard Map |
| ESG / disclosure lead | Quantified inputs for RBI, BRSR, IFRS S2 | Regulatory Alignment, Exports |
| CFO / finance | Provision impact, capital efficiency | Group Overview, Exports |

---

## 6. Ownership model (enterprise)

Sanket follows the three lines of defence:

| Activity | Owner |
|---|---|
| Methodology, scoring, stress testing, model validation | Risk (CRO), 2nd line |
| ECL overlay, provisioning, financial statement impact | Finance (CFO) |
| Using outputs in lending, collections, pricing | Business / credit, 1st line |
| Insurance accumulation, pricing, reserving | Actuarial + CRO |
| Climate data, frameworks, disclosure assembly, product ownership | ESG team |
| Oversight | Board Risk Management Committee |
| Independent review | Internal audit, 3rd line |

**Principle:** ESG builds and enables, Risk owns and validates, Finance books it, Business acts on it.

---

## 7. Goals and non-goals

### 7.1 MVP goals

1. Score every Indian district (≈780) for **heat, extreme rain and cyclone** hazard, today and in 2030 / 2050 under three NGFS-proxy scenarios.
2. Run a **synthetic multi-entity portfolio** (NBFC lending, housing finance, general insurance) through the engine and produce climate-adjusted PD, LGD, ECL overlay and expected claims.
3. Show the **group correlated loss** for a single event footprint: the headline insight.
4. Show the **insurance exposure shift**: sum insured in high-hazard districts today vs 2030 / 2050.
5. Make every assumption **visible and editable** (β, γ, damage ratios, caps).
6. Accept **real data via template** (Bring-Your-Own-Data), processed in the browser only.
7. Export **board-ready PDF and Excel**.
8. Map outputs to **RBI, IFRS S2, BRSR Core and Ind AS 109** requirements.

### 7.2 Non-goals (MVP)

- Not a validated regulatory model; coefficients are illustrative assumptions.
- No pincode-level scoring (district only).
- No life / health insurance modelling (mortality, heat-health); no crop insurance (PMFBY) modelling.
- No stochastic catastrophe model, PML or reinsurance view; insurer NatCat outputs are imported from V1.
- No 7-day early warning (V1).
- No transition risk model beyond a placeholder (financed emissions via PCAF is v2).
- No user accounts, persistence of uploaded data, or multi-tenant SaaS.
- No real customer data on the public deployment, ever.

---

## 8. Success metrics

### 8.1 Prototype (portfolio / demo)

| Metric | Target |
|---|---|
| Districts with complete hazard scores (3 perils) | ≥ 95% |
| Engine golden tests passing | 100% |
| Time to score 100,000 loan rows in browser | < 3 s on a standard laptop |
| Demo flow "cyclone → group impact → actions" completed | < 2 minutes, no errors |
| Stakeholder interviews validating the problem | ≥ 5, with ≥ 3 confirming the gap |

### 8.2 Product (if adopted internally)

| Metric | Example KPI |
|---|---|
| Early warning value | Collection efficiency in flagged vs unflagged districts after an event |
| Backtest accuracy | % of districts that later showed DPD stress which were flagged high-risk in advance |
| Provisioning precision | Audit observations on climate overlay; overlay variance vs realised loss |
| Insurance | Loss ratio and claims per event on exposed lines |
| Reporting efficiency | Team-days and consultant spend per disclosure cycle |
| Growth | Green loans disbursed in districts flagged as opportunity zones |

---

## 9. MVP scope (summary; full plan in RELEASE-PLAN.md, detail in PRD.md)

**Scoping choice:** lending in depth + insurance as an exposure layer + the group view. Sanket does **not** rebuild the insurer's NatCat / CAT models; it adds forward-looking climate scenarios, the cross-entity view and a repeatable evidence pack, and imports NatCat outputs from V1.

| Module | MVP |
|---|---|
| M1 Hazard Map (heat, rain, cyclone; baseline, 2030, 2050) | Must |
| M2 Data: Demo + Bring-Your-Own-Data | Must |
| M3 Lending engine + scorecards | Must |
| M3b Insurance exposure layer (motor, property; SI in Red today vs future) | Must |
| M4 Group Overview + hotspots | Must |
| M5 Event Simulator | Must |
| M6 Scenario Explorer | Must |
| M8 Assumptions Panel | Must |
| M9 Regulatory mapping (RBI + IRDAI + BRSR Core + IFRS S2 + Ind AS 109) | Must |
| M11 Exports | Must |
| M12 Backtest Lab | Must |
| M13 Business Case | Must |
| M10 Ask Sanket (AI) | Should (v0.2) |
| M7 Early Warning | V1 |

**Release path:** MVP (prove the concept) → V1 internal pilot (real data, NatCat import, PMFBY crop exposure, early warning) → V2 scale (pincode, crop and health modules, lifetime PD, transition risk) → V3 platform.

**Market focus:** Indian financial groups and the NBFC sector first (NBFCs, HFCs and group general insurers). The public build stays generic (NBFC / HFC / GI) with no real institution's name, data or branding.

### Demo narrative (2 minutes)

1. **Problem:** hazard map + group hotspots ("each entity sees only its own book")
2. **Insurance shift:** sum insured in Red districts today vs 2050
3. **Event:** cyclone on the Odisha coast → group loss → suggested actions
4. **Proof:** Backtest Lab on the 2024 heatwave
5. **Money:** Business Case at conservative assumptions
6. **Ask:** "Share anonymised district-level DPD history and NatCat outputs by district for a real pilot"

---

## 10. Constraints and assumptions

- **Budget: ₹0.** Open data; Vercel Hobby (non-commercial, personal use); Open-Meteo free tier (non-commercial, ≤ 10,000 calls/day, CC BY 4.0 attribution); Gemini free tier (rate-limited; inputs may be used to improve Google products).
- **Data:** public climate data + synthetic portfolios only on the public deployment. Real data runs only in the browser in BYOD mode, or in a private enterprise deployment.
- **Methodology:** IPCC-style Hazard × Exposure × Vulnerability; coefficients are documented assumptions pending validation by a risk team.
- **Builder:** solo product owner using Claude Code (or Cursor); heavy processing done once in Google Colab.
- **IP:** the public portfolio version uses only public data and synthetic portfolios. Any version built on employer time, data or mandate follows employer IP policy.

---

## 11. Key risks and mitigations

| Risk | Mitigation |
|---|---|
| Coefficients seen as arbitrary | Assumptions register, editable sliders, sensitivity view, backtest plan |
| Hazard data processing harder than expected | Start with 2 perils (heat, rain); cyclone from IBTrACS is simplest; precompute once |
| Regulatory timeline slips | Lead with P&L protection (collections, claims), not compliance |
| Free-tier limits / outages | Cache forecasts; fall back to last snapshot; AI agent optional |
| Map boundary sensitivity in India | Use boundaries consistent with official depiction of India; note source |
| Incumbents localise | Moat = retail granularity + cross-entity correlation + own-book calibration |

---

## 12. Opportunity

- **Enterprise (inside a financial group):** credit-loss avoidance, better loss ratios, precise provisioning, regulatory readiness, green growth, ESG rating uplift, and a module of a unified group ESG platform.
- **Market:** NBFCs, HFCs, small finance banks, microfinance lenders, cooperative banks and general insurers share the same blind spot. Shapes: SaaS for mid-size lenders, pincode climate score API for embedded underwriting, parametric insurance triggers, advisory-led first stress tests.
- **Portfolio:** demonstrates end-to-end AI product management at the intersection of AI × climate × fintech.

---

## 13. Milestones (indicative, part-time build)

| Phase | Outcome | Duration |
|---|---|---|
| 0. Setup | Repo, docs, CI, design system | 2–3 days |
| 1. Data | District hazard scores (baseline) + synthetic portfolio | 1 week |
| 2. Engine | Scoring engine + golden tests | 1 week |
| 3. Core UI | Map, scorecards, group overview, assumptions | 1–1.5 weeks |
| 4. Event Simulator + Exports | Demo-ready MVP | 1 week |
| 5. Scenarios + Early Warning | Chronic and acute modes | 1 week |
| 6. AI Analyst + polish | Portfolio-ready | 1 week |

See `ROADMAP.md` for the task checklist.

---

## 14. Related documents

`RELEASE-PLAN.md` · `PRD.md` · `METHODOLOGY.md` · `DATA.md` · `ARCHITECTURE.md` · `RULES.md` · `TESTING.md` · `ROADMAP.md` · `DECISIONS.md` · `GLOSSARY.md` · root `CLAUDE.md`
