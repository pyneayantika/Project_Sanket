# Sanket: Scoring Methodology (v0.12)

> This is the single source of truth for every formula in the engine.
> Code in `src/engine/` must implement exactly what is written here. If code and this document disagree, this document wins until changed through `DECISIONS.md`.
> **v0.12 (2026-12-18):** backtest definitions written out. These cover the flagging rule behind each method (a chronic flag per district is any segment with ≥ 5% of the district's exposure scoring Amber or Red, A-29), the set of districts counted, what recall and precision count, and what lift is measured against (§12.2–12.4). §12.6 says how to read the two methods. The business-case recall link is limited to early-warning (acute) recall on the user's own DPD history (§13.1, A-30, ADR-064). No score, loss, threshold or coefficient changes; the demo backtest results are unchanged.
> **v0.11 (2026-12-18):** the event intensity (0–100) is shown with its band and an illustrative IMD-style category for the peril (§6.4, A-28, ADR-056). Labels only; no score, loss or band edge changes.
> **v0.10 (2026-12-17):** reported average PD and LGD (base and climate) for a set of loans are EAD-weighted, as for aggregated uploads (§6.3, A-27, ADR-050). A reporting definition; no score, PD, LGD or ECL changes.
> **v0.9 (2026-12-17):** in event mode the scores (EWCRS, CI10, hotspots, peril contributions) stay chronic, for the selected horizon and scenario; only ΔECL and claims use the event footprint (§6.5, A-26, ADR-041). No other formula changed.
> **v0.8 (2026-12-17):** peril contribution defined for "why this score": each peril's points in the composite score, `c_p = w_p × H_p`, adding up to the CRS, and exposure-weighted at district level so they add up to the group district score (§3.4, A-25, ADR-040). A score explanation, not a split of rupee loss. No other formula changed.
> **v0.7 (2026-12-17):** group aggregation defined where §6.5 left it open: the group district score is the exposure-weighted CRS of the segments in the district, used for CI10 and the hotspot Red test (A-23); an entity's top decile is taken among the districts where it has exposure, rounded up, ties included (A-24); group loss in chronic mode uses AAL (§6.5, ADR-039). No other formula changed.
> **v0.6 (2026-12-17):** the climate PD never falls below the base PD: `PD_climate = max(PD_base, min(PD_CAP, PD_base × U))`, so a base PD above the 0.99 cap keeps its value and ΔECL stays ≥ 0 (§6.1, A-22, ADR-037). Results for base PDs ≤ 0.99, which includes all synthetic data, are unchanged.
> **v0.5 (2026-12-17):** composite score weights for the insurance lines (motor, property) defined: proportional to the Red damage ratio of each peril (§3.4, A-21, ADR-036). Lending weights, all other formulas and coefficients unchanged.
> **v0.4 (2026-12-16):** demo DPD κ calibrated to backtest targets: MSME 0.42, 2W 0.35, consumer 0.14, home 0.035 pp per excess hot day (§12.5, A-16, ADR-032); §12.3 states the observation window for unflagged districts. Engine formulas and coefficients unchanged.
> **v0.3 (2026-12-16):** the acute backtest flag needs ≥ 1 day for rain and ≥ 3 days for heat (§12.2, ADR-029).
> **v0.2 (2026-12-16):** cyclone scores rank among exposed districts only (§3.2, ADR-027). No other formula, threshold or coefficient changed from v0.1.
> **All coefficients in v0.12 are illustrative assumptions, not validated parameters.** They live in `src/config/coefficients.ts` and are listed in the Assumptions Register (Section 9).

---

## 1. Framework

Sanket uses the IPCC risk framing, translated into finance:

```
Risk = Hazard × Exposure × Vulnerability  →  Financial impact (PD, LGD, ECL, claims)
```

Four layers:

| Layer | Question | Output |
|---|---|---|
| L1 Hazard | Where, how bad, how likely? | Score 0–100 per district × peril × horizon |
| L2 Exposure | How much money sits there? | EAD (loans), sum insured (policies) per district |
| L3 Vulnerability | How badly does this segment get hurt? | β (PD sensitivity), γ (LGD haircut), damage ratios |
| L4 Financial translation | What does it cost? | Climate PD, LGD, ECL overlay, expected claims, group loss |

Aligned with: BCBS *Principles for the effective management and supervision of climate-related financial risks* (2022), NGFS scenarios, IFRS S2, RBI draft disclosure framework, Ind AS 109.

---

## 2. Scope (MVP; see RELEASE-PLAN.md for later releases)

- **Perils:** `heat`, `rain` (extreme rainfall / flood proxy), `cyclone`
- **Geography:** Indian districts (≈780), identified by `district_code` (LGD code where available)
- **Horizons:** `baseline` (1991–2020 climatology), `2030` (2020–2039 climatology), `2050` (2040–2059 climatology)
- **Scenarios (NGFS proxies):** see Section 4
- **Modes:** `chronic` (annual, scenario-based) and `event` (single event footprint); `acute` early warning uses forecast thresholds (Section 7)
- **Segments:**

| Segment code | Entity type | Description |
|---|---|---|
| `NBFC_MSME` | Lending | MSME / small business loans, incl. rural business |
| `NBFC_2W` | Lending | Two-wheeler loans |
| `NBFC_CONSUMER` | Lending | Consumer durable loans |
| `HFC_HOME` | Lending (secured) | Home loans |
| `GI_MOTOR` | Insurance | Motor own-damage |
| `GI_PROPERTY` | Insurance | Property / home / SME property |

---

## 3. Layer 1: Hazard

### 3.1 Raw metrics (per district, per year, averaged over the period)

| Peril | Raw metric | Definition | Source |
|---|---|---|---|
| `heat` | `hot_days` | Mean annual count of days with Tmax ≥ 40 °C | IMD gridded Tmax (baseline; CCKP ERA5 `hd40` cross-check); CCKP CMIP6 `hd40` change (future) |
| `rain` | `very_heavy_rain_days` | Mean annual count of days with rainfall ≥ 115.6 mm (IMD "very heavy" threshold) | IMD 0.25° gridded rainfall (baseline); CCKP CMIP6 `r50mm` relative change as proxy (future, A-18) |
| `cyclone` | `cyclone_index` | Σ over IBTrACS North Indian Ocean tracks (1980–2024) passing within 100 km of district centroid of `intensity_weight / years` | IBTrACS |

Cyclone intensity weights (by max sustained wind within 100 km, IMD categories):

| Category | Wind (km/h) | Weight |
|---|---|---|
| Depression / deep depression | < 62 | 0 (excluded) |
| Cyclonic storm | 62–88 | 1 |
| Severe cyclonic storm | 89–117 | 2 |
| Very severe and above | ≥ 118 | 4 |

District value = area-weighted mean of grid cells intersecting the district polygon (centroid fallback for districts smaller than one grid cell; set `confidence = "medium"`).

### 3.2 Normalisation to a 0–100 score

Baseline score = percentile rank of the district's raw metric across all districts:

```
H_p,d,baseline = 100 × percentile_rank(raw_p,d,baseline  among  all districts' baseline values)
```

Future score = position of the future raw value **within the baseline distribution**, so worsening shows up as a higher score:

```
H_p,d,h,s = min(100, 100 × ECDF_baseline_p( raw_p,d,h,s ))
```

If the future raw value exceeds the baseline maximum, `H = 100` and flag `exceeds_baseline = true`.

Districts with raw value 0 for a peril (e.g., inland districts for cyclone) get `H = 0`, not a percentile.

**Cyclone ranks among exposed districts only (v0.2).** For `cyclone`, the reference distribution in both formulas is
the districts with `cyclone_index > 0`, not all districts:

```
H_cyclone,d,baseline = 0                                                                  if cyclone_index_d = 0
                     = 100 × percentile_rank(cyclone_index_d  among  districts with cyclone_index > 0)   otherwise
H_cyclone,d,h,s      = min(100, 100 × ECDF_exposed( cyclone_index_d × cyclone_future_multiplier ))
```

Why: about 70% of districts have no cyclone track within 100 km, so ranking over all districts put every exposed district
above 76 (Red), including districts with one cyclonic storm in 45 years. Heat and rain still rank over all districts.

### 3.3 Future change (delta method)

Source: World Bank CCKP CMIP6 0.25° climatologies, multi-model **median** (p10 / p90 kept for an uncertainty range). Reference period 1995–2014.

```
heat:  hot_days_future = hot_days_IMD_1991–2020 + (hd40_model_period,SSP − hd40_model_1995–2014)
rain:  vhr_days_future  = vhr_days_IMD_1991–2020 × (r50mm_model_period,SSP / r50mm_model_1995–2014)    (A-18)
```
- Results floored at 0. If `r50mm_model_1995–2014` < 0.1 day, use the `rx1day` ratio instead (flagged).
- Period mismatch between the IMD baseline (1991–2020) and the model reference (1995–2014) is accepted (A-19).
- Cyclone has no reliable downscaled projection: `cyclone_future_multiplier = 1.0` (A-08, flagged in UI).

### 3.4 Composite hazard score (per district, for a segment)

```
w_p,seg = β_p,seg / Σ_p β_p,seg
CRS_d,seg = Σ_p  w_p,seg × H_p,d
```

**Insurance lines (v0.5, A-21).** `GI_MOTOR` and `GI_PROPERTY` have no β. Their weights are the Red damage ratios of
§6.4, `w_p,seg = DR_red(seg, p) / Σ_p DR_red(seg, p)`: motor rain 1/3, cyclone 2/3; property rain 3/11, cyclone 8/11;
heat 0 (its damage ratio is 0). The weights follow the damage ratios, so editing a damage ratio (A-04) moves them too.
If every peril with data has weight 0 (an insurance district whose only data is heat), `CRS = 0`.

For the map's "All perils" view (no segment): `CRS_d = max_p(H_p,d)`.

**Missing peril (excluded and reported, RULES §2.6).** A peril with no reliable data for a district (approved list in
`pipeline/reference/excluded_perils.csv`) is never set to 0. The sums and the max above run over the perils that have
data, `P_d`, and the weights are renormalised over them: `w_p,seg = β_p,seg / Σ_{p∈P_d} β_p,seg`. The district carries
`partial_hazard = true`; every output that uses it shows the flag, and the map shows the missing peril in grey labelled
"No reliable rain data" (or the peril concerned).

**RAG bands:** Green < 40 · Amber 40–70 · Red > 70.

**Peril contribution (v0.8, A-25), "why this score".** Each peril's points in the composite score, over the perils with
data:

```
c_p,d,seg   = w_p,seg × H_p,d                 (points; Σ_p c_p = CRS_d,seg)
share_p     = c_p / CRS                       (0 when CRS = 0)
c_p,d       = Σ_seg Exposure_d,seg × c_p,d,seg / Σ_seg Exposure_d,seg     (district, over scored segments)
```

The district form adds up to the group district score (A-23). A missing peril has no contribution (it is not 0). Drivers
are listed largest first, ties in peril order (heat, rain, cyclone). The UI labels this **"Contribution to climate risk
score"** in points and %, never in rupees: it explains the score, not how ΔECL or claims split by peril (rupee
attribution is V1, RELEASE-PLAN §4.3). For lending the shares equal each peril's share of the PD uplift Σ β × h, because
the weights are β.

