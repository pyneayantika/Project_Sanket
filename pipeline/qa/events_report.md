# Event windows QA report (ROADMAP 1.8)

Source: IMD gridded daily data (imdlib cache), area-weighted district means over the crosswalk-reconciled polygons (ADR-025); inherited districts take the parent mean. Output: `public/data/hazard_daily_events.v0.1.json`.

## Contents

- `heat_2024` (North India heatwave 2024): tmax 2024-03-01 to 2024-07-31, 153 days × 792 districts; all-null districts: 3 (South Andamans, Nicobars, North And Middle Andaman); filled from the nearest cell within one grid step: 0. Range 11.4 to 48.0 degC.
- `chennai_floods_2023` (Chennai floods Dec 2023): rain 2023-11-01 to 2023-12-31, 61 days × 792 districts; all-null districts: 4 (Lakshadweep District, South Andamans, Nicobars, North And Middle Andaman); filled from the nearest cell within one grid step: 0. Range 0.0 to 394.9 mm/day.
- Monthly hot days (Tmax ≥ 40 °C): 24 months (2023-01 to 2024-12) and the 1991–2020 mean per calendar month, same districts.

## Checks (pre-specified, thresholds from `src/config/thresholds.ts`)

| Check | Value | Result |
|---|---|---|
| Chennai max daily rain 3–5 Dec 2023 ≥ Amber | 180.8 mm vs 115.6 | pass |
| Thoothukkudi or Tirunelveli max daily rain 17–18 Dec 2023 ≥ Red | Thoothukkudi 298.3 mm, Tirunelveli 394.9 mm vs 204.5 | pass |
| Rajasthan: a district with Tmax ≥ Red, 15 May – 20 Jun 2024 | highest Sawai Madhopur 48.0 °C vs 45 | pass |
| Uttar Pradesh: a district with Tmax ≥ Red, 15 May – 20 Jun 2024 | highest Mathura 47.8 °C vs 45 | pass |
| Delhi: a district with Tmax ≥ Red, 15 May – 20 Jun 2024 | highest South West 46.9 °C vs 45 | pass |
| Chennai acute rain flag (v0.3 rule) by 4 Dec 2023 | flag date 2023-12-04 | pass |
| Wayanad (cool control): no day ≥ Amber in the heat window | max 35.8 °C vs 42 | pass |
| Σ monthly 1991–2020 hot days = published annual baseline | max |difference| 0.0000 days over 788 districts | pass |

## Acute flags (METHODOLOGY §12.2, information)

- `heat_2024`: 376 of 792 districts meet ≥ 3 day(s) ≥ 42 in 14 days. By state: Uttar Pradesh 73, Madhya Pradesh 54, Rajasthan 41, Telangana 33, Chhattisgarh 30, Jharkhand 23, Haryana 20, Maharashtra 19, Bihar 18, Gujarat 16. Earliest: Kumuram Bheem Asifabad 2024-04-18, Nandyal 2024-04-18, Purulia 2024-04-21, Bokaro 2024-04-21, East Singhbum 2024-04-24.
- `chennai_floods_2023`: 27 of 792 districts meet ≥ 1 day(s) ≥ 115.6 in 14 days. By state: Andhra Pradesh 12, Tamil Nadu 10, Telangana 2, Puducherry 2, Kerala 1. Earliest: Nagapattinam 2023-11-14, Karaikal 2023-11-14, Chennai 2023-12-04, Kancheepuram 2023-12-04, Thiruvallur 2023-12-04.

## Notes

- IMD Tmax is a 1° grid: daily district Tmax is smoothed, so station extremes (for example 2024 reports of 49–50 °C) read lower here. The Amber/Red thresholds are applied to these gridded means.
- Each window carries one variable: Tmax for the heat window, rainfall for the flood window (the acute rule's peril).
- Islands with no IMD cell within one grid step stay null; they are never set to 0 (ADR-023).

![Heat 2024](events_heat_2024.png)

![Rain 2023](events_rain_2023.png)
