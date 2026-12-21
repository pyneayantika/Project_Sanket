# Case study: Sanket, climate risk signals for Indian finance

> Portfolio case study · MVP prototype, release v0.2.1 · December 2026
> Everything shown runs on synthetic data. Coefficients are illustrative assumptions, not validated. Not regulatory, credit or investment advice.

**In one line:** I scoped, specified and shipped a district-level climate risk engine that shows an Indian financial group how heat, extreme rain and cyclones hit its loan books and insurance portfolio *together*. It turns that into decisions: provisions, collections, accumulation limits and a business case.

**My role:** product owner and sole builder. I wrote the brief, PRD, methodology and release plan, made every product and methodology call (79 recorded decisions), and built it with two AI coding agents working from those documents.

---

## 1. The problem

Climate risk in Indian finance arrives through millions of small borrowers and policyholders, district by district. Examples: an MSME owner whose shop floods, a two-wheeler borrower who can't work through a heatwave, a motor policy written on a cyclone coast. Heatwaves have already shown up in lenders' collection efficiency and microfinance asset quality. Regulators are moving too: RBI's draft climate disclosure framework (2024), RBI's 2025 Directions for NBFCs, IRDAI's 2024 governance rules, and SEBI's BRSR.

Three gaps stood out:

1. **The signal comes too late.** Stress is visible only once overdue buckets rise.
2. **Each entity sees only its own book.** A group with lending, housing finance and general insurance can't see that one cyclone hits all three in the same districts.
3. **The available tools don't fit.** Global platforms are built for sovereigns and large corporates. Consultant stress tests are one-off. Public climate data is raw.

**Problem statement:** Indian retail-focused financial groups can't see, quantify or act on how physical climate events will hit their loan books and insurance portfolios, at the granularity where the risk lives and across entities at the same time.

## 2. Users and jobs to be done

| User | Job |
|---|---|
| Group CRO / Board Risk Committee | "When a cyclone forecast hits our coast, show total group exposure within the hour, so I can brief the board before losses land." |
| Credit risk analyst (NBFC, HFC) | "Give me a defensible, segment-level climate overlay on ECL that auditors accept." |
| Collections head | "Before heatwave season, tell me which districts and segments will see stress." |
| Actuary (general insurance) | "Show sum insured in flood and cyclone zones next to our lending exposure there." |
| ESG / disclosure lead | "One engine that feeds RBI, BRSR and IFRS S2 disclosures with numbers, not narrative." |

I also wrote down who would own what inside a group: Risk owns the methodology, Finance books the overlay, the business acts on it, and ESG builds and runs the product. A risk tool with no clear owner doesn't get used.

## 3. What I built

A web app with 13 modules. It runs on real public climate data and a synthetic group portfolio of 48,000 loans and 22,000 insurance policies.

- **Hazard Map:** heat, extreme rain and cyclone scores for 792 district records, today and in 2030 and 2050 under three NGFS-style scenarios (from IMD gridded data, World Bank CCKP CMIP6 and NOAA IBTrACS).
- **Entity scorecards and Group Overview:**
  - lending: climate-adjusted PD, LGD and ECL overlay;
  - insurance: sum insured in high-hazard districts;
  - group: one combined district score.
- **Event Simulator:** pick a footprint, such as an Odisha coast cyclone. It shows group loss across all three entities, the split by district and segment, and suggested actions.
- **Scenario Explorer, Assumptions Panel, Regulatory mapping:**
  - Scenario Explorer: a scenario × horizon matrix with a change map.
  - Assumptions Panel: every coefficient is editable, with a sensitivity view.
  - Regulatory mapping: 18 mapping rows from the issuers' own texts, plus what Sanket does *not* cover.
- **Backtest Lab:** point-in-time flags on past events (the 2024 North India heatwave and the December 2023 Chennai floods). It measures recall, precision, lift and lead time.
- **Business Case:** annual benefit, payback and 3-year ROI, exported to Excel with live formulas.
- **Bring-Your-Own-Data:** upload a real portfolio; it is processed in the browser only.
- **Exports:** an Excel workbook and a 2-page board summary.
- **Ask Sanket:** plain-language questions about the results, answered by a swappable open AI model.

## 4. Key decisions and trade-offs