### 3.5 Confidence flag

| Flag | Rule |
|---|---|
| `high` | ≥ 3 grid cells intersect the district; no imputation |
| `medium` | Centroid fallback, or 1–2 grid cells |
| `low` | Value imputed from state mean (missing data), or a peril excluded for the district (`partial_hazard`) |

---

## 4. Scenarios (NGFS proxies)

| Sanket scenario | NGFS scenario | CMIP6 scenario (CCKP) |
|---|---|---|
| `orderly` | Net Zero 2050 | SSP1-2.6 |
| `delayed` | Delayed Transition | SSP2-4.5 |
| `hothouse` | Current Policies | SSP3-7.0 |

Horizons: `2030` = 2020–2039 climatology; `2050` = 2040–2059 climatology. The NGFS ↔ SSP mapping is an approximation (A-09), flagged in the UI. Physical risk only; transition risk is V2.

---

## 5. Layer 2: Exposure

| Item | Lending | Insurance |
|---|---|---|
| Amount | `ead_inr` (outstanding) | `sum_insured_inr` |
| Location | `district_code` | `district_code` |
| Attributes | `segment`, `pd_base`, `lgd_base`, `secured`, `collateral_insured` | `segment` (`GI_MOTOR`, `GI_PROPERTY`) |

Aggregated input (district × segment totals) is accepted and treated as a single synthetic row per combination; see `DATA.md`.

