# ERA5 provisional days (district centroids)

- Window: 2026-01-01 to 2026-12-21 (355 days): the months after the last complete IMD year (2025).
- Source: ERA5 reanalysis (Copernicus) via Open-Meteo historical API, model `era5`, daily `temperature_2m_max, precipitation_sum`, time zone Asia/Kolkata.
- Status of every value: **reanalysis, provisional**. Not used for any score; the chronic baseline stays IMD 1991–2020.
- Attribution: Weather data by Open-Meteo.com (CC BY 4.0); ERA5: Copernicus Climate Change Service.
- Districts with a centroid: 773; cached: 340; remaining: 433.
- Call-units used today: 8621 of the 9,000 budget (free cap 10,000).

## Checks

| Check | Result |
|---|---|
| Tmax range (°C) | -21.3 to 46.9 |
| Largest daily rain (mm) | 326.9 |
| District-days with a missing value | 0 |
| Table rows (district × day) | not written: districts remain |

## Caveats

- A centroid value is one ERA5 cell (about 25 km), not an area mean like the IMD district series.
- ERA5 and IMD differ in level, so an anomaly must use an ERA5 normal or a bias correction, not the IMD 1991–2020 normal directly. The acute method in METHODOLOGY.md has to choose.
- The last days are ERA5T (preliminary) and can be revised; replace them with IMD 2026 when IMD publishes the year.
