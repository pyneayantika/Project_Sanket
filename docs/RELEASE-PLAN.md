# Sanket: Release Plan (MVP → V1 → V2 → V3)

> The single view of **what ships when, and why**. PRD.md holds module detail; ROADMAP.md holds the task checklist for the current release.
> Status: proposed · Dec 2026

---

## 1. Scoping principles

1. **Don't rebuild what already exists.** The insurance side already runs NatCat / CAT models. Sanket adds what those models lack: forward-looking climate scenarios, heat and non-property lines, the cross-entity view, and a repeatable evidence pack. It does not build a stochastic catastrophe model.
2. **Lending in depth, insurance as an exposure layer first.** Lending has no existing tool (clear gap, RBI rules coming). Insurance has a mandate (IRDAI Corporate Governance Regulations 2024: board-approved climate risk framework, self-assessment) and existing models, so Sanket starts by showing *where* insurance exposure sits and *how it shifts* under climate change.
3. **The group view is the product.** Every release must strengthen the one thing no single entity can see: correlated exposure across lending and insurance.
4. **Prove before you scale.** MVP proves the concept on synthetic data; V1 proves value on real data with one sponsor; V2 scales depth; V3 becomes a platform.
5. **Each release ends at a decision gate** with explicit exit criteria.

---

## 2. Release overview

| | **MVP** (v0.x) | **V1** Pilot | **V2** Scale | **V3** Platform (horizon) |
|---|---|---|---|---|
| Purpose | Prove the concept, demo-ready | Prove value on real data | Deepen insurance and granularity | Enterprise / market product |
| Data | Real public climate data + synthetic portfolios | + anonymised real aggregates (BYOD / private) + public PMFBY | + pincode, claims history | Live system integrations |
| Lending | Full engine (PD, LGD, ECL overlay) | Calibrated on real DPD | Lifetime PD, staging | Origination API |
| Insurance | **Exposure layer** (motor, property) + illustrative event claims | + **NatCat output import** + PMFBY crop exposure map | + Crop module, health heat module, policy terms | + Life, parametric triggers |
| Group view | Hotspots, correlated event loss | With real NatCat numbers | Pincode-level | Real-time |
| Hazards | Heat, extreme rain, cyclone | + drought, flood zones | + pincode hazard (pilot state) | + more perils |
| Time modes | Baseline, 2030, 2050 (3 scenarios), single events | + 7-day early warning, historical event replay | + scheduled runs | + streaming |
| Users | Demo audience, interviewers, internal champions | 1 lending entity + insurance risk / actuarial + ESG | Multiple entities | Group-wide / external clients |
| Hosting | Vercel Hobby (public, synthetic) | Private / enterprise environment | Enterprise | Enterprise / SaaS |
| Duration (indicative) | 6–8 weeks part-time | ~3 months after sponsorship | ~6 months | 12 months+ |

---

## 3. MVP: "Prove the concept" (v0.1 → v0.2)

### 3.1 Objective

A working, demo-ready prototype that shows, on synthetic portfolios and real public climate data, how climate hazard translates into credit losses, insurance exposure and **group-level correlated risk**, with a credible method for proof (backtest) and value (business case).

### 3.2 Target audience

Internal champions (Group CRO office, credit risk, insurance risk / actuarial, ESG, finance), interviewers and hiring managers (portfolio), and stakeholder interviews.

### 3.3 Scope: IN

| # | Module | What it does in the MVP | Priority |
|---|---|---|---|
| M1 | Hazard Map | 780 districts × heat / rain / cyclone; baseline, 2030, 2050 × 3 NGFS-proxy scenarios; exposure overlay | Must |
| M2 | Data | Demo portfolio (synthetic, seeded) + BYOD upload, column mapping, validation, browser-only processing | Must |
| M3 | Lending engine + scorecards | NBFC MSME, two-wheeler, consumer; HFC home loans → climate PD, LGD, ECL overlay, top districts, drivers | Must |
| M3b | **Insurance exposure layer** | Motor and property: sum insured (SI) by district, **SI in Red districts today vs 2030 / 2050** (climate-shifted exposure), concentration, EWCRS; illustrative AAL clearly labelled | Must |
| M4 | Group Overview | Group exposure, EWCRS, CI10, **group hotspots** (lending + insurance overlap in Red districts) | Must |
| M5 | Event Simulator | Cyclone / flood / heatwave footprint → ΔECL + illustrative claims → group event loss → suggested actions | Must |
| M6 | Scenario Explorer | Scenario × horizon matrix; biggest movers; caveats | Must |
| M8 | Assumptions Panel | All coefficients editable; sensitivity; custom-assumptions badge | Must |
| M9 | Regulatory Mapping | Outputs mapped to RBI draft disclosure framework, RBI NBFC climate Directions (Nov 2025), **IRDAI climate risk self-assessment** (CG Regulations 2024), BRSR Core, IFRS S2, Ind AS 109 ("supports", never "compliant") | Must |
| M11 | Exports | Board summary PDF; Excel | Must |
| M12 | Backtest Lab | Method demo: real 2024 heatwave / Dec 2023 Chennai flood hazard timing + synthetic DPD; recall, precision, lift, lead time | Must |
| M13 | Business Case | ROI, payback, 3 cases; Excel with live formulas | Must |
| M10 | Ask Sanket | Plain-language Q&A over aggregates via pluggable open-model LLM (Groq / OpenRouter-DeepSeek / Gemini / Ollama) | Should (v0.2) |