Internal units: rupees (number), probabilities and rates as decimals in [0, 1]. Display: ₹ crore with 2 decimals.

---

## 6. Layer 3 and 4: Vulnerability and financial translation

### 6.1 PD uplift (lending)

```
h_p = H_p,d / 100
U   = min( U_MAX,  1 + Σ_p  β_p,seg × h_p )
PD_climate = max( PD_base,  min( PD_CAP,  PD_base × U ) )
```

- `U_MAX = 3.0` (A-03), `PD_CAP = 0.99`
- **Floor (v0.6, A-22):** the climate PD is never below the base PD. Only a base PD above 0.99 meets the floor: it keeps
  its value (no PD uplift), so ΔECL stays ≥ 0. Uploads accept any base PD in [0, 1].
- In **event mode**, only footprint districts get non-zero `h_p`, and only for the event's peril; `h = event_intensity / 100`.
- **Missing peril:** the sum runs only over the perils with data for the district (§3.4). The uplift therefore has no
  term for the excluded peril; the result is flagged `partial_hazard` and the excluded peril is shown as missing, never as 0.

**β matrix (A-01, illustrative):**

| Segment | heat | rain | cyclone |
|---|---|---|---|
| `NBFC_MSME` | 0.8 | 0.6 | 0.9 |
| `NBFC_2W` | 0.6 | 0.5 | 0.6 |
| `NBFC_CONSUMER` | 0.3 | 0.3 | 0.4 |
| `HFC_HOME` | 0.1 | 0.3 | 0.4 |

Rationale: income-shock sensitivity (field and outdoor livelihoods, agriculture links) is highest for MSME / rural business and two-wheeler (gig, self-employed) borrowers; salaried home-loan borrowers are least sensitive to heat but exposed through collateral to rain and cyclone.

### 6.2 LGD uplift (secured lending only)

```
LGD_climate = min( 1.0,  LGD_base + Σ_p∈{rain, cyclone}  γ_p,seg × h_p × k_ins )
k_ins = 0.5 if collateral_insured else 1.0
```

**γ matrix (A-02, illustrative):**

| Segment | rain | cyclone |
|---|---|---|
| `HFC_HOME` | 0.08 | 0.12 |
| `NBFC_2W` (vehicle collateral) | 0.05 | 0.05 |

Unsecured segments: `LGD_climate = LGD_base`.

### 6.3 Expected credit loss

```
ECL_base    = PD_base    × LGD_base    × EAD
ECL_climate = PD_climate × LGD_climate × EAD
ΔECL        = ECL_climate − ECL_base          (the climate overlay; always ≥ 0)
```

v0.1 uses a 12-month PD (Ind AS 109 Stage 1 equivalent). Staging and lifetime PD are v2.

**Reported averages (v0.10, A-27).** For any set of loans (segment, entity, district, book), the average PD and LGD shown
next to ECL are EAD-weighted, the same rule as for aggregated uploads (DATA.md §3.4):
```
PD̄_base    = Σ EAD × PD_base    / Σ EAD          PD̄_climate  = Σ EAD × PD_climate  / Σ EAD
LGD̄_base   = Σ EAD × LGD_base   / Σ EAD          LGD̄_climate = Σ EAD × LGD_climate / Σ EAD
```
Undefined (shown as —) when Σ EAD = 0. They describe the book; ECL is always computed loan by loan, never from the averages
(PD̄ × LGD̄ × EAD ≠ Σ ECL in general).

### 6.4 Insurance: expected claims

**Event mode:**
```
Claims_event = Σ_policies in footprint  SI × DR(seg, peril, band(event_intensity))
```

**Damage ratio table DR (A-04, illustrative):**

| Segment | Peril | Amber (intensity 40–70) | Red (> 70) |
|---|---|---|---|
| `GI_MOTOR` | rain | 0.5% | 2.0% |
| `GI_MOTOR` | cyclone | 1.0% | 4.0% |
| `GI_PROPERTY` | rain | 1.0% | 3.0% |
| `GI_PROPERTY` | cyclone | 2.0% | 8.0% |

Heat: DR = 0 for motor and property in v0.1. Intensity < 40: DR = 0.

**Event intensity labels (v0.11, A-28, display only).** The Event Simulator shows the 0–100 intensity with its band
and an illustrative category in IMD wording. The intensity is a hazard score, not a wind speed or rainfall amount;
the label helps the user pick a plausible value. Losses depend on the band only (§6.1 uses `h = intensity / 100`).

