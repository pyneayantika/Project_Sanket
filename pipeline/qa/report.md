# Hazard QA report

Baseline is IMD 1991–2020. Future values use the CCKP median change from 1995–2014. p10 and p90 are in `hazard_raw.v0.1.json` and are not the published score.

## Counts

- LGD master districts: 790
- Master districts valued: 790 of 790 (771 from their own polygon, of which 9 include a dissolved abolished district; 19 inherited from a parent). Explicitly excluded: 0.
- Valued but not on the LGD master (own polygon, flagged `on_lgd_master = false`, not in the master count): 2 (Mahe, Yanam)
- Map outline only, not analysed (polygon code 0): 2 (Muzaffarabad, Mirpur)
- Records published in `hazard_scores.v0.1.json`: 792
- Districts with no IMD cell inside the polygon: heat 4, rain 4 (filled as listed below)
- Still null after the fill: heat 0, rain 4
- Rain ratios that used rx1day because the r50mm reference was below 0.1 day: 822 of 13914 (all horizons, scenarios and p10/median/p90); 144 in the published median
- Cyclone (task 1.6): IBTrACS index at each own-polygon centroid, 237 of 773 > 0; inherited districts take the parent mean. Future = baseline × 1 (A-08), so every cyclone score equals its baseline score. Detail: `pipeline/qa/cyclone_report.md`.

## Sanity checks (TESTING.md §6)

- Scores outside 0–100 (all published records): pass (0 of 16604 non-null scores; min 0.0, max 100.0)
- Null scores outside the approved exclusion list: pass (0 of 16632; 28 excluded with an approved reason)
- All-India mean 2050 heat, hothouse ≥ orderly: pass (26.75 vs 26.39 hot days/yr, unweighted mean of 773 districts)
- 2050 hothouse heat ≥ 2030 hothouse heat in ≥ 90% of districts: pass (100.0%; 0 below)
- Partial hazard (perils excluded with an approved reason): 4 districts (Lakshadweep District: rain, Nicobars: rain, North And Middle Andaman: rain, South Andamans: rain)
- District count versus the master list (±2%): pass (790 of 790, 100.0%)
- Cyclone spot-check (score = 0, > 0): pass (Puri 89.4, Ganjam 92.4, Chennai 94.9, Sri Potti Sriramulu Nellore 82.6, Jaipur 0.0, Bhopal 0.0)
- Cyclone index agrees with `cyclone_index.v0.1.json`: pass (792 of 792)

## Districts filled because no IMD cell falls inside the polygon

Order: nearest finite IMD cell whose centre is within one grid step of the polygon (Tmax 1° ≈ 111 km, rain 0.25° ≈ 28 km); else CCKP ERA5 `hd40` 1991–2020 for heat. CCKP has no ERA5 count of days ≥ 115.6 mm, so rain has no ERA5 fallback. Filled districts have confidence `medium`; a district still null has `low`.

| District | State | Peril | Source | Distance (km) | Value (days/yr) |
|---|---|---|---|---:|---:|
| Nicobars | Andaman And Nicobar Islands | heat | cckp_era5_hd40 | — | 0.00 |
| Nicobars | Andaman And Nicobar Islands | rain | not filled | — | — |
| North And Middle Andaman | Andaman And Nicobar Islands | heat | cckp_era5_hd40 | — | 0.00 |
| North And Middle Andaman | Andaman And Nicobar Islands | rain | not filled | — | — |
| South Andamans | Andaman And Nicobar Islands | heat | cckp_era5_hd40 | — | 0.00 |
| South Andamans | Andaman And Nicobar Islands | rain | not filled | — | — |
| Anjaw | Arunachal Pradesh | heat | imd_nearest_cell | 82.2 | 0.00 |
| Lakshadweep District | Lakshadweep | rain | not filled | — | — |

## 2050 heat: hothouse (SSP3-7.0) minus orderly (SSP1-2.6), raw hot days per year (information; A-20)

