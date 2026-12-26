# Sanket: V1 Plan ("From prototype to early warning, then real data")

> Status: Draft for build · Follows MVP v0.x · Owner: Product Owner, ESG and Sustainability · Last updated: Dec 2026
> Builds on: `RELEASE-PLAN.md` §4, `BRIEF.md` §7 and §9, `PRD.md` M7, `METHODOLOGY.md` §12–13, `BUSINESS-CASE.md`
> In the app: the Early Warning tab (`/alerts`) previews this plan until M7 ships (ADR-097).

---

## 1. Why V1, and why it is split in two

The MVP proved the concept. Its most useful finding came from the Backtest Lab (task 4.5.3): **the chronic score shows *where* risk lives, but it does not catch a sudden heat spike.** On the 2024 heatwave demo, the chronic score had lift 0.9× (no better than random) while the anomaly-based acute method had lift 2.8×. V1 therefore leads with **early warning**: the *when*.

`RELEASE-PLAN.md` §4 defines V1 as an internal pilot on real data. That needs a sponsor, data approval and private hosting, none of which a solo ₹0 build controls. So V1 is split:

| Track | Name | Depends on | Hosting | Data |
|---|---|---|---|---|
| **V1a** | Public V1: "Early warning and deeper hazards" | Nothing external; buildable now | Vercel Hobby (public) | Real public climate data + synthetic portfolios |
| **V1b** | Pilot V1: "Prove value on real data" | Named sponsor, Risk and InfoSec approval | Private / enterprise | Anonymised real aggregates + insurer NatCat outputs |

V1a makes the product credible and demo-strong. V1b is what turns it into evidence. V1a is designed so V1b is mostly **plugging in real data**, not new building.

---

## 2. Carry-over from MVP (do first)

| Item | Why | Done when |
|---|---|---|
| Fix the 6 Windows-only test failures (line endings, timeouts) | Clean baseline | `.gitattributes` with LF; data tests have longer timeouts; 926/926 pass on Windows and CI |
| Official LGD modifications file → data v0.1.2 (v0.1.1 went to the 2026-12-26 data refresh, ADR-099) | Replace the compiled crosswalk | Crosswalk rows traced to LGD; 4 VERIFY rows (Maihar, Pandhurna, Kushavati, Meluri) resolved |
| Backtest Lab wording | Avoid "Sanket would have flagged 41%" for the chronic method | Headline names the method; lift ≈ 1.0 shows "not designed for short-term spikes"; acute result leads |
| Blank tabs | Never a blank page | `/alerts` and `/ask` show a preview or "add a key to enable" state until V1a ships them (`/alerts` done, ADR-097) |
| Ship MVP tag | Clear version line | `v0.2.0` tagged; demo link and screen recording ready |

---

## 3. V1a scope: Public V1 (buildable now, ₹0)

Priority: **P0** must ship, **P1** should ship, **P2** if time allows.

| # | Feature | Priority | What the user gets | Data source |
|---|---|---|---|---|
| A1 | **M7 Early Warning (live)** | P0 | Next-7-day alerts for districts with group exposure: district, peril, Amber / Red, day, exposure by entity, suggested action | Open-Meteo forecast API for district centroids (free, non-commercial, CC BY 4.0) |
| A2 | **Acute method in the engine** | P0 | Anomaly-based scoring: heat and rain relative to each district's own normal, the method the Backtest Lab tested on demo data | IMD 1991–2020 climatology (already cached) + forecast |
| A3 | **Historical event replay** | P0 | Replay past cyclones, floods and heatwaves on today's portfolio; ranked by group loss | IBTrACS (1980 onwards), IMD daily records |
| A4 | **"Why this score" in rupees** | P1 | Driver split of ΔECL and claims by peril and segment (deferred from MVP) | Engine outputs |
| A5 | **Ask Sanket (live, aggregates only)** | P1 | Plain-language Q&A on the results; shows provider and a "check the numbers" note | Groq free tier (default), OpenRouter or Gemini fallback |
| A6 | **NatCat import (template + synthetic sample)** | P1 | Upload an event loss table or AAL by district and line; replaces illustrative claims in the group view | Template in `DATA.md`; synthetic sample file only in public mode |
| A7 | **IRDAI self-assessment pack (export)** | P1 | One export: exposure maps, scenario shifts, hotspot list, methodology, assumptions register, sign-off page | Engine outputs |
| A8 | **Drought hazard (SPI)** | P2 | Fourth peril for agri-linked books and crop exposure | IMD gridded rainfall (cached) |
| A9 | **PMFBY crop exposure map** | P2 | District crop sum insured and claims × drought / excess-rain hazard, today vs 2050 | Public PMFBY district data (availability and terms to verify) |
| A10 | **Flood-hazard zones** | P2 | River-flood layer alongside extreme rain | Open global flood hazard maps, e.g. JRC (licence to verify) |
| A11 | **Taxonomy tag (placeholder)** | P2 | "Adaptation-relevant" tag on green and resilience lending, ready for India's Climate Finance Taxonomy annexes | DEA framework (Dec 2026); thresholds pending |

### 3.1 Acceptance criteria (P0)

**A1 Early Warning**
- [ ] Forecast fetched for every scored district centroid in batches; cached 6 hours; "last updated" time shown
- [ ] Stays within the free quota (no more than 10,000 calls a day, batched)
- [ ] If the API fails, the last cached snapshot is shown with a warning; never a blank page
- [ ] Alert table filters by entity, peril and band; each row links to the district panel and the suggested action
- [ ] Attribution "Weather data by Open-Meteo.com" visible
- [ ] No portfolio data sent anywhere: the forecast request carries only coordinates