| Intensity | Band | Cyclone | Rain | Heat |
|---|---|---|---|---|
| 0–39 | Below Amber (no event claims) | Depression or deep depression | Heavy rain | Hot, below heatwave |
| 40–55 | Amber | Cyclonic storm | Very heavy rain | Heatwave |
| 56–70 | Amber | Severe cyclonic storm | Very heavy rain | Heatwave |
| 71–85 | Red | Very severe cyclonic storm | Extremely heavy rain | Severe heatwave |
| 86–100 | Red | Extremely severe or super cyclonic storm | Extremely heavy rain | Severe heatwave |

**Chronic mode (indicative annual expected loss, AAL):**
```
AAL = Σ_policies Σ_p∈{rain, cyclone}  SI × DR_red(seg, p) × f_p × h_p
f_rain = 0.10,  f_cyclone = 0.05      (annual event frequency scalars, A-05)
```

### 6.5 Group aggregation

```
GroupEventLoss = Σ_lending ΔECL  +  Σ_insurance Claims_event
GroupLoss (chronic) = Σ_lending ΔECL  +  Σ_insurance AAL          (v0.7)
```

**Exposure-weighted Climate Risk Score (EWCRS)** per entity and group:
```
EWCRS = Σ_d (Exposure_d × CRS_d,seg) / Σ_d Exposure_d
Exposure = EAD for lending, SI for insurance
```

**Group district score (v0.7, A-23):** where one score per district is needed across segments, it is the
exposure-weighted CRS of the segments in the district, `GDS_d = Σ_seg (Exposure_d,seg × CRS_d,seg) / Σ_seg Exposure_d,seg`
(the EWCRS of that district). For a subset (one entity or line), the same formula over that subset's rows.

**Concentration index (CI10):** share of total exposure (EAD + SI) sitting in the 10 districts with the highest group
district score (A-23); ties broken by district code.

**Correlation flag:** a district is a **group hotspot** if it is in the top decile of exposure for ≥ 2 entities **and** its CRS is Red.
The CRS here is the group district score (A-23). An entity's **top decile** (v0.7, A-24) is ranked among the districts where
that entity has exposure > 0: the top ⌈10% × n⌉ districts by the entity's exposure, plus any tied with the last one kept.

**Scores in event mode (v0.9, A-26).** The event footprint drives the losses only (ΔECL with event `h_p`, §6.1; event
claims, §6.4). The composite score, EWCRS, CI10, hotspots and peril contributions (§3.4) use the chronic hazard for the
selected horizon and scenario in both modes, so they stay comparable between modes and describe where the group is
structurally exposed.

### 6.6 Insurance exposure layer (MVP)

**Climate-shifted exposure** (the forward-looking view catastrophe models usually lack):
```
SI_Red(h, s)       = Σ_districts with CRS_d,seg(h, s) > 70   SI_d
ΔSI_Red            = SI_Red(selected horizon, scenario) − SI_Red(baseline)
ΔSI_Red_pct        = ΔSI_Red / Σ SI
```
Reported per line (motor, property) and for the insurance book. CI10 and EWCRS as in §6.5.

**Status of claims figures in MVP:** event claims (§6.4) and AAL are **illustrative** and must carry the label "Illustrative, not a catastrophe model". From V1, imported NatCat outputs (event loss tables or AAL by district and line) replace them wherever available; the engine then uses imported values and keeps the illustrative logic only as a fallback, flagged in the UI.

---

## 7. Acute early warning (7-day forecast) — V1

Source: Open-Meteo forecast API, daily values at each district centroid, cached 6 hours.

| Peril | Amber | Red |
|---|---|---|
| Heat (daily Tmax) | ≥ 42 °C | ≥ 45 °C |
| Rain (daily precipitation) | ≥ 115.6 mm | ≥ 204.5 mm (IMD "extremely heavy") |
| Wind (daily max gust) | ≥ 89 km/h | ≥ 118 km/h |

Each alerted district lists: exposure by entity, segments affected, and **pre-set suggested actions** (Section 8). Alerts never claim a forecast is certain.

---

## 8. Suggested actions (rule-based, not advice)

| Trigger | Suggested action |
|---|---|
| Heat Red in district with `NBFC_MSME` / `NBFC_2W` exposure | Shift field collections to early morning; push digital repayment reminders |
| Rain / cyclone Red with `HFC_HOME` exposure | Prepare moratorium / restructuring readiness; flag collateral inspection after event |
| Rain / cyclone Red with `GI_*` exposure | Pre-position surveyors; set initial event reserve using `Claims_event` |
| Group hotspot | Escalate to Group CRO; include in board risk note |

---

## 9. Assumptions register

