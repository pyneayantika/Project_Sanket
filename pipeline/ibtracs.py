"""Cyclone index per district from IBTrACS. METHODOLOGY.md §3.1.

    cyclone_index_d = Σ over tracks passing within R km of the district centroid
                      of intensity_weight(track, d) / years

`intensity_weight` uses the maximum sustained wind of the track **within R km**
of the centroid, binned into the IMD categories in `src/config/thresholds.ts`.
Wind is the IMD (RSMC New Delhi) 3-minute estimate, `NEWDELHI_WIND`, in knots.

Implementation choices (stated, not in the methodology text):
- Only `TRACK_TYPE == "main"`; spur tracks duplicate a main track.
- Missing IMD wind inside a track is filled by linear interpolation in time
  between reported values. It is never extrapolated past the first or last
  reported value. A track with no IMD wind at all is left out and counted.
- Each track is densified to points at most `STEP_KM` apart, so a track that
  passes within R km between two 3-hourly fixes is still caught. Position and
  wind are interpolated linearly along each segment.
- The category table is in whole km/h (62–88, 89–117, ≥ 118), which is IMD's
  knot table (34–47, 48–63, ≥ 64 kt) converted and rounded. Wind is therefore
  rounded to the nearest whole km/h before banding; without that, 48 kt
  (88.9 km/h, a severe cyclonic storm for IMD) would fall into the lower band.
  A wind belongs to the highest band whose `minWindKmh` it reaches.
- Distance is great-circle (haversine) on a sphere of mean Earth radius.

No network and no file paths here; `04_fetch_ibtracs.py` does the I/O.
"""

from __future__ import annotations

import io
import math
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from ts_config import CycloneConfig

KNOT_TO_KMH = 1.852
EARTH_RADIUS_KM = 6371.0088
STEP_KM = 5.0
WIND_COLUMN = "NEWDELHI_WIND"
# TESTING.md §6 spot-check (district_code: name). Coastal must be > 0, inland must be 0.
SPOT_CHECK_COASTAL = {"369": "Puri", "354": "Ganjam", "568": "Chennai", "515": "Sri Potti Sriramulu Nellore"}
SPOT_CHECK_INLAND = {"102": "Jaipur", "396": "Bhopal"}
COLUMNS = ["SID", "SEASON", "SUBBASIN", "NAME", "ISO_TIME", "LAT", "LON", "TRACK_TYPE", WIND_COLUMN, "USA_WIND"]


def read_ibtracs(source: str | io.StringIO) -> pd.DataFrame:
    """Read an IBTrACS CSV. The second line holds units and is skipped."""
    frame = pd.read_csv(
        source,
        skiprows=[1],
        usecols=COLUMNS,
        na_values=[" ", ""],
        keep_default_na=False,
        dtype={"SID": str, "SUBBASIN": str, "NAME": str, "TRACK_TYPE": str},
    )
    frame["ISO_TIME"] = pd.to_datetime(frame["ISO_TIME"])
    for column in ("SEASON", "LAT", "LON", WIND_COLUMN, "USA_WIND"):
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


def weight_for_wind(wind_kmh: float, config: CycloneConfig) -> float:
    if not np.isfinite(wind_kmh):
        return 0.0
    wind_kmh = math.floor(wind_kmh + 0.5)
    weight = config.bands[0].weight
    for band in config.bands[1:]:
        if band.min_wind_kmh is not None and wind_kmh >= band.min_wind_kmh:
            weight = band.weight
    return weight


def haversine_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = (np.radians(np.asarray(value, dtype=float)) for value in (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_KM * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0)))


@dataclass
class Track:
    sid: str
    season: int
    name: str
    lat: np.ndarray
    lon: np.ndarray
    wind_kmh: np.ndarray  # NaN where IMD wind is unknown after interpolation


@dataclass
class TrackSet:
    tracks: list[Track]
    no_imd_wind: list[str] = field(default_factory=list)
    spur_excluded: int = 0
    out_of_period: int = 0