- Districts compared: 773. Hothouse ≥ orderly on raw days: 625 (80.9%; 82.3% on published scores, where ties at the top of the scale also count); 191 of these are equal (most are 0 vs 0).
- Reversals (hothouse < orderly): 148. Within 1 day: 45; within 0.5 day: 33; more than 2 days: 75. Minimum -5.82 days.
- Percentiles of the difference (days): p1 -4.98, p5 -3.99, p10 -1.84, p25 0.00, p50 0.18, p75 1.46, p90 2.47, p95 2.94, p99 4.22
- Reversals by state: Uttar Pradesh 60, Bihar 38, West Bengal 18, Jharkhand 13, Punjab 3, Assam 2, Delhi 2, Meghalaya 2, Mizoram 2, Uttarakhand 2, Andhra Pradesh 1, Chandigarh 1, Chhattisgarh 1, Odisha 1, Tamil Nadu 1, Telangana 1
- The difference equals SSP3-7.0 minus SSP1-2.6 in the CCKP `hd40` 2040–2059 medians (the IMD baseline and the 1995–2014 reference cancel), so reversals come from the CCKP inputs, not from the delta code.

| Difference (days) | Districts |
|---|---:|
| < −5 | 7 |
| −5 to −2 | 68 |
| −2 to −1 | 28 |
| −1 to −0.5 | 12 |
| −0.5 to 0 | 33 |
| 0 to 0.5 | 290 |
| 0.5 to 1 | 74 |
| 1 to 2 | 122 |
| 2 to 5 | 139 |
| ≥ 5 | 0 |

**Model sets (CCKP `models_in_ensemble`, `hd40` median).** historical: 29, ssp126: 28, ssp245: 28, ssp370: 24. In SSP1-2.6 but not SSP3-7.0: hadgem3-gc31-ll, hadgem3-gc31-mm, kiost-esm, nesm3. In SSP3-7.0 but not SSP1-2.6: none. In the 1995–2014 reference but in neither scenario: gfdl-cm4. The scenario medians are therefore taken over different models, so part of the hothouse − orderly difference is model composition, not forcing. Accepted for the MVP as assumption A-20; the former ≥ 90% check is replaced by the two scenario checks above (ADR-024). V1 recomputes with a common model subset.

## rx1day fallback by state (review item 5)

Rain uses the CCKP `rx1day` ratio when the 1995–2014 `r50mm` reference is below 0.1 day (METHODOLOGY §3.3).
A case is one district × horizon × scenario × percentile (18 per district). Only the median is published.

| State | Districts | Cases | In published median | Districts (names) |
|---|---:|---:|---:|---|
| Rajasthan | 23 | 186 | 42 | Ajmer, Alwar, Balotra, Barmer, Beawar, Bharatpur, Bikaner, Churu, Dausa, Deeg, Didwana-Kuchaman, Ganganagar … |
| Karnataka | 21 | 180 | 54 | Bagalkote, Ballari, Bengaluru Rural, Bengaluru South, Bengaluru Urban, Chamarajanagar, Chikkaballapura, Chitradurga, Davanagere, Dharwad, Gadag, Haveri … |
| Tamil Nadu | 16 | 108 | 12 | Dharmapuri, Erode, Karur, Krishnagiri, Madurai, Namakkal, Perambalur, Pudukkottai, Salem, Sivaganga, Tenkasi, Thoothukkudi … |
| Haryana | 15 | 96 | 6 | Bhiwani, Charkhi Dadri, Faridabad, Fatehabad, Gurugram, Hisar, Jhajjar, Jind, Kaithal, Mahendragarh, Nuh, Palwal … |
| Punjab | 10 | 78 | 18 | Barnala, Bathinda, Faridkot, Fazilka, Ferozepur, Malerkotla, Mansa, Moga, Sangrur, Sri Muktsar Sahib |
| Delhi | 9 | 54 | 0 | Central, East, New Delhi, North, North West, South, South East, South West, West |
| Andhra Pradesh | 5 | 30 | 0 | Ananthapuramu, Chittoor, Kurnool, Sri Sathya Sai, Y.S.R. Kadapa |
| Ladakh | 2 | 30 | 12 | Kargil, Leh Ladakh |
| Telangana | 3 | 18 | 0 | Hyderabad, Jogulamba Gadwal, Narayanpet |
| Uttar Pradesh | 3 | 18 | 0 | Aligarh, Gautam Buddha Nagar, Mathura |
| Nagaland | 2 | 12 | 0 | Tseminyu, Wokha |
| Jharkhand | 1 | 6 | 0 | Dumka |
| Maharashtra | 1 | 6 | 0 | Solapur |

## ERA5 hd40 (1991–2020) versus IMD hot days

Pearson correlation across 773 districts: **0.884**.