| ID | Assumption | Value (v0.1) | Owner to validate | Status |
|---|---|---|---|---|
| A-01 | β matrix (PD sensitivity) | Section 6.1 | Credit risk | Illustrative |
| A-02 | γ matrix (LGD haircut) | Section 6.2 | Credit risk | Illustrative |
| A-03 | Uplift cap `U_MAX` | 3.0 | Credit risk | Illustrative |
| A-04 | Damage ratios | Section 6.4 | Actuarial | Illustrative |
| A-05 | Annual event frequency scalars | rain 0.10, cyclone 0.05 | Actuarial | Illustrative |
| A-06 | Heat threshold for hot days | 40 °C | ESG / risk | Based on IMD heatwave practice (simplified) |
| A-07 | Very heavy rain threshold | 115.6 mm/day | ESG | IMD classification |
| A-08 | Cyclone future multiplier | 1.0 | ESG / risk | Placeholder |
| A-09 | NGFS ↔ SSP mapping | Section 4 | Risk | Approximation |
| A-10 | Insured collateral halves LGD haircut | k_ins = 0.5 | Credit risk | Illustrative |
| A-11 | 12-month PD horizon only | — | Finance | Simplification |
| A-17 | (Retired: scenario scaling no longer needed; real SSPs from CCKP) | — | — | Retired |
| A-18 | Future very-heavy-rain days scale with the model's relative change in days > 50 mm | ratio method | ESG / risk | Proxy: CCKP has no 115.6 mm index |
| A-19 | Model reference 1995–2014 vs IMD baseline 1991–2020 | accepted | ESG | Minor period mismatch |
| A-30 | Business-case backtest link uses recall from the early-warning (acute) method on the user's own DPD history only | §13.1 (v0.12) | Finance / risk | Demo and chronic recall never adjust PreventableShare |
| A-29 | Chronic backtest flag per district: any segment with ≥ 5% of the district's exposure has baseline composite ≥ 40 | §12.2 (v0.12) | Risk | Definition; mirrors the §12.3 stress rule |
| A-28 | Event intensity labels: band plus an IMD-style category per peril (0–39, 40–55, 56–70, 71–85, 86–100) | §6.4 (v0.11) | ESG / risk | Display only; intensity is a score, not a physical measure |
| A-27 | Reported average PD and LGD are EAD-weighted over the loans in the set | §6.3 (v0.10) | Credit risk | Display only; matches aggregated uploads (DATA §3.4) |
| A-26 | Event mode: scores, EWCRS, CI10, hotspots and drivers stay chronic (selected horizon and scenario); only losses use the event | §6.5 (v0.9) | Risk | Event-only scores would be 0 outside the footprint |
| A-25 | Peril contribution = w_p × H_p (points), exposure-weighted at district level; score explanation, not a rupee split | §3.4 (v0.8) | Risk | Display only; no number changes |
| A-24 | Hotspot top decile = top ⌈10%⌉ of an entity's exposed districts, ties included | §6.5 (v0.7) | Risk | Same idea as ranking cyclone among exposed districts (ADR-027) |
| A-23 | Group district score = exposure-weighted CRS of the segments in the district | §6.5 (v0.7) | Risk | Used for CI10 and the hotspot Red test |
| A-22 | Climate PD floored at the base PD (a base PD above 0.99 gets no PD uplift) | §6.1 (v0.6) | Credit risk | Keeps ΔECL ≥ 0; affects only base PDs above 0.99 |
| A-21 | Insurance composite weights ∝ Red damage ratios (heat 0) | §3.4 (v0.5) | Actuarial / risk | Illustrative; follows A-04 |
| A-20 | Scenario medians use different CCKP model sets (SSP1-2.6: 28 models, SSP3-7.0: 24, 1995–2014 reference: 29) | accepted for MVP | ESG / risk | 2050 heat can be lower under hothouse than orderly by up to ~6 days/yr, mainly in Uttar Pradesh, Bihar, West Bengal and Jharkhand; V1 recomputes on a common model subset |

Every assumption is editable in the Assumptions Panel (M8). Changing any value stamps outputs as `custom assumptions`.

---

## 10. Worked examples (also used as golden tests)

**Example 1: MSME, cyclone event, intensity 85**
- EAD ₹50 cr, PD 3%, LGD 60%, β_cyclone = 0.9
- U = 1 + 0.9 × 0.85 = 1.765 → PD_climate = 5.295%
- ECL_base = ₹0.900 cr; ECL_climate = ₹1.5885 cr; **ΔECL = ₹0.6885 cr**

**Example 2: Home loans, cyclone event, intensity 85, collateral not insured**
- EAD ₹80 cr, PD 1%, LGD 25%, β_cyclone = 0.4, γ_cyclone = 0.12
- U = 1.34 → PD_climate = 1.34%
- LGD_climate = 0.25 + 0.12 × 0.85 = 0.352
- ECL_base = ₹0.200 cr; ECL_climate = 80 × 0.0134 × 0.352 = ₹0.377344 cr; **ΔECL = ₹0.177344 cr**

**Example 3: Property policies, cyclone event, intensity 85 (Red)**
- SI ₹50 cr in footprint, DR = 8% → **Claims_event = ₹4.0 cr**

**Group event loss = 0.6885 + 0.177344 + 4.0 = ₹4.865844 cr**

---

## 11. Validation plan (post-MVP)

1. **Backtest:** compare districts flagged Red before past events (Cyclone Fani 2019, Chennai floods Dec 2023, 2024 heatwave) with realised DPD30+ / claims spikes, using anonymised data in a private environment.
2. **Calibration:** regress segment DPD30+ change on hazard scores to estimate β; replace A-01.
3. **Sensitivity:** ±50% on each coefficient; report ΔECL range.
4. **Independent review** by risk / model validation before any use in provisioning.

---

## 12. Backtest method (M12)

### 12.1 Point-in-time rule

For every flag, the engine may use **only hazard data dated on or before the flag date**. The pipeline stores hazard observations with dates; the backtest loader filters by `as_of`. Any record dated after `as_of` reaching the engine is a test failure (TESTING.md L-01).

### 12.2 Flag methods

| Method | Flag rule | Flag date |
|---|---|---|
| `chronic` | District composite CRS (for the segment) is Red or Amber, using baseline climatology only (1991–2020) | Start of event season (e.g., 1 April for heat, 1 October for northeast-monsoon floods) |
| `acute` | Observed daily hazard crosses the §7 Amber threshold on ≥ `n_days` days in a rolling 14-day window; `n_days` per peril: heat 3, rain 1 (v0.3) | First date the rule is met |

