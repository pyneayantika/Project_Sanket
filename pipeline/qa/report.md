# Hazard QA report

Baseline is IMD 1991–2020. Future values use the CCKP median change from 1995–2014. p10 and p90 are in `hazard_raw.v0.1.json` and are not the published score.

## Counts

- LGD master districts: 790
- Districts with a polygon and a value: 771
- Inherited from a parent: 0. The master file has no parent code, so none was guessed.
- Master districts with no polygon: 19
- Polygon rows excluded (code not on the master list): 14
- Null IMD heat among matched districts: 4
- Null IMD rain among matched districts: 4
- Rain ratios that used rx1day because r50mm reference was below 0.1 day: 822
- Cyclone: not computed. IBTrACS has not been fetched, so the coastal and inland spot-check cannot be run.

## Sanity checks (TESTING.md §6)

- Scores in 0–100 for matched districts: fail (56 of 10794)
- 2050 hothouse heat ≥ 2050 orderly heat: 82.1% of 767 districts. Pass is ≥ 90%.
- District count versus the master list: 771 valued of 790 (97.6%). The ±2% check needs the 19 unmatched districts to have a parent.
- Cyclone spot-check: not run.

## ERA5 hd40 (1991–2020) versus IMD hot days

Pearson correlation across 767 districts: **0.884**.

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

## Districts with no polygon

- 790 Markapuram, Andhra Pradesh
- 791 Polavaram, Andhra Pradesh
- 787 Bichom, Arunachal Pradesh
- 786 Keyi Panyor, Arunachal Pradesh
- 796 Central North, Delhi
- 795 Old Delhi, Delhi
- 794 Outer North, Delhi
- 793 Kushavati, Goa
- 789 Vav-Tharad, Gujarat
- 792 Hansi, Haryana
- 798 Changthang, Ladakh
- 801 Drass, Ladakh
- 799 Nubra, Ladakh
- 802 Sankoo, Ladakh
- 797 Sham, Ladakh
- 800 Zanskar, Ladakh
- 784 Maihar, Madhya Pradesh
- 785 Pandhurna, Madhya Pradesh
- 788 Meluri, Nagaland

## Polygons not on the master list

- 599 Mahe, PUDUCHERRY
- 601 Yanam, PUDUCHERRY
- 779 Sanchor, RAJASTHAN
- 780 Shahpura, RAJASTHAN
- 778 Jodhpur Gramin, RAJASTHAN
- 781 Kekri, RAJASTHAN
- 769 Dudu, RAJASTHAN
- 776 Anoopgarh, RAJASTHAN
- 0 Muzaffarabad, JAMMU & KASHMIR
- 0 Mirpur, JAMMU & KASHMIR
- 671 Shahdara, DELHI
- 773 Neem Ka Thana, RAJASTHAN
- 783 Jaipur Gramin, RAJASTHAN
- 771 Gangapurcity, RAJASTHAN

## Figures

![Heat scores](hazard_heat_scores.png)

![Rain scores](hazard_rain_scores.png)

![Histograms](hazard_histograms.png)