def select_tracks(frame: pd.DataFrame, config: CycloneConfig, wind_column: str = WIND_COLUMN) -> TrackSet:
    """Filter to main tracks in the period, fill wind gaps, densify."""
    spur = frame["TRACK_TYPE"] != "main"
    in_period = frame["SEASON"].between(config.year_start, config.year_end)
    kept = frame[~spur & in_period]
    result = TrackSet(
        tracks=[],
        spur_excluded=int(frame.loc[spur & in_period, "SID"].nunique()),
        out_of_period=int(frame.loc[~in_period, "SID"].nunique()),
    )
    for sid, points in kept.groupby("SID", sort=True):
        points = points.sort_values("ISO_TIME")
        wind_kt = points[wind_column]
        if wind_kt.notna().sum() == 0:
            result.no_imd_wind.append(str(sid))
            continue
        filled = (
            pd.Series(wind_kt.to_numpy(dtype=float), index=points["ISO_TIME"].to_numpy())
            .interpolate(method="time", limit_area="inside")
            .to_numpy()
        )
        lat, lon, wind = densify(points["LAT"].to_numpy(float), points["LON"].to_numpy(float), filled * KNOT_TO_KMH)
        result.tracks.append(
            Track(sid=str(sid), season=int(points["SEASON"].iloc[0]), name=str(points["NAME"].iloc[0]), lat=lat, lon=lon, wind_kmh=wind)
        )
    return result


def densify(lat: np.ndarray, lon: np.ndarray, wind: np.ndarray, step_km: float = STEP_KM):
    """Insert points so consecutive points are at most `step_km` apart."""
    if len(lat) < 2:
        return lat.copy(), lon.copy(), wind.copy()
    out_lat, out_lon, out_wind = [lat[:1]], [lon[:1]], [wind[:1]]
    lengths = haversine_km(lat[:-1], lon[:-1], lat[1:], lon[1:])
    for index, length in enumerate(lengths):
        parts = max(1, math.ceil(float(length) / step_km))
        fraction = np.arange(1, parts + 1) / parts
        out_lat.append(lat[index] + (lat[index + 1] - lat[index]) * fraction)
        out_lon.append(lon[index] + (lon[index + 1] - lon[index]) * fraction)
        start, end = wind[index], wind[index + 1]
        if np.isfinite(start) and np.isfinite(end):
            out_wind.append(start + (end - start) * fraction)
        else:
            # Unknown at one end: keep the known value only at its own fix.
            segment = np.full(parts, np.nan)
            segment[-1] = end
            out_wind.append(segment)
    return np.concatenate(out_lat), np.concatenate(out_lon), np.concatenate(out_wind)


@dataclass
class DistrictHit:
    sid: str
    season: int
    name: str
    max_wind_kmh: float
    weight: float
    min_distance_km: float


def hits_for_point(lat: float, lon: float, tracks: list[Track], config: CycloneConfig) -> list[DistrictHit]:
    """Every track that passes within the radius of one point, with its weight."""
    hits = []
    margin = config.radius_km / 100.0  # degrees; generous bounding box before the exact distance
    for track in tracks:
        near = (np.abs(track.lat - lat) <= margin) & (np.abs(track.lon - lon) <= margin / max(math.cos(math.radians(lat)), 0.1))
        if not near.any():
            continue
        distance = haversine_km(lat, lon, track.lat[near], track.lon[near])
        inside = distance <= config.radius_km
        if not inside.any():
            continue
        winds = track.wind_kmh[near][inside]
        max_wind = float(np.nanmax(winds)) if np.isfinite(winds).any() else float("nan")
        hits.append(
            DistrictHit(
                sid=track.sid,
                season=track.season,
                name=track.name,
                max_wind_kmh=max_wind,
                weight=weight_for_wind(max_wind, config),
                min_distance_km=float(distance.min()),
            )
        )
    return hits


def cyclone_index(hits: list[DistrictHit], config: CycloneConfig) -> float:
    return float(sum(hit.weight for hit in hits) / config.years)


def district_indices(points: dict[str, tuple[float, float]], tracks: list[Track], config: CycloneConfig) -> dict[str, float]:
    """Cyclone index per district code from its (lon, lat) centroid, rounded to 6 decimals as published."""
    return {
        code: round(cyclone_index(hits_for_point(lat, lon, tracks, config), config), 6)
        for code, (lon, lat) in points.items()
    }