**Flagging rules in full (v0.12, A-29).**
- **Chronic (structural).** For each segment that counts towards the district's stress (§12.3: at least 5% of the district's exposure), take the composite score `CRS` (§3.4) from baseline scores only (1991–2020 climatology; never a future horizon, never dated observations). The district is flagged on the season start if **any** of those segments has `CRS ≥ 40` (Amber or Red). In a per-segment breakdown, only that segment's score is used. A district with no hazard record is never flagged.
- **Acute (early warning).** Daily values: district Tmax for heat, district rainfall for rain. A day is a hit when the value is at or above the §7 Amber band: 42 °C for heat, 115.6 mm for rain. A missing value is never a hit. For each date D, count the hits in the 14 calendar days ending on D. The district is flagged on the first D where that count reaches `n_days`. Only records dated on or before D are read (§12.1).
- Neither rule ranks districts or uses exposure to choose them (for example, no top-decile cut). Exposure only decides which segments count (§12.3) and the exposure-weighted hit rate (§12.4).

### 12.3 Stress definition

```
ΔDPD_d,seg,m = DPD30_d,seg,m − DPD30_d,seg,(m − 12 months)     (in percentage points)
Stressed_d,seg = true  if  max over observation window of ΔDPD ≥ τ
τ (default) = 1.5 pp;   observation window (default) = months 1–3 after flag date
```

Months are calendar months after the month of the flag date (flag on 9 May → June, July, August). For a district that is never flagged, the window is months 1–3 after the event season start (§12.2: 1 April for heat → May–July; 1 October for northeast-monsoon floods) (v0.4).

District-level stress (for headline metrics) = stressed in any segment with exposure ≥ 5% of the district's total.

Exposure for this test is each segment's latest month in the DPD history (v0.12). "≥ τ" includes a rise of exactly τ: 0.025 − 0.010 is a 1.5 pp rise and counts as stressed. A month with no row for that month or for the same month a year earlier is skipped.

### 12.4 Metrics

Over all districts with exposure, with F = flagged and S = stressed:

| Metric | Formula |
|---|---|
| Hit rate (recall) | TP / (TP + FN) |
| Precision | TP / (TP + FP) |
| Lift | [TP / (TP + FP)] ÷ [FN / (FN + TN)] |
| Lead time (per TP district) | (start date of first stressed month − flag date) in weeks, floor at 0 |
| Median lead time | median over TP districts |
| Exposure-weighted hit rate | Σ exposure of TP / Σ exposure of (TP + FN) |

**Definitions (v0.12).**
- **Districts counted:** every district with lending exposure (> 0) in the DPD history. A district that crosses a flagging rule but has no lending book is not counted, so it is neither a hit nor a false alarm.
- **Flagged (F):** the district meets the selected method's rule (§12.2). **Stressed (S):** §12.3. TP = F and S; FP = F, not S (false alarm); FN = S, not F (miss); TN = neither.
- **Hit rate (recall):** of the districts that later saw DPD stress, the share the rule flagged *before* the stress window.
- **Precision:** of the flagged districts, the share that later saw stress.
- **Lift: what it is measured against.** Lift is the stress rate among flagged districts (= precision) divided by the stress rate among **unflagged districts in the same backtest**. It is not compared with the national average, random selection or the other method. Lift 1.0 means flagged districts were stressed no more often than unflagged ones; lift 2.8 means 2.8 times as often.
- **Segment breakdown:** the same backtest run on one segment's rows alone. Every district with that segment counts, and for the chronic method only that segment's score decides the flag.

Headline: *"Sanket would have flagged {recall}% of districts that later saw DPD stress, a median of {lead} weeks ahead (precision {precision}%, lift {lift}×)."*

If FN + TN = 0 or the unflagged stress rate is 0, lift is reported as "n/a".

### 12.5 Synthetic DPD history (demo only)

