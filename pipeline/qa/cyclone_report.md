# Cyclone index QA report (ROADMAP 1.5)

Source: IBTrACS v04r01 North Indian Ocean CSV, 27,959,848 bytes, sha256 `fcfb8b0021f0f030…`, server Last-Modified Sun, 13 Dec 2026 15:04:52 GMT. Method: METHODOLOGY.md §3.1; radius 100 km, seasons 1980–2024 (45 years), weights read from `src/config/thresholds.ts`.

## Counts

- Main tracks in the period with IMD wind: 390
- Main tracks in the period with no IMD wind at any fix (left out): 63
- Spur tracks left out: 1
- Districts valued from their own centroid: 773 of 792 (includes Mahe and Yanam, not on the LGD master). The other 19 are new districts with no polygon that take their parent's index, or the mean of two parents (4 of them > 0; see the hazard QA report, boundary reconciliation).
- Own-centroid districts with cyclone index > 0: 237; equal to 0: 536

## Spot-check (TESTING.md §6)

| District | Rule | Index | Result |
|---|---|---:|---|
| Puri | coastal: > 0 | 0.3556 | pass |
| Ganjam | coastal: > 0 | 0.4000 | pass |
| Chennai | coastal: > 0 | 0.4444 | pass |
| Sri Potti Sriramulu Nellore | coastal: > 0 | 0.2889 | pass |
| Jaipur | inland: = 0 | 0.0000 | pass |
| Bhopal | inland: = 0 | 0.0000 | pass |

## Top 30

| Rank | District | State | Index | CS | SCS | VSCS+ |
|---:|---|---|---:|---:|---:|---:|
| 1 | Puducherry | Puducherry | 0.6444 | 5 | 0 | 6 |
| 2 | Bhadrak | Odisha | 0.6222 | 2 | 3 | 5 |
| 3 | Kendrapada | Odisha | 0.5556 | 3 | 3 | 4 |
| 4 | Viluppuram | Tamil Nadu | 0.5556 | 5 | 0 | 5 |
| 5 | Baleshwar | Odisha | 0.5111 | 1 | 3 | 4 |
| 6 | Mayiladuthurai | Tamil Nadu | 0.5111 | 3 | 0 | 5 |
| 7 | Srikakulam | Andhra Pradesh | 0.4889 | 6 | 0 | 4 |
| 8 | Karaikal | Puducherry | 0.4889 | 2 | 0 | 5 |
| 9 | Ariyalur | Tamil Nadu | 0.4889 | 2 | 0 | 5 |
| 10 | Chengalpattu | Tamil Nadu | 0.4889 | 4 | 1 | 4 |
| 11 | South 24 Parganas | West Bengal | 0.4667 | 3 | 3 | 3 |
| 12 | Jagatsinghapur | Odisha | 0.4667 | 5 | 2 | 3 |
| 13 | Mayurbhanj | Odisha | 0.4444 | 2 | 1 | 4 |
| 14 | Chennai | Tamil Nadu | 0.4444 | 4 | 4 | 2 |
| 15 | Thiruvallur | Tamil Nadu | 0.4444 | 4 | 4 | 2 |
| 16 | Tirupati | Andhra Pradesh | 0.4444 | 4 | 4 | 2 |
| 17 | Gajapati | Odisha | 0.4222 | 3 | 0 | 4 |
| 18 | Cuddalore | Tamil Nadu | 0.4222 | 3 | 0 | 4 |
| 19 | Ganjam | Odisha | 0.4000 | 2 | 0 | 4 |
| 20 | Jajpur | Odisha | 0.4000 | 2 | 2 | 3 |
| 21 | Perambalur | Tamil Nadu | 0.4000 | 2 | 2 | 3 |
| 22 | Guntur | Andhra Pradesh | 0.3778 | 3 | 5 | 1 |
| 23 | Krishna | Andhra Pradesh | 0.3778 | 3 | 5 | 1 |
| 24 | Vizianagaram | Andhra Pradesh | 0.3778 | 5 | 0 | 3 |
| 25 | Kallakurichi | Tamil Nadu | 0.3778 | 3 | 1 | 3 |
| 26 | North 24 Parganas | West Bengal | 0.3556 | 2 | 3 | 2 |
| 27 | Kolkata | West Bengal | 0.3556 | 2 | 3 | 2 |
| 28 | Purba Medinipur | West Bengal | 0.3556 | 0 | 2 | 3 |
| 29 | Puri | Odisha | 0.3556 | 4 | 0 | 3 |
| 30 | Kancheepuram | Tamil Nadu | 0.3556 | 4 | 2 | 2 |

Map: `pipeline/qa/cyclone_top30.png`.

## Sensitivity: storms with no IMD wind (not published)

63 main tracks have no `NEWDELHI_WIND` at any fix. By first sub-basin: AS 11, BB 23, MM 29 (MM = entered from the east, mostly West Pacific typhoons whose peak was outside the basin; BB = Bay of Bengal; AS = Arabian Sea). If they were scored with the US (JTWC) 1-minute wind scaled by the median IMD/US ratio (0.889, from 6,280 fixes where both report), 56 districts would change.

| District | State | Published | With US fallback |
|---|---|---:|---:|
| Jagatsinghapur | Odisha | 0.4667 | 0.6000 |
| Kendrapada | Odisha | 0.5556 | 0.6667 |
| Bhadrak | Odisha | 0.6222 | 0.7111 |
| Dhenkanal | Odisha | 0.3111 | 0.3778 |
| Howrah | West Bengal | 0.3333 | 0.3778 |
| Kolkata | West Bengal | 0.3556 | 0.4000 |
| Purba Medinipur | West Bengal | 0.3556 | 0.4000 |
| Puri | Odisha | 0.3556 | 0.4000 |
| Paschim Medinipur | West Bengal | 0.1778 | 0.2222 |
| South 24 Parganas | West Bengal | 0.4667 | 0.5111 |
| Kataka | Odisha | 0.2889 | 0.3333 |
| Jajpur | Odisha | 0.4000 | 0.4444 |
| Khordha | Odisha | 0.2889 | 0.3333 |
| Nayagada | Odisha | 0.2000 | 0.2444 |
| Bastar | Chhattisgarh | 0.0444 | 0.0667 |
| … 41 more | | | |

## Notes

- Wind is rounded to whole km/h before banding, so 48 kt (88.9 km/h) is a severe cyclonic storm, as IMD classifies it.
- Missing IMD wind between two reported fixes is interpolated in time; it is never extrapolated past the first or last report.
- Tracks are densified to 5 km steps so a pass between two 3-hourly fixes is caught.
- Future cyclone values use `HAZARD.cycloneFutureMultiplier` (1.0, A-08). Scores (§3.2) are in `hazard_scores.v0.1.json` (task 1.6); the build computes the same index from the same centroids and the contract test checks they agree.
