# Sanket: Business Case

> **What this document is:** the plain-language business case for Sanket. It covers what the product is, why it exists, how it works, why it is built this way, how it creates value for Indian finance, what comes next, where it is ultimately heading, and how anyone can try it.
> **Live product:** [sanket-ashen.vercel.app](https://sanket-ashen.vercel.app) · Release v0.2.1 · Methodology v0.12 (Pilot) · December 2026
> **Read with care:** everything in the public product runs on real public climate data and a **synthetic** (made-up) portfolio. The coefficients are illustrative assumptions, not validated parameters. Nothing here is regulatory, credit or investment advice.

---

## 1. Sanket at a glance

**Sanket** (Hindi, Bengali and Sanskrit for *signal* or *early indication*) is a climate risk engine for Indian financial groups. It scores every Indian district for heat, extreme rain and cyclone hazard. It then shows, in rupees, what those hazards mean for a group's loans and insurance policies **together**.

| Question | Short answer |
|---|---|
| **What problem?** | Lenders and insurers in India see climate stress only after borrowers miss payments or claims arrive. Each company in a group sees only its own book. |
| **Who is it for?** | Retail-heavy financial groups: non-bank lenders (NBFCs), housing finance companies (HFCs) and general insurers (GI), and the risk, finance and ESG teams inside them. |
| **What does it do?** | Turns climate hazard into the numbers these teams already use: probability of default (PD), loss given default (LGD), the expected credit loss (ECL) overlay, expected claims, and one **group loss** across all entities. |
| **What makes it different?** | It works at district level, for millions of small borrowers, and across lending and insurance at the same time. It is transparent (every formula is open and editable) and private (a user's data never leaves their browser). |
| **Where is it now?** | A working MVP prototype, live on the public web with demo data, plus a trial mode for real data. Next step: a pilot with one financial group. |
| **What is the end goal?** | Make climate risk an everyday input into lending, collections, underwriting and capital decisions, not a once-a-year disclosure. |

---

## 2. The problem: why Sanket exists

### 2.1 Where climate risk actually hits Indian finance

In many countries, climate risk in finance is discussed in terms of big companies, power plants and government bonds. In India, it arrives through **millions of small customers**:

- an MSME owner whose shop floods in a monsoon cloudburst;
- a delivery rider on a two-wheeler loan who cannot work through a 47 °C heatwave;
- a family whose home loan sits in a district that floods every few years;
- a motor or property insurance policy written on a cyclone coast.

When these hazards strike, the effects show up in a lender's **collections** (customers pay late) and an insurer's **claims** (more and bigger claims). This is already happening. Heatwaves have reduced lenders' collection efficiency and hurt microfinance asset quality in recent years (sources in `BRIEF.md` §2).

Regulators are also moving. RBI published a draft climate disclosure framework (2024) and Directions for NBFCs (2025), IRDAI's 2024 governance rules expect insurers' boards to approve a climate risk framework, and SEBI's BRSR asks listed companies to report on sustainability.

### 2.2 The three gaps

| Gap | What it looks like | Who feels it | Cost |
|---|---|---|---|
| **1. The signal comes too late** | Stress is visible only once loans become 30+ days overdue | Credit risk, collections | Losses are reacted to, not prevented |
| **2. Each entity sees only its own book** | The lending company, the housing finance company and the insurer each look at their own data | Group risk officer (CRO), board | One cyclone can hit all three in the same districts, and nobody sees the combined hit |
| **3. Today's tools don't fit** | Global climate platforms are built for countries and large corporates; consultant stress tests are one-off; public climate data is raw | Risk, finance, ESG | High cost, little decision value, nothing repeatable each quarter |

There is also a provisioning problem. Most lenders either ignore climate in their expected credit loss or add a **blanket buffer**: a round number with no link to where the risk actually sits. That is either too little (a hidden risk) or too much (capital locked up for nothing).

### 2.3 The problem in one sentence

> Indian retail-focused financial groups cannot see, quantify or act on how physical climate events will hit their loan books and insurance portfolios, at the granularity where the risk lives, and across entities at the same time.

---

## 3. The product: what Sanket is

Sanket is a web application. A user opens it in a browser, with no installation and no login. It has 13 modules, grouped here by the question each answers.

| Question a user asks | Module | What they see |
|---|---|---|
| Where is the climate hazard? | **Hazard Map** | Every district scored 0–100 for heat, extreme rain and cyclone, today and in 2030 and 2050 under three climate scenarios, colour-banded Green, Amber or Red |
| What does it mean for each company? | **Entities** (scorecards) | For each lending segment: climate-adjusted PD, LGD and the ECL overlay. For insurance: how much sum insured sits in high-hazard districts today versus in the future |
| What does it mean for the whole group? | **Overview** | Group exposure, the group climate risk score, and **hotspots**: districts where lending and insurance exposure both sit in Red |
| What if a cyclone hits tomorrow? | **Event Simulator** | Pick a past-style event (for example an Odisha coast cyclone). See the group loss across lending and insurance, the districts and segments driving it, and suggested actions |
| How does this change by 2050? | **Scenarios** | A scenario × horizon matrix and a map of which districts change most |
| Do I trust the numbers? | **Assumptions** | Every coefficient is visible and editable, with a sensitivity view showing which assumption moves the result most |
| Would this have warned us in the past? | **Backtest Lab** | Flags raised using only data available at the time, tested against past events (the 2024 North India heatwave, the December 2023 Chennai floods): recall, precision, lift and lead time |
| Is it worth the money? | **Business Case** | Annual benefit, payback and 3-year return on investment, exported to Excel with live formulas |
| Which rules does this support? | **Regulatory** | Outputs mapped, row by row, to RBI, IRDAI, SEBI BRSR, IFRS S2 and Ind AS 109 texts, plus an honest list of what Sanket does not cover |
| Can I ask in plain words? | **Ask Sanket** | Questions answered by an AI model over aggregated results only |
| Can I use my own data? | **Data** | Upload a portfolio file; it is processed in the browser only |
| Can I take this to the board? | **Export** | An Excel workbook and a 2-page board summary |
| What exactly is the method? | **Methodology** | The full rulebook: every formula, coefficient and threshold, with a dated version history |

**Scope today.** Lending is modelled in depth. Insurance is an **exposure layer**: it shows where insured value sits and how that shifts, with illustrative claims for events. Sanket does not build a catastrophe model, because insurers already run vendor catastrophe models. Sanket adds what those lack: the forward-looking climate view and the cross-entity view.

---

## 4. How Sanket works

### 4.1 The logic in four layers

Sanket follows the IPCC's standard risk framing: **risk = hazard × exposure × vulnerability**, then translated into money.

```mermaid
flowchart LR
  H["1. Hazard<br/>How exposed is each district<br/>to heat, rain, cyclone?<br/>(score 0–100)"] --> E["2. Exposure<br/>How much of the book<br/>sits in each district?<br/>(₹ loans, ₹ sum insured)"]
  E --> V["3. Vulnerability<br/>How sensitive is each segment<br/>to each hazard?<br/>(β and γ coefficients)"]
  V --> F["4. Financial impact<br/>Climate PD, LGD, ΔECL,<br/>expected claims,<br/>group loss"]
```

1. **Hazard.** Public climate data is turned into a 0–100 score per district and peril. Heat comes from IMD daily temperature, rain from IMD daily rainfall, cyclones from NOAA's historical storm tracks, and future climate from the World Bank's downscaled CMIP6 projections.
2. **Exposure.** The portfolio says how many rupees of loans and sum insured sit in each district and segment.
3. **Vulnerability.** Each segment reacts differently. A two-wheeler borrower's income suffers in a heatwave; a salaried home-loan borrower's income barely does, but their house (the collateral) is exposed to floods. These sensitivities are coefficients (β for PD, γ for LGD) listed in the methodology.
4. **Financial impact.** The engine combines the three:

```
PD_climate   = PD_base × (1 + Σ β × hazard)      capped at 3 × PD_base
LGD_climate  = LGD_base + Σ γ × hazard           secured loans only; halved if the collateral is insured
ΔECL         = PD_climate × LGD_climate × EAD − PD_base × LGD_base × EAD
Claims_event = Sum insured × damage ratio (segment, peril, band)
Group loss   = Σ ΔECL + Σ Claims_event
```

**ΔECL** (the "climate overlay") is the extra expected credit loss caused by climate. It is the number a finance team would add to its provisions. **Group loss** is the combined hit to lending and insurance from one event: the number no single company in the group can see today.

### 4.2 How the technology fits together

| Part | What it is | Why |
|---|---|---|
| **Data pipeline** | Python scripts run once, offline, that download public climate data and compute the district scores | Heavy work done once; the app then loads small ready-made files |
| **Web app** | A Next.js application hosted on Vercel | Fast, free to host for a prototype, one project for pages and the small server part |
| **Scoring engine** | Pure TypeScript functions that run **in the user's browser**, in a background thread | The user's portfolio never has to travel to a server; 100,000 loans score in under a second |
| **Server functions** | Two small functions: one for Ask Sanket (calls the AI provider with aggregates only), one for weather forecasts (for the future early warning) | The AI key stays on the server; nothing else needs a server |
| **No database** | Nothing is stored; uploaded data lives in memory and disappears when the tab closes | Privacy by design, and nothing to secure or pay for |

---

## 5. Why Sanket is built this way

Each major choice was made on purpose and recorded as a decision (`DECISIONS.md`). The most important ones:

| Choice | Why | What we gave up |
|---|---|---|
| **District level, not pincode** | About 780 districts cover India with open data the MVP can process | Precision inside large districts (pincode is planned for V2) |
| **Lending in depth, insurance as an exposure layer** | Lenders have no climate tool today; insurers already run catastrophe models. Rebuilding one would be slower and weaker | Insurance claims stay illustrative until the pilot imports the insurer's own catastrophe outputs |
| **Group view as the core** | It is the one thing no single entity can see, so it is the hardest for anyone else to copy | A narrower first market (groups with lending and insurance) |
| **Processing in the browser** | Risk teams will not send loan books to a prototype. In Sanket, the browser enforces that data cannot leave, and a test proves it | No saved results or sharing between users |
| **Transparent, editable coefficients** | A climate overlay that an auditor cannot trace is worse than none. Every number traces to one methodology document | The numbers are visibly assumptions; credibility over impressive-looking precision |
| **Honest backtest** | Flags use only data dated on or before each test date (no hindsight). Demo results carry a "method demo" banner and are never shown as evidence | A weaker headline today, for a method a risk team can trust on its own data |
| **Business case as live-formula Excel** | Finance teams rebuild every vendor's ROI in their own spreadsheet; giving them the formulas lets them use their own inputs | More build effort than a single figure |
| **AI explains, never calculates** | Numbers come only from the engine; the AI answers from aggregated results and shows exactly what it was sent | The AI can only talk about what the engine computed |
| **"Mapped to", never "meets"** | Regulatory claims must be defensible. Each mapping row was read from the regulator's own text | Fewer, narrower claims |
| **₹0 budget** | Open data, free hosting and free-tier AI with fallbacks prove the concept before anyone spends money | Rate limits and a non-commercial hosting licence: fine for a prototype, not for production |

---

## 6. How Sanket creates value for the financial sector

### 6.1 Value by user

| User | Today | With Sanket | Business result |
|---|---|---|---|
| **Group CRO and board risk committee** | No combined view; each entity reports separately | One group loss figure per event and a hotspot list | Faster, better-informed board decisions; concentration limits set where risk overlaps |
| **Credit risk analyst** | Climate ignored in ECL, or a blanket buffer | A segment- and district-level overlay with a traceable formula | Provisions that auditors can follow; less over- or under-provisioning |
| **Collections head** | Learns about stress when payments are already late | Knows before the season which districts and segments are most exposed | Field teams and digital reminders deployed earlier; lower roll-forward into bad loans |
| **Actuary or underwriter** | Catastrophe models show today's risk, by line | Sum insured in Red districts today versus 2030 and 2050, next to the group's lending in the same places | Better accumulation control and pricing |
| **CFO and finance** | Capital tied up in unexplained buffers | A defensible overlay size | Capital freed for lending |
| **ESG and disclosure lead** | Qualitative, consultant-written climate disclosures | Numbers and maps that feed RBI, BRSR and IFRS S2 disclosures | Lower consultant spend; stronger disclosures |

### 6.2 The five value levers, in rupees

The Business Case module turns these benefits into money. All values are in ₹ crore per year (METHODOLOGY.md §13):

| Lever | How it creates value | Formula | Default assumption |
|---|---|---|---|
| **B1 Credit loss avoided** | Early, targeted collections prevent part of the climate-driven loss | Climate credit cost × preventable share | 20% of the engine's annual ΔECL is preventable |
| **B2 Loss ratio improvement** | Better accumulation control and pricing on exposed insurance lines | Exposed premium × improvement | 0.5 percentage points |
| **B3 Provisioning precision** | A precise overlay releases capital locked in a blanket buffer | Capital freed × cost of capital | 12% cost of capital |
| **B4 Reporting efficiency** | Disclosures assembled from the engine, not from consultants | Consultant spend saved + team-days saved × day cost | User inputs |
| **B5 Green growth** (off by default) | Districts sized for green loans, such as EVs and rooftop solar | Green pipeline × net margin | User inputs |

Results are shown in three cases (conservative × 0.5, base × 1.0, optimistic × 1.5) against the cost of running Sanket. That gives payback in months and a 3-year return on investment.

**Worked example (base case, illustrative inputs):**

| Lever | Value (₹ crore per year) |
|---|---|
| B1: ₹20 cr annual climate credit cost × 20% preventable | 4.0 |
| B2: ₹500 cr exposed premium × 0.5 pp | 2.5 |
| B3: ₹30 cr capital freed × 12% | 3.6 |
| B4: ₹0.3 cr consultants + 50 team-days | 0.4 |
| **Annual benefit** | **10.5** |
| One-time cost 0.5 · annual run cost 0.2 | payback under 1 month; 3-year ROI about 2,760% |

These are illustrative inputs to show the method, not a forecast. Even at a fraction of these values, the cost of running Sanket is small next to one avoided wave of climate-driven loss. A real group replaces each input with its own figures in the exported Excel.

### 6.3 Value for the wider market

NBFCs, HFCs, small finance banks, microfinance lenders, cooperative banks and general insurers all share the same blind spot. Possible business models, to be tested after the pilot:

| Model | For whom | How it earns |
|---|---|---|
| **Enterprise deployment** | Large financial groups | Annual licence; runs inside the group's own cloud |
| **SaaS** | Mid-size NBFCs and HFCs | Subscription per entity |
| **Climate score API** | Lenders and insurers at the point of underwriting | Per-call or volume pricing for a district or pincode climate score |
| **Parametric insurance triggers** | Insurers designing event-based covers | Data and trigger design fees |
| **Advisory-led first stress test** | Groups starting their climate journey | A fixed-fee first run, leading to a licence |

---

## 7. Where Sanket stands today

### 7.1 What is proven

| Measure | Target | Result |
|---|---|---|
| Districts with all three hazard scores | ≥ 95% | 788 of 792 district records (99.5%) |
| Speed: score 100,000 loans in the browser | < 3 seconds | Under 1 second |
| Quality: automated tests | All passing | More than 1,000 unit tests plus browser and accessibility tests, run on every change |
| Accessibility and speed (Lighthouse, desktop) | Performance ≥ 80, accessibility ≥ 90 | Performance 90–100, accessibility 100 |
| Demo portfolio | Realistic multi-entity group | 48,000 loans and 22,000 policies (synthetic) |

### 7.2 What is not proven yet

Being clear about this matters to a risk audience:

- **The coefficients are not calibrated on a real book.** They are reasoned assumptions, published and editable.
- **The backtest runs on synthetic repayment history.** It demonstrates the method, not the result.
- **Insurance claims are illustrative.** They use damage ratios, not an insurer's catastrophe model.
- **Market need is not yet confirmed by interviews.** The MVP gate asks for at least five stakeholder interviews; they have not started.

---

## 8. What we can do better: the next versions

The release plan (`RELEASE-PLAN.md`) moves in stages, each ending at a decision gate. The MVP is v0.x. "V1" is the first version on real data, and "V2" scales it up.

### 8.1 Lessons from the MVP

| What we learned | What we change |
|---|---|
| Numbers on synthetic data do not convince a risk team on their own | V1 runs on a real partner's anonymised data, with a real backtest |
| Assumptions are credible only when tested | V1 calibrates the PD sensitivities (β) from how real repayments reacted to past events |
| Insurance teams trust their own catastrophe models | V1 imports those outputs rather than competing with them |
| Regulatory assumptions must be checked against the source texts (two of ours were wrong) | Every regulatory claim is read from the regulator's own document before it is made |
| A release once shipped while a build was failing | Rule: no release without a fully green test run on the exact version |
| A free prototype stack has limits (rate limits, a non-commercial hosting licence) | V1 moves to a private, enterprise environment inside the partner's network |

### 8.2 V1: prove value on real data (pilot, about 3 months after sponsorship)

| Theme | What V1 adds | Why it matters |
|---|---|---|
| **Real backtest** | Anonymised district-level repayment history from one lender | The first real evidence: "would Sanket have warned us, and how early?" |
| **Calibration** | β estimated from real data for at least two segments | Replaces illustrative coefficients for that lender |
| **Catastrophe model import** | The insurer's event losses by district replace illustrative claims | Real numbers in the group loss |
| **7-day early warning** | District alerts from weather forecasts, sent to collections and claims teams | Turns the signal into action before an event lands |
| **Historical event replay** | Past cyclones, floods and heatwaves replayed on today's book | An intuitive way to show the board what could happen |
| **New hazards** | Drought and flood zones; a crop insurance exposure map | Covers the rural and agricultural book |
| **Rupee loss by peril** | ΔECL and claims split by heat, rain and cyclone | Clearer explanations for committees |
| **IRDAI evidence pack** | Exposure maps, scenario shifts, hotspots, methodology and a sign-off page | Supports the insurer's board-approved climate risk framework |
| **Enterprise basics** | Private hosting, single sign-on, an audit log of every run and assumption change; Ask Sanket on a self-hosted model | Meets the security bar of a regulated institution |

**V1 succeeds when:** the risk team reviews a real backtest; β is estimated for at least two segments; catastrophe outputs are imported for at least one insurance line; at least three teams use Sanket's outputs in a real meeting or report; and alerts are issued for at least one real event.

### 8.3 V2: scale depth (multi-entity, about 6 months)

| Theme | What V2 adds |
|---|---|
| **Granularity** | Pincode level for one pilot state |
| **Insurance depth** | A crop insurance module and a heat-to-health-claims module; policy terms (deductibles, limits, reinsurance) on imported losses |
| **Credit depth** | Lifetime PD and Ind AS 109 staging with the climate overlay by stage |
| **Transition risk** | Financed emissions (PCAF) for vehicle loans and mortgages |
| **Automation** | Monthly scheduled runs; data fed from internal systems; a model-risk documentation pack |
| **All entities** | Every lending entity in the group, not one |

**V2 succeeds when:** the climate overlay is used in at least one quarterly ECL discussion, at least two entities are on monthly runs, and model validation accepts the documentation.

---

## 9. The end goal

**Vision:** make climate risk an everyday input into lending, collections, underwriting and capital decisions across Indian finance, not an annual disclosure exercise.

**What "done" looks like (V3, the platform):**

- A **group-wide platform** used every month by credit, collections, actuarial, finance and ESG teams.
- A **climate score at the point of decision**: an API that gives an underwriter a district or pincode climate score while a loan or policy is being written.
- **Real-time early warning** that moves field teams before a cyclone or heatwave arrives.
- **Parametric insurance triggers** that pay out quickly when a measured hazard crosses a threshold.
- A **multi-tenant product** for other NBFCs, HFCs and insurers, so the whole sector gets the same visibility.

**The deeper purpose:** a financial system that sees climate risk early lends more wisely, prices insurance more fairly and keeps credit flowing to the small borrowers who need it most after a disaster. Seeing the risk early is what keeps a lender from simply withdrawing from vulnerable districts.

---

## 10. How anyone can try Sanket

You do not need to be a risk expert. There are three ways in, from a 10-minute look to a full trial.

### 10.1 Level 1: a 10-minute tour on demo data (anyone)

Open [sanket-ashen.vercel.app](https://sanket-ashen.vercel.app). The header says **DEMO · synthetic data**, so nothing you do is real and nothing can break.

1. **Hazard Map:** switch between heat, rain and cyclone. Red districts are the most exposed.
2. **Change the horizon** at the top from Baseline to 2050 and the scenario to Hothouse. Watch districts turn red.
3. **Overview:** the group's total exposure, and the hotspots where lending and insurance overlap in Red districts.
4. **Event Simulator:** pick "Odisha coast cyclone" and click **Run event**. This is the headline: one event, one combined loss across all three companies, and what to do about it.
5. **Backtest Lab:** see how the method would have flagged districts before the 2024 heatwave (a method demo on synthetic data).
6. **Business Case:** switch between Conservative, Base and Optimistic, then export the Excel.
7. **Ask Sanket:** type a question such as "Which districts drive our ΔECL in 2030?"

Click any small **ⓘ** next to a figure to see how it is calculated. Click **Methodology v0.12** in the header to read the whole rulebook.

### 10.2 Level 2: try your own data (risk and finance teams)

1. On the **Data** page, download a template. The **aggregated** template is easiest: one row per entity, segment and district.
2. Fill it with your exposure in rupees and your base PD and LGD as decimals. Use internal codes only; columns with personal data are blocked.
3. Upload it. The header switches to **YOUR DATA · processed in your browser only**. The file is never sent to a server, and it disappears when you close the tab or click **Clear my data**.
4. Optionally upload monthly repayment history (DPD) in the Backtest Lab to test early-warning flags on your own past.

The trial participant guide gives the full steps, what each figure means and how to give feedback.

### 10.3 Level 3: a pilot (a financial group)

A sponsoring group shares anonymised district-level data (repayment history and catastrophe model outputs) in a private environment. Together we run the V1 scope in section 8.2. The methodology version stays fixed during the pilot, and any change comes with notice and a new version number.

---

## 11. Risks and how we handle them

| Risk | How we handle it |
|---|---|
| Coefficients seen as arbitrary | Published assumptions register, editable values, sensitivity view, backtest, and calibration in V1 |
| Partners will not share data | Accept aggregated data only; process it in the browser or inside their own network |
| Unclear ownership inside a group | Risk owns the methodology, Finance books the overlay, the business acts on it, ESG runs the product |
| Regulation moves slower than expected | Lead with business value (collections, claims, capital), not regulation |
| Global vendors localise | The advantage is retail granularity, the cross-entity view and calibration on the partner's own book |
| Free-tier limits | Cached forecasts and AI provider fallbacks now; enterprise hosting from V1 |

---

## 12. Key terms in plain words

| Term | Meaning |
|---|---|
| **PD** (probability of default) | The chance a borrower stops paying within a year |
| **LGD** (loss given default) | The share of the loan lost if the borrower stops paying, after recovering collateral |
| **EAD** (exposure at default) | How much is owed when default happens |
| **ECL** (expected credit loss) | PD × LGD × EAD: the loss a lender expects and provisions for |
| **ΔECL / climate overlay** | The extra ECL caused by climate hazard |
| **Sum insured** | The maximum an insurer would pay on a policy |
| **DPD30+** | Loans 30 or more days past due: an early sign of stress |
| **Backtest** | Checking whether a method would have flagged past problems using only information available at the time |
| **Scenario** | A possible climate future: orderly (early action), delayed, or hothouse (little action) |
| **Hotspot** | A district where the group's lending and insurance exposure both sit in a high-hazard band |
| **Catastrophe (NatCat) model** | An insurer's specialist model of losses from natural disasters |

More terms are in `GLOSSARY.md`.

---

## 13. Related documents

| Document | What it holds |
|---|---|
| [`BRIEF.md`](BRIEF.md) | Problem statement, value proposition, users, goals and sources |
| [`CASE-STUDY.md`](CASE-STUDY.md) | How the MVP was built: decisions, trade-offs, results and lessons |
| [`RELEASE-PLAN.md`](RELEASE-PLAN.md) | MVP, V1, V2 and V3 scope, with decision gates |
| [`PRD.md`](PRD.md) | Each module's requirements and acceptance criteria |
| [`METHODOLOGY.md`](METHODOLOGY.md) | Every formula, coefficient and threshold (also in the app at `/methodology`) |
| [`DECISIONS.md`](DECISIONS.md) | Every recorded product and technical decision |

---

*Sanket is an MVP prototype. The public deployment uses synthetic portfolio data only. Coefficients are illustrative assumptions, not validated parameters; outputs are mapped to regulatory frameworks, not certified against them. Not regulatory, credit or investment advice.*