Monthly panel, Jan 2023 – Dec 2024, district × lending segment:
```
DPD30 = base_seg + season_m + κ_seg × ExcessHotDays_d,(m − lag) + shock_d,m + ε
ExcessHotDays = max(0, hot days in month − 1991–2020 mean for that month)   (real IMD data)
lag = 1 month;  ε ~ N(0, 0.3 pp);  shock = random non-climate shocks in 5% of district-months
κ (pp per excess hot day, v0.4): NBFC_MSME 0.42, NBFC_2W 0.35, NBFC_CONSUMER 0.14, HFC_HOME 0.035
base_seg (pp): NBFC_MSME 4.0, NBFC_2W 5.0, NBFC_CONSUMER 3.0, HFC_HOME 1.0
season_m (pp, Jan–Dec): 0.2, 0.1, −0.1, −0.2, −0.3, −0.2, 0, 0.1, 0.2, 0.3, 0.2, 0.1   (same each year)
shock = U(1.5, 3.0) pp for one month, same for every segment in the district-month
exposure_m = exposure at Dec 2024 × 1.01^(m − Dec 2024);   DPD30 floored at 0, rate = DPD30 / 100
```
κ calibration (v0.4, ADR-032): the v0.3 κ (MSME 0.12, 2W 0.10, consumer 0.04, home 0.01) gave at most ≈ 1.2 pp with the real 2024 hot days (largest monthly excess ≈ 10 days), below τ = 1.5 pp, so the demo backtest barely separated flagged districts (recall 51%, precision 16%). κ was raised by one level factor (3.5×, keeping the segments' relative sensitivity) chosen nearest the middle of the product owner's targets for the 2024 heatwave demo backtest: recall 65–80%, precision 50–70%, median lead time of a few weeks, with ε and the shocks unchanged (`pipeline/22_calibrate_kappa.py`, `pipeline/qa/kappa_calibration.md`). Result: recall 72.8%, precision 60.1%, lift 2.8, median lead 2.3 weeks.

Base level, season and shock size: demo-only generator values, approved by the product owner 2026-12-16 (ADR-031). Settings in `src/config/synthetic.ts`; κ, lag, ε and the shock share in `BACKTEST`. Excess hot days for January 2023 (lag to December 2022, outside the event file) are taken as 0.
Because the effect is planted, a demo backtest proves only that the method recovers a known signal. The UI must say so (PRD M12).

### 12.6 Reading the two methods (v0.12)

The two methods answer different questions and are shown side by side, each with its own metrics.
- The chronic score shows **where** risk lives. It is not designed to catch short-term anomalies.
- Anomaly-based early warning (acute) shows **when** it bites.

A low chronic hit rate on an event backtest is therefore expected. It is not a failed method and must not be described as one.

On the demo data the Backtest Lab adds this line beside the method-demo banner: *"Synthetic data. The DPD effect is planted from heat above each district's own normal, so this shows the two methods behave differently, not that either works on a real book."* The planted effect (§12.5) is driven by excess hot days over each district's 1991–2020 mean, which a baseline score cannot see by construction.

---

## 13. Business case (M13)

All values in ₹ crore per year unless stated.

### 13.1 Benefit levers

| Lever | Formula | Default inputs |
|---|---|---|
| B1 Credit loss avoided | `ClimateCreditCost × PreventableShare` | ClimateCreditCost = engine annual ΔECL (chronic, selected scenario); PreventableShare = 20% |
| B2 Loss ratio improvement | `ExposedPremium × LossRatioImprovement` | ExposedPremium = user input; improvement = 0.5 pp |
| B3 Provisioning precision | `CapitalFreed × CostOfCapital` | CapitalFreed = max(0, CurrentBlanketBuffer − engine ΔECL); CostOfCapital = 12% |
| B4 Reporting efficiency | `ConsultantSpendSaved + TeamDaysSaved × LoadedDayCost` | user inputs |
| B5 Green growth (off by default) | `GreenAUMPipeline × NetMargin` | user inputs |

Optional link to backtest: `PreventableShare_adj = PreventableShare × (measured recall / 0.75)`, capped at 50%.
- **When it is available (v0.12, A-30).** Only for recall measured by the early-warning (acute) method on the user's own uploaded DPD history (YOUR DATA mode). Demo-data recall and chronic-method recall never adjust PreventableShare. When the link cannot be used, the switch stays off and says why.
- B1's `ClimateCreditCost` is always the engine's chronic annual ΔECL for the selected scenario. A backtest recall never replaces it or scales it; it can only scale PreventableShare, as above.

### 13.2 Case multipliers

Applied to benefit inputs (not costs): Conservative 0.5 · Base 1.0 · Optimistic 1.5.

### 13.3 Costs and returns

```
AnnualBenefit   = Σ enabled levers × case multiplier
AnnualRunCost   = cloud + LLM + data + ongoing internal team-months per year × loaded monthly cost
OneTimeCost     = build cost (incl. build team-months × loaded monthly cost)
NetAnnual       = AnnualBenefit − AnnualRunCost
PaybackMonths   = 12 × OneTimeCost / NetAnnual            (n/a if NetAnnual ≤ 0)
ROI_3yr         = (3 × AnnualBenefit − (OneTimeCost + 3 × AnnualRunCost)) / (OneTimeCost + 3 × AnnualRunCost)
```

### 13.4 Worked example (golden test R-01, Base case)

| Input | Value |
|---|---|
| ClimateCreditCost | 20.0 · PreventableShare 20% → B1 = 4.0 |
| ExposedPremium 500 · improvement 0.5 pp | B2 = 2.5 |
| CapitalFreed 30 · cost of capital 12% | B3 = 3.6 |
| Consultant saved 0.3 · 50 team-days × ₹0.002 cr | B4 = 0.4 |
| Green growth | off |
| OneTimeCost 0.5 · AnnualRunCost 0.2 | |

AnnualBenefit = 10.5 · NetAnnual = 10.3 · Payback = 0.5825 months · ROI_3yr = (31.5 − 1.1) / 1.1 = 27.636364 (2,763.6%)

All default values are illustrative assumptions (register IDs A-12 to A-16).

| ID | Assumption | Default |
|---|---|---|
| A-12 | Preventable share of climate credit cost | 20% |
| A-13 | Loss ratio improvement | 0.5 pp |
| A-14 | Cost of capital | 12% |
| A-15 | Stress threshold τ | 1.5 pp |
| A-16 | Synthetic DPD κ coefficients (v0.4: MSME 0.42, 2W 0.35, consumer 0.14, home 0.035 pp per excess hot day; calibrated to demo backtest targets, ADR-032) | §12.5 |

---

## 14. Change control

Any change to a formula, threshold or coefficient default:
1. Update this document and bump the methodology version (`v0.x`).
2. Record the change in `DECISIONS.md`.
3. Update golden tests in `TESTING.md` and `src/engine/__tests__/`.
4. Update `METHODOLOGY_VERSION` in `src/config/version.ts` (shown in UI and exports).

---

## 15. Regulatory mapping (M9)

> Added 2026-12-19 (ADR-076). A mapping, not a formula: no score, loss, threshold or coefficient changes, so the methodology version stays v0.12 (§14). `src/config/regulatory-map.ts` mirrors this section and a test keeps the two in step.

Sanket outputs **support** or are **mapped to** parts of the documents below. They do not make a firm meet any requirement. Every disclosure stays the firm's own judgement, and Sanket's numbers are illustrative (RULES §7). Wording is "supports" where a Sanket number is a direct input to the item, and "mapped to" where it is relevant background only.

### 15.1 Sources

"Checked" means the reference was read in the issuer's own text on 2026-12-19. "To verify" means it was not, and the page shows it with that tag.

| Source id | Document | Issuer, date, reference | Status | Applies to | Checked |
|---|---|---|---|---|---|
| rbi-draft-2024 | Draft Disclosure framework on Climate-related Financial Risks, 2024 | RBI, 28 Feb 2024, DOR.SFG.REC (draft) | Draft; final version not found on 2026-12-19 | Scheduled commercial banks, AIFIs, Tier-IV UCBs, top and upper layer NBFCs | Checked |
| rbi-nbfc-cc-2025 | Reserve Bank of India (Non-Banking Financial Companies – Climate Finance and Management of Climate Change Risks) Directions, 2025 | RBI, 28 Nov 2025, RBI/DOR/2025-26/364 | In force | Deposit-taking NBFCs and deposit-taking HFCs (para 3) | Checked |
| irdai-cg-2024 | IRDAI (Corporate Governance for Insurers) Regulations, 2024 | IRDAI, notified 21 Mar 2024, F. No. IRDAI/Reg/7/201/2024; Master Circular 22 May 2024 | In force | All insurers | Checked |
| ifrs-s2 | IFRS S2 Climate-related Disclosures | ISSB, June 2023 | Issued | Entities applying ISSB standards | Checked |
| brsr | Business Responsibility and Sustainability Report format (updated) | SEBI, 12 Jul 2023, SEBI/HO/CFD/CFD-SEC-2/P/CIR/2023/122, Annexure II | In force | Listed entities | Checked |
| ind-as-109 | Ind AS 109 Financial Instruments (expected credit loss) | MCA / ICAI; converged with IFRS 9 | In force | Ind AS reporters | To verify |

### 15.2 Mapping

| Id | Sanket output | Source id | Reference | Relation | Checked |
|---|---|---|---|---|---|
| R-01 | scenarios | rbi-draft-2024 | Annex 1, Strategy, enhanced: how and when climate scenario analysis was carried out, scenarios used, time horizons | supports | Checked |
| R-02 | creditOverlay | rbi-draft-2024 | Annex 1, Strategy, baseline: current and anticipated effects of climate-related financial risks on the business model | supports | Checked |
| R-03 | creditOverlay | rbi-draft-2024 | Annex 1, Risk Management, baseline: how the impact of climate-related risk drivers on credit risk profiles is assessed | supports | Checked |
| R-04 | hazard | rbi-draft-2024 | Annex 1, Risk Management, baseline: how climate-related financial risks are monitored | supports | Checked |
| R-05 | exposureBands | rbi-draft-2024 | Annex 1, Metrics and Targets, enhanced: amount and percentage of assets vulnerable to physical and transition risks | supports | Checked |
| R-06 | assumptions | rbi-draft-2024 | Para 8: disclose assumptions / proxies used for the metrics; Annex 1, Risk Management, enhanced: inputs and parameters | supports | Checked |
| R-07 | hazard | rbi-nbfc-cc-2025 | Introduction: stated objective of a comprehensive assessment of climate change risks, integrated into risk management | mapped to | Checked |
| R-08 | creditOverlay | ind-as-109 | Para 5.5.17: ECL reflects reasonable and supportable information about current conditions and forecasts of future economic conditions | mapped to | To verify |
| R-09 | hazard | irdai-cg-2024 | Regulation 11(2): Board-established Climate Risk Management framework | supports | Checked |
| R-10 | insuranceExposure | irdai-cg-2024 | Regulation 11(2): Climate Risk Management framework, sized to the insurer's operations | supports | Checked |
| R-11 | eventSim | irdai-cg-2024 | Regulation 11(2): Climate Risk Management framework | mapped to | Checked |
| R-12 | exports | irdai-cg-2024 | Regulation 11(1): Board-approved ESG framework, monitored and reviewed by the Board each year | mapped to | Checked |
| R-13 | scenarios | ifrs-s2 | Para 22: climate resilience, using climate-related scenario analysis | supports | Checked |
| R-14 | creditOverlay | ifrs-s2 | Paras 15–16: current and anticipated financial effects | supports | Checked |
| R-15 | insuranceExposure | ifrs-s2 | Paras 15–16: current and anticipated financial effects | supports | Checked |
| R-16 | hazard | ifrs-s2 | Para 25(a): processes to identify, assess, prioritise and monitor climate-related risks | supports | Checked |
| R-17 | exposureBands | ifrs-s2 | Para 29(c): amount and percentage of assets or business activities vulnerable to physical risks | supports | Checked |
| R-18 | groupLoss | brsr | Section A, Q26: material issues that present a risk, with their financial implications | supports | Checked |

Sanket outputs (ids above): `hazard` district hazard scores (Hazard Map); `scenarios` scenario × horizon results (Scenario Explorer); `creditOverlay` climate-adjusted PD, LGD and ΔECL (Entities); `exposureBands` exposure in Amber and Red districts (Overview); `insuranceExposure` sum insured in Red districts and illustrative expected claims (Entities); `groupLoss` group correlated loss (Overview); `eventSim` event loss (Event Simulator); `assumptions` methodology version and assumptions register (Assumptions); `exports` Excel and board summary (Export).

### 15.3 Not covered

- **RBI NBFC Directions 2025, paras 6–19 (green deposits, financing framework, use of proceeds, verification, impact assessment, reporting):** Sanket does not track green deposits or green finance.
- **RBI draft 2024 and IFRS S2 para 29(a)–(b), Metrics and Targets on emissions:** financed emissions and transition risk are V2.
- **BRSR Core (Annexure I):** its KPIs are the entity's own operations (energy, emissions, water, waste and so on). Sanket produces none of them.
- **IRDAI "climate risk self-assessment":** RELEASE-PLAN names one under the CG Regulations 2024. Neither the Regulations nor the 22 May 2024 Master Circular contain those words; the requirement found is Regulation 11(2). To verify with the PO.
- **Governance items (Board oversight, remuneration):** Sanket gives inputs to them, not the items.
- **Ind AS 109 staging and lifetime ECL:** v0.1 uses a 12-month PD (§6.3); staging is V2.