Largest absolute differences (ERA5 minus IMD), days/year:

| District | State | IMD | ERA5 | ERA5 − IMD |
|---|---|---:|---:|---:|
| Botad | Gujarat | 12.55 | 53.52 | 40.97 |
| Jaisalmer | Rajasthan | 42.05 | 76.59 | 34.54 |
| Patan | Gujarat | 18.33 | 49.15 | 30.82 |
| Kondagaon | Chhattisgarh | 37.03 | 6.36 | -30.67 |
| Dindori | Madhya Pradesh | 40.60 | 12.53 | -28.07 |
| Betul | Madhya Pradesh | 43.39 | 15.34 | -28.05 |
| Kachchh | Gujarat | 3.80 | 31.50 | 27.70 |
| Medak | Telangana | 36.98 | 9.72 | -27.26 |
| Hyderabad | Telangana | 35.33 | 8.23 | -27.11 |
| Surendranagar | Gujarat | 16.14 | 43.11 | 26.96 |
| Narayanpur | Chhattisgarh | 37.97 | 11.37 | -26.60 |
| Ranga Reddy | Telangana | 34.67 | 8.35 | -26.32 |
| Medchal Malkajgiri | Telangana | 35.33 | 9.05 | -26.28 |
| Vikarabad | Telangana | 32.51 | 7.77 | -24.75 |
| Bhavnagar | Gujarat | 6.93 | 30.76 | 23.83 |
| Chhotaudepur | Gujarat | 34.60 | 10.79 | -23.81 |
| Barmer | Rajasthan | 33.36 | 56.97 | 23.61 |
| Sangareddy | Telangana | 34.82 | 11.25 | -23.57 |
| Balrampur-Ramanujganj | Chhattisgarh | 34.40 | 10.82 | -23.57 |
| Mahabubnagar | Telangana | 32.52 | 9.23 | -23.28 |

## Boundary reconciliation (crosswalk applied)

Source: `pipeline/reference/district_crosswalk.csv`, compiled from government notifications and news reports, 2026-12-16; to be replaced by the official LGD modifications report before any pilot. Parent names resolved to LGD codes; two aliases confirmed by the product owner: Sri Ganganagar = Ganganagar (100), Leh = Leh Ladakh (9).

### Abolished districts dissolved into their parent (parent values recomputed on the dissolved shape)

| Parent (LGD code) | State | Dissolved polygon(s) | Heat baseline | Rain baseline |
|---|---|---|---:|---:|
| North East (81) | Delhi | 671 Shahdara | 37.93 | 0.10 |
| Ajmer (86) | Rajasthan | 781 Kekri | 48.35 | 0.07 |
| Bhilwara (92) | Rajasthan | 780 Shahpura | 41.74 | 0.25 |
| Ganganagar (100) | Rajasthan | 776 Anoopgarh | 49.69 | 0.01 |
| Jaipur (102) | Rajasthan | 769 Dudu, 783 Jaipur Gramin | 47.59 | 0.09 |
| Jalore (104) | Rajasthan | 779 Sanchor | 28.92 | 0.28 |
| Jodhpur (107) | Rajasthan | 778 Jodhpur Gramin | 42.10 | 0.06 |
| Sawai Madhopur (113) | Rajasthan | 771 Gangapurcity | 55.24 | 0.16 |
| Sikar (114) | Rajasthan | 773 Neem Ka Thana | 47.85 | 0.09 |

### New districts inheriting from their parent (confidence `low`, no centroid of their own)