| Decision | Why | What I gave up |
|---|---|---|
| **District level, not pincode** | About 780 districts cover India with open data I can process. Pincode needs data and compute the MVP can't justify. | Precision inside large districts; pincode is planned for V2. |
| **Lending in depth, insurance as an exposure layer, no catastrophe model** | Insurers already run vendor NatCat models; rebuilding one would be weaker and slower. My edge is the cross-entity view and forward-looking scenarios. | Claims figures stay illustrative until V1 imports the insurer's own NatCat outputs. |
| **Score in the browser; uploaded data never leaves it** | Risk teams won't send loan books to a prototype. The browser enforces it (CSP `connect-src 'self'`), and a test plants marker values in an upload and fails if any request, storage or log carries them. | No server-side persistence or sharing of results. |
| **Transparent, editable coefficients over a black box** | A climate overlay that auditors can't trace is worse than none. Every formula lives in one methodology document, mirrored in config, and is editable in the app. | The numbers are visibly assumptions. I chose credibility over impressive-looking precision. |
| **Backtest with honest framing** | Flags use only data dated on or before each as-of date. I planted look-ahead data to prove the leakage tests catch it. The DPD history is synthetic, so the Lab shows a "method demo" banner and never presents the results as evidence. | A weaker-sounding headline today, in exchange for a method a risk team can trust on their own data. |
| **Business case as live-formula Excel** | Finance teams rebuild every vendor's ROI in their own spreadsheet. Shipping the formulas lets them swap in their inputs. | More build effort than a static number. |
| **AI explains; it never calculates** | The model answers through tool calls over aggregated engine output. Each answer shows the provider, the model and the exact data sent. Uploaded data needs an explicit opt-in, and enterprise mode allows only a self-hosted model. | Answers are limited to what the engine has computed, by design. |
| **Regulatory mapping read from the source texts** | Reading the issuers' own documents changed the mapping. The 2025 RBI NBFC climate Directions cover only deposit-taking NBFCs and HFCs, and their operative paragraphs cover green deposits only. IRDAI's 2024 rules require a Board climate risk framework; I could not find the "climate risk self-assessment" I had planned around, and that question is still open. | Fewer, narrower rows, each saying "mapped to" or "supports", never "compliant". |
| **₹0 budget** | Open data, a free hosting tier and free-tier AI with fallback across providers. | Rate limits and a non-commercial hosting licence; fine for a prototype. |

## 5. How I worked

- **Documents first, then code.** BRIEF → RELEASE-PLAN (MVP, V1, V2 with decision gates) → PRD with acceptance criteria → METHODOLOGY as the single source of truth for every number. The coding agents worked from these, and contract tests check that the code still matches the methodology.
- **Two AI coding agents, one handover file.** One agent ran locally and one in the cloud. GitHub and a progress log were the handover between them, and every non-trivial choice became a decision record (79 in total).
- **Quality gates in CI:**
  - unit, property and golden tests, with coverage gates (engine ≥ 95%);
  - performance budgets;
  - browser tests with accessibility checks on every page;
  - Lighthouse;
  - a dependency audit.

## 6. Results

| Measure | Target | Result |
|---|---|---|
| Districts with all three hazard scores | ≥ 95% | 788 of 792 records (99.5%) |
| Score 100,000 rows in the browser | < 3 s | 0.73 s scoring, 0.81 s through the worker, 0.65 s to read and check an upload (CI, median of 3) |
| Golden, property and leakage tests | 100% passing | 947 unit tests passing; engine coverage gate met |
| Demo flow, end to end | < 2 minutes, no errors | Each step runs in the browser tests (21 passing); the timed run-through comes with the demo video |
| Lighthouse (desktop) | Performance ≥ 80, accessibility ≥ 90 | Performance 90–100, accessibility 100 on every page; mobile performance is lower (information only) |
| Stakeholder interviews | ≥ 5, with ≥ 3 confirming the gap | **Not started**; next step |

Shipped in three milestones: demo-ready MVP (v0.1.0), proof and money with the Backtest Lab and Business Case (v0.1.5), and Ask Sanket (v0.2.1, released).

## 7. What went wrong, and what I changed

- **I shipped a release on a red build.** v0.2.0 was tagged while the production build was failing, so the browser tests never ran on that work. Once the build was fixed, they found three more faults:
  - the Ask page froze the "is an AI key set" status at build time;
  - one test could never find its link;
  - one banner failed the colour contrast check.

  I fixed them, made one test that had been passing without checking anything actually run in CI, and re-released as v0.2.1. **Rule now: a release needs a green CI run, including browser tests, on the exact commit.**
- **A flaky performance gate.** The 100k-row budget failed 2 of 7 merges with no code change, because of noise from coverage and parallel tests. I moved the timing tests into their own step and use the median of 3 runs. The budget stayed at 3 s, so a real slowdown still fails.
- **Assumptions about regulation.** Two of my assumptions failed when I read the primary sources (section 4). The mapping is narrower but defensible.

## 8. What's next

1. **Design and demo.** A presentation-grade UI pass, then a 2-minute demo video.
2. **Deploy** a public preview.
3. **MVP gate (RELEASE-PLAN §3.7).** At least 5 stakeholder interviews (credit risk, insurance risk, finance), answers to the NatCat discovery questions, and a sponsor willing to share anonymised aggregates. If the gate fails, I reposition on the interview evidence (for example insurance-first or microfinance) before building V1.
4. **V1 pilot**, if the gate passes:
   - a real backtest on anonymised DPD history;
   - a first calibration of the PD sensitivities;
   - import of the insurer's NatCat outputs to replace illustrative claims;
   - an IRDAI evidence pack;
   - 7-day early warning.

## The ask

To run a real pilot, Sanket needs anonymised district-level DPD history and NatCat outputs by district. The Backtest Lab and the Data page already take these files in the browser, so nothing is uploaded.

---

Further reading in this repository: [`README.md`](../README.md) · [`BRIEF.md`](BRIEF.md) · [`RELEASE-PLAN.md`](RELEASE-PLAN.md) · [`METHODOLOGY.md`](METHODOLOGY.md) · [`DECISIONS.md`](DECISIONS.md)