### 3.4 Scope: OUT (and where it goes)

| Out of MVP | Goes to |
|---|---|
| Stochastic catastrophe model, PML, EP curves, reinsurance layers | Never built in-house; **import** NatCat outputs in V1 |
| 7-day early warning | V1 (needs operational users to act on it) |
| Historical event replay | V1 |
| Crop insurance (PMFBY) | Exposure map V1; full crop module V2 |
| Health / life heat modules | V2 (health), V3 (life) |
| Drought and flood-zone hazard layers | V1 |
| Pincode level | V2 (one pilot state) |
| Policy terms (deductibles, limits) | V2 |
| Lifetime PD, Ind AS 109 staging | V2 |
| Transition risk (PCAF financed emissions) | V2 |
| Real institution data, branding, names | Never on public build |

### 3.5 Release slices

| Slice | Contents | Release |
|---|---|---|
| Foundation | Setup, data pipeline (baseline + future hazard), synthetic portfolios | — |
| Core | M1, M2, M3, M3b, M4, M8 | internal checkpoint |
| Demo-ready | + M5, M6, M9, M11 | **v0.1.0** |
| Proof and money | + M12, M13 | **v0.1.5** |
| AI | + M10 Ask Sanket | **v0.2.0** |

### 3.6 Demo narrative (2 minutes)

1. **Problem:** hazard map + group hotspots: "each entity sees only its own book"
2. **Insurance shift:** "SI in Red districts today vs 2050": the forward-looking view NatCat doesn't give
3. **Event:** cyclone on the Odisha coast → group loss across lending and insurance → actions
4. **Proof:** Backtest Lab (method demo)
5. **Money:** Business Case, conservative case
6. **Ask:** "Anonymised district-level DPD and your NatCat outputs by district, for a real pilot"

### 3.7 MVP exit criteria (gate to V1)

| Type | Criterion |
|---|---|
| Product | All Must modules meet PRD acceptance criteria; demo flow runs in < 2 minutes without errors |
| Quality | All golden, property and leakage tests pass; Lighthouse performance ≥ 80, accessibility ≥ 90 |
| Validation | ≥ 5 stakeholder interviews (≥ 1 insurance risk / actuarial, ≥ 1 credit risk, ≥ 1 finance); ≥ 3 confirm the gap |
| Discovery | Answers to the NatCat discovery questions (`docs/research/interview-guide.md`) |
| Sponsorship | A named sponsor (ideally Group CRO office) willing to provide anonymised aggregates for V1 |

**If the gate fails:** reposition based on interview evidence (e.g., insurance-first, microfinance focus) before building V1.

---

## 4. V1: "Prove value on real data" (internal pilot)

### 4.1 Objective

Run Sanket on real, anonymised, aggregated data for **one lending entity and the general insurance entity**, combine it with the insurer's existing NatCat outputs, and produce the first **real** evidence: backtest result, calibrated coefficients, and an IRDAI self-assessment evidence pack.

### 4.2 Pre-conditions

- MVP gate passed; sponsor named
- Data access approved by Risk / InfoSec; deployment inside the organisation's environment (no external LLM; `selfhosted` only)
- Ownership agreed: Risk owns methodology and validation; ESG owns product and data assembly (BRIEF.md §6)

### 4.3 Scope: IN