| District (LGD code) | State | Inherited from | Rule | Effective | Note |
|---|---|---|---|---|---|
| Markapuram (790) | Andhra Pradesh | Prakasam (517) | copy of parent | 2025-12-30 |  |
| Polavaram (791) | Andhra Pradesh | Alluri Sitharama Raju (745) | copy of parent | 2025-12-30 |  |
| Bichom (787) | Arunachal Pradesh | West Kameng (242), East Kameng (231) | mean of both parents | 2024-03-07 | average parents |
| Keyi Panyor (786) | Arunachal Pradesh | Lower Subansiri (236) | copy of parent | 2024-03-01 |  |
| Central North (796) | Delhi | North (80), Central (77) | mean of both parents | 2026-01-01 | approximate; average parents |
| Old Delhi (795) | Delhi | Central (77) | copy of parent | 2026-01-01 | Delhi fully redrawn; approximate |
| Outer North (794) | Delhi | North (80) | copy of parent | 2026-01-01 | approximate |
| Kushavati (793) | Goa | South Goa (552) | copy of parent | 2025 | VERIFY |
| Vav-Tharad (789) | Gujarat | Banas Kantha (441) | copy of parent | 2025-01-01 |  |
| Hansi (792) | Haryana | Hisar (63) | copy of parent | 2025-12-22 |  |
| Changthang (798) | Ladakh | Leh Ladakh (9) | copy of parent | 2024/2026 |  |
| Drass (801) | Ladakh | Kargil (6) | copy of parent | 2024/2026 |  |
| Nubra (799) | Ladakh | Leh Ladakh (9) | copy of parent | 2024/2026 |  |
| Sankoo (802) | Ladakh | Kargil (6) | copy of parent | 2024/2026 | parent from geography, not a notification; verify with LGD modifications report |
| Sham (797) | Ladakh | Leh Ladakh (9) | copy of parent | 2024/2026 |  |
| Zanskar (800) | Ladakh | Kargil (6) | copy of parent | 2024/2026 |  |
| Maihar (784) | Madhya Pradesh | Satna (426) | copy of parent | 2023 | VERIFY |
| Pandhurna (785) | Madhya Pradesh | Chhindwara (399) | copy of parent | 2023 | VERIFY |
| Meluri (788) | Nagaland | Phek (248) | copy of parent | 2024 | VERIFY |

### Polygons not on the LGD master

- Valued from their own polygon, flagged **not on LGD master** (`on_lgd_master = false`), kept on the map, left out of the master count and of the score distribution (scored against the master districts' baseline): Mahe (599, Puducherry): heat 0.00, rain 1.90 days/yr; Yanam (601, Puducherry): heat 7.57, rain 0.43 days/yr. The 2026-12-16 master lists only Karaikal (598) and Puducherry (600) under Puducherry; no spelling or code variant of Mahe or Yanam is present.
- Map outline only, not analysed (polygon code 0, outside the area administered by India): Muzaffarabad, Mirpur. Kept so the map's outer boundary is unchanged.


## Known limitations

- **IMD Tmax is a 1° grid (≈ 111 km).** A coastal district's value often comes from cells that are mostly sea or that mix a cool coast with a hot interior. Hot days are understated on some coasts and overstated on others; the largest ERA5 − IMD gaps above include coastal Gujarat (Bhavnagar IMD 6.9 vs ERA5 30.8 days/yr; Kachchh IMD 3.8 vs ERA5 31.5 days/yr). Rain is 0.25° and less affected.
- **Small and island districts** have few or no cells. Filled values carry `medium` confidence. Rain for the three Andaman and Nicobar districts and Lakshadweep is excluded and reported, not set to 0 (nearest IMD rain cell 194–1,373 km away; ADR-023). Those districts carry `partial_hazard = true`, confidence `low`, and the map shows "No reliable rain data".
- **Cyclone has no projection.** Future = baseline × 1.0 (A-08), flagged in the UI. The index is measured at one point per district (100 km radius), so a large district's coast and interior get the same value. 63 storms with no IMD wind score 0 (ADR-022).
- **Cyclone is ranked among exposed districts only (v0.2, ADR-027).** 536 of 773 own-polygon districts have index 0 and score 0; the 237 exposed districts are ranked among themselves: lowest score 24.6 (index 0.022, one cyclonic storm in 45 years, shared by 58 districts); RAG among exposed: Green 58, Amber 106, Red 73. Under v0.1 (rank over all districts) every exposed district scored above 76.
- **Heat has many zero districts too** (208 of 773 with no day ≥ 40 °C); the lowest non-zero heat score is 27.0 (Green). Heat still ranks over all districts (§3.2, unchanged in v0.2).
- **Scenario medians use different CMIP6 model sets** (see the hothouse section).
- **The district crosswalk is provisional.** It was compiled from government notifications and news reports (2026-12-16); four rows are marked VERIFY and Sankoo's parent is from geography. Inherited districts copy (or average) their parent and carry confidence `low`. Replace with the official LGD modifications report before any pilot.


## Figures

![Heat scores](hazard_heat_scores.png)

![Rain scores](hazard_rain_scores.png)

![Cyclone scores](hazard_cyclone_scores.png)

![Histograms](hazard_histograms.png)
