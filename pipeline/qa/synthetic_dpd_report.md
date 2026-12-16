# Synthetic DPD history QA report

**Synthetic, illustrative, not representative of any institution.**

Seed 7; 67,800 rows; 2023-01 to 2024-12. Planted heat effect per METHODOLOGY §12.5; values in `src/config/synthetic.ts` and `BACKTEST`.

## Planted signal check (2024, ΔDPD vs same month 2023)

Districts split by lagged excess hot days (month − 1). Stressed = ΔDPD ≥ 1.5 pp.

| Segment | Month | Hot districts (lagged excess ≥ 5 days above 2023) | Mean ΔDPD hot (pp) | Stressed hot | Mean ΔDPD others (pp) | Stressed others |
|---|---|---:|---:|---:|---:|---:|
| NBFC_MSME | 2024-05 | 98 | 3.21 | 94 | 0.22 | 59 |
| NBFC_MSME | 2024-06 | 73 | 2.70 | 70 | 0.30 | 75 |
| NBFC_MSME | 2024-07 | 108 | 2.64 | 102 | -0.91 | 37 |
| NBFC_2W | 2024-05 | 98 | 2.76 | 94 | 0.21 | 52 |
| NBFC_2W | 2024-06 | 73 | 2.18 | 58 | 0.31 | 65 |
| NBFC_2W | 2024-07 | 108 | 2.19 | 97 | -0.77 | 30 |
| NBFC_CONSUMER | 2024-05 | 95 | 1.14 | 20 | 0.11 | 34 |
| NBFC_CONSUMER | 2024-06 | 71 | 1.00 | 12 | 0.13 | 31 |
| NBFC_CONSUMER | 2024-07 | 107 | 0.86 | 10 | -0.36 | 14 |
| HFC_HOME | 2024-05 | 88 | 0.40 | 6 | 0.03 | 26 |
| HFC_HOME | 2024-06 | 71 | 0.20 | 5 | 0.05 | 28 |
| HFC_HOME | 2024-07 | 103 | 0.14 | 0 | -0.09 | 17 |

Median dpd30_rate by segment: NBFC_MSME 0.0410; NBFC_2W 0.0510; NBFC_CONSUMER 0.0310; HFC_HOME 0.0108

## Checks

- MSME June 2024: hot districts' mean ΔDPD above others: pass
- Every dpd30_rate in [0, 1]: pass
- 24 consecutive months per district × segment: pass

Lag note: January 2023 uses December 2022, which is not in the event file; its excess is taken as 0 (the 1991–2020 December mean is near 0 everywhere).