**A2 Acute method**
- [ ] Formula, thresholds and anomaly baseline added to `METHODOLOGY.md` (new section, version bump, ADR)
- [ ] Golden tests with hand-calculated cases; leakage tests (flags use only data dated on or before the flag)
- [ ] Backtest Lab shows chronic and acute side by side, with metric definitions (flag rule, stress rule, window)

**A3 Historical event replay**
- [ ] At least 5 preset events (for example Fani 2019, Amphan 2020, Chennai floods 2023, North India heatwave 2024, a Gujarat cyclone)
- [ ] Footprint from IBTrACS or IMD; loss computed on today's portfolio; events ranked by group loss
- [ ] Labelled "today's portfolio, past event", not a claim about what was actually lost

---

## 4. V1b scope: Pilot V1 (needs a sponsor)

From `RELEASE-PLAN.md` §4.3, unchanged in intent.

| # | Feature | What it proves |
|---|---|---|
| B1 | **Real backtest** on DPD30+ history by district × segment × month (24 months or more) | Real recall, precision, lift and lead time, with confidence ranges |
| B2 | **Calibration v1**: β estimated from real DPD response to past events | Replaces illustrative coefficients for that entity; sensitivity bands |
| B3 | **Real NatCat import** for at least 1 insurance line | Combined group view with real catastrophe numbers |
| B4 | **Early warning on a real event** | Alerts issued; collections or claims feedback recorded |
| B5 | **IRDAI pack in the annual cycle** | Used or reviewed by insurance risk |
| B6 | **Enterprise basics**: private hosting, access list or SSO, audit log of runs and assumption changes | InfoSec acceptance |
| B7 | **Ask Sanket on a self-hosted open-weight model** | No external LLM calls in enterprise mode |

**Pre-conditions:** MVP gate passed (5 or more interviews, 3 or more confirming the gap); sponsor named; data approval from Risk and InfoSec; ownership agreed (Risk owns method and model review, ESG owns product and data assembly).

---

## 5. Out of scope for V1 (V2 and later)

Pincode level · crop loss modelling · health and life modules · policy terms and reinsurance net view · lifetime PD and staging · transition risk (PCAF) · system integrations · multi-tenant SaaS.

---

## 6. Success metrics

| Track | Metric | Target |
|---|---|---|
| V1a | Early warning live | Alerts refresh on schedule for 2 weeks with no blank page; quota never exceeded |
| V1a | Acute method | Golden and leakage tests green; Lab shows both methods with definitions |
| V1a | Replay | 5 events replayed under 3 s each in the browser |
| V1a | Demo | "Forecast → alert → action → past-event proof" runs in under 2 minutes |
| V1a | Audience | 5 or more practitioner conversations from the demo; at least 1 data-sharing lead |
| V1b | Real backtest | Headline produced and reviewed by Risk |
| V1b | Calibration | β for 2 or more segments with documented method |
| V1b | Adoption | 3 or more teams use outputs in a real meeting or report |

---

## 7. Build order (indicative, part-time)

| Step | Work | Duration |
|---|---|---|
| 0 | Carry-over (§2), tag v0.2.0 | 2–3 days |
| 1 | A2 acute method: methodology, engine, tests | 3–4 days |
| 2 | A1 early warning: fetch, cache, alert table, fallback | 4–5 days |
| 3 | A3 historical replay | 3 days |
| 4 | A4 rupee drivers, A5 Ask Sanket | 3–4 days |
| 5 | A6 NatCat import, A7 IRDAI pack | 4 days |
| 6 | P2 items as time allows (A8–A11) | 1–2 weeks |
| 7 | Tag v1.0.0-public; record demo; open V1b conversations | 2 days |

V1b starts only when a sponsor is named, and runs about 3 months from data access.

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| Forecast API limits or outages | Batch calls, 6-hour cache, last-snapshot fallback |
| Acute method over-fitted to the planted demo effect | Define it from first principles in `METHODOLOGY.md` before looking at Lab results; test on 2 or more events, including one with no planted effect |
| Alerts read as operational advice on synthetic data | "Demo portfolio" banner on every alert; suggested actions worded as options |
| New data sources with unclear licences (PMFBY, flood maps) | Verify terms before use; keep them P2 |
| No sponsor for V1b | V1a still stands as a complete public product; reposition from interview evidence |
| Scope creep | P0 first; nothing from §5 enters V1 without an ADR |

---

## 9. Hand-off prompt for the coding agent

```
Read CLAUDE.md, docs/PROGRESS.md, docs/V1-PLAN.md and docs/RELEASE-PLAN.md §4.
We are starting V1a (public, synthetic portfolios, ₹0). Do the carry-over items in V1-PLAN.md §2 first.
Then work in the order of §7. For each feature:
- Write or update the METHODOLOGY.md section first, bump the version and add an ADR when a formula changes.
- Meet the acceptance criteria in §3.1; add golden, leakage and component tests.
- Never send portfolio data to any external service; forecast calls carry coordinates only.
- Run lint, typecheck and tests; commit in small steps; add a line to PROGRESS.md.
Do not build anything listed in §4 (V1b) or §5. Stop and ask if a step conflicts with METHODOLOGY.md.
```