| Theme | Feature |
|---|---|
| **Real backtest** | DPD30+ history by district × segment × month for one lending entity → real recall / lead time headline |
| **Calibration v1** | First estimate of β from real DPD response to past events; sensitivity bands; replaces illustrative A-01 for that entity |
| **NatCat import** | Upload insurer's event loss tables or AAL by district / line → replace illustrative claims; combined group view with real catastrophe numbers |
| **IRDAI self-assessment pack** | Export: exposure maps, scenario shifts, hotspot list, methodology, assumptions register, sign-off page |
| **PMFBY crop exposure map** | Public PMFBY district data (sum insured, claims) × drought / excess-rain hazard, today vs 2050 |
| **New hazards** | Drought (SPI-based) and flood-hazard zones |
| **Early warning** | 7-day district alerts for exposed books; email / Teams digest to collections and claims teams |
| **Historical event replay** | Replay past cyclones (IBTrACS 1980–), major floods and heatwaves on today's portfolio; empirical loss ranking |
| **Loss attribution by peril** | Rupee attribution of ΔECL / claims by peril (option C: pro-rata split, with a rule for when the PD cap or LGD limit binds); MVP shows score contributions only (A-25) |
| **Common model subset** | Recompute future hazard with the same CMIP6 models in every scenario and the reference (the 24 shared by SSP1-2.6, SSP2-4.5 and SSP3-7.0), per-model CCKP files; retires A-20 |
| **Ask Sanket (enterprise)** | Same features on a self-hosted open-weight model |
| **Enterprise basics** | Private hosting, SSO or access list, audit log of runs and assumption changes |

### 4.4 Scope: OUT (V2+)

Pincode level · crop loss modelling · health / life modules · policy terms and reinsurance net view · lifetime PD · transition risk · system integrations.

### 4.5 Success metrics

| Metric | Target |
|---|---|
| Real backtest | Headline produced and reviewed by Risk; recall and lead time reported with confidence range |
| Calibration | β estimates for ≥ 2 segments with documented method; sensitivity of ΔECL reported |
| Insurance | NatCat outputs imported for ≥ 1 line; hotspot list reviewed by actuarial |
| Regulatory | IRDAI self-assessment pack used (or reviewed) in the annual cycle |
| Adoption | ≥ 3 teams (credit risk, insurance risk / actuarial, ESG) use outputs in a real meeting or report |
| Early warning | Alerts issued for ≥ 1 real event; feedback from collections / claims recorded |

### 4.6 Exit criteria (gate to V2)

Risk sign-off on methodology for pilot use · sponsor decision to extend to more entities · budget / resourcing for V2 agreed.

---

## 5. V2: "Scale depth" (multi-entity)

### 5.1 Objective

Extend to more entities and deepen insurance coverage where catastrophe models are weakest (crop, health), with finer granularity and accounting-grade credit outputs.

### 5.2 Scope: IN

| Theme | Feature |
|---|---|
| **Granularity** | Pincode level for one pilot state (vector tiles; pincode hazard) |
| **Crop module** | Area-yield logic (threshold vs actual yield × SI), crop calendars (Kharif / Rabi), district yield history (ICRISAT DLD), drought / excess-rain impact; aware of YES-TECH yield estimates |
| **Health heat module** | Heat → hospitalisation claims uplift for health portfolios |
| **Policy terms** | Deductibles, limits, reinsurance net view on imported NatCat losses |
| **Credit depth** | Lifetime PD, Ind AS 109 staging, climate overlay by stage |
| **Transition risk** | PCAF financed emissions for motor vehicle loans and mortgages; carbon-intensity view |
| **All lending entities** | NBFC + HFC + others in group |
| **Automation** | Scheduled monthly runs; data pipeline from internal sources; model-risk documentation pack |
| **Integration (first)** | Export climate score by district to underwriting / credit policy teams |

### 5.3 Success metrics

Climate overlay used in at least one quarterly ECL discussion · crop and health views reviewed by insurance actuarial · ≥ 2 entities on monthly runs · model documentation accepted by model validation.

---

## 6. V3: "Platform" (horizon)

Group-wide enterprise platform or external product: life module, parametric insurance triggers, real-time early warning, origination / underwriting API (pincode climate score), multi-tenant SaaS for other NBFCs / HFCs / insurers. Scoped only after V2 evidence.

---

## 7. Dependencies and risks by release

| Release | Key dependency | Key risk | Mitigation |
|---|---|---|---|
| MVP | Colab climate processing | Data work slower than expected | Mock hazard file first (ROADMAP Phase 1 shortcut) |
| MVP | Stakeholder access | Interviews hard to schedule | Start interviews in parallel with build |
| V1 | Sponsor + data approval | No access to DPD or NatCat outputs | Accept aggregated data only; offer browser-only processing |
| V1 | Ownership agreement | ESG seen as owner of risk numbers | Risk-owned methodology; ESG as product owner |
| V2 | Model validation capacity | Validation backlog | Documentation pack from V1; phased sign-off |
| All | Regulation timing | RBI guidance delayed | Lead with P&L and IRDAI self-assessment, not RBI compliance |

---

## 8. What "done" looks like for this plan

- MVP shipped as v0.2.0 with demo, docs and case study
- Interview findings recorded; discovery answers on NatCat captured
- V1 proposal (one page) ready for sponsor: scope §4, data request (DATA.md §3.4–3.5), ownership, success metrics
