"""Cyclone index rules from METHODOLOGY.md §3.1. No network, no cached files."""

import io
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import ibtracs as ib
from ts_config import cyclone_config

CONFIG = cyclone_config()


def test_config_is_read_from_thresholds_ts_and_matches_methodology() -> None:
    assert CONFIG.radius_km == 100
    assert (CONFIG.year_start, CONFIG.year_end, CONFIG.years) == (1980, 2024, 45)
    assert [band.weight for band in CONFIG.bands] == [0, 1, 2, 4]
    assert [band.min_wind_kmh for band in CONFIG.bands] == [None, 62, 89, 118]


def test_config_parser_rejects_a_missing_key(tmp_path: Path) -> None:
    broken = tmp_path / "thresholds.ts"
    broken.write_text("export const HAZARD = { cycloneRadiusKm: 100 } as const;\n", encoding="utf-8")
    with pytest.raises(ValueError):
        cyclone_config(broken)


@pytest.mark.parametrize(
    ("kmh", "weight"),
    [(0, 0), (61.4, 0), (61.5, 1), (62, 1), (88, 1), (88.4, 1), (88.5, 2), (89, 2), (117, 2), (117.4, 2), (117.5, 4), (118, 4), (250, 4), (float("nan"), 0)],
)
def test_weight_bands_in_whole_kmh(kmh: float, weight: float) -> None:
    assert ib.weight_for_wind(kmh, CONFIG) == weight


@pytest.mark.parametrize(("knots", "weight"), [(30, 0), (33, 0), (34, 1), (47, 1), (48, 2), (63, 2), (64, 4), (120, 4)])
def test_imd_knot_categories_land_in_the_right_band(knots: int, weight: float) -> None:
    # IMD: CS 34–47 kt, SCS 48–63 kt, VSCS and above ≥ 64 kt.
    assert ib.weight_for_wind(knots * ib.KNOT_TO_KMH, CONFIG) == weight


def test_haversine_one_degree_of_latitude() -> None:
    assert ib.haversine_km(10, 80, 11, 80) == pytest.approx(111.2, abs=0.1)


def _track(lat, lon, wind_kt, sid="T1", season=2000) -> ib.Track:
    lat, lon, wind = ib.densify(np.array(lat, float), np.array(lon, float), np.array(wind_kt, float) * ib.KNOT_TO_KMH)
    return ib.Track(sid=sid, season=season, name="TEST", lat=lat, lon=lon, wind_kmh=wind)


def test_track_passing_between_fixes_is_caught_by_densifying() -> None:
    # Both fixes are ~150 km from the point, but the segment passes ~0 km away.
    track = _track([15.0, 15.0], [78.65, 81.35], [70, 70])
    assert ib.haversine_km(15, 80, 15, 78.65) > 100
    hits = ib.hits_for_point(15.0, 80.0, [track], CONFIG)
    assert len(hits) == 1
    assert hits[0].weight == 4
    assert hits[0].min_distance_km < ib.STEP_KM


def test_weight_uses_the_max_wind_within_the_radius_only() -> None:
    # Very severe far out at sea, only a cyclonic storm near the district.
    track = _track([5.0, 15.0], [80.0, 80.0], [100, 40])
    hits = ib.hits_for_point(15.0, 80.0, [track], CONFIG)
    assert len(hits) == 1
    # 100 km south of (15, 80) is about lat 14.1, where the interpolated wind is about 45.4 kt.
    assert hits[0].max_wind_kmh == pytest.approx(45.4 * ib.KNOT_TO_KMH, rel=0.01)
    assert hits[0].weight == 1


def test_track_outside_radius_and_depression_score_zero() -> None:
    far = _track([20.0, 21.0], [90.0, 90.0], [90, 90], sid="FAR")
    weak = _track([15.0, 15.1], [80.0, 80.0], [25, 30], sid="WEAK")
    hits = ib.hits_for_point(15.0, 80.0, [far, weak], CONFIG)
    assert [hit.sid for hit in hits] == ["WEAK"]
    assert ib.cyclone_index(hits, CONFIG) == 0


def test_index_counts_each_track_once_and_divides_by_years() -> None:
    # A looping track that passes the point twice counts once.
    loop = _track([15.0, 15.0, 15.0], [79.5, 80.5, 79.6], [50, 50, 50], sid="LOOP")
    severe = _track([14.5, 15.5], [80.0, 80.0], [70, 70], sid="VS")
    hits = ib.hits_for_point(15.0, 80.0, [loop, severe], CONFIG)
    assert sorted(hit.sid for hit in hits) == ["LOOP", "VS"]
    assert ib.cyclone_index(hits, CONFIG) == pytest.approx((2 + 4) / 45)


def test_densify_keeps_fixes_and_limits_spacing() -> None:
    lat, lon, wind = ib.densify(np.array([10.0, 11.0]), np.array([80.0, 80.0]), np.array([10.0, 20.0]))
    assert (lat[0], lat[-1], wind[0], wind[-1]) == (10.0, 11.0, 10.0, 20.0)
    assert ib.haversine_km(lat[:-1], lon[:-1], lat[1:], lon[1:]).max() <= ib.STEP_KM + 1e-9


CSV = """SID,SEASON,NUMBER,SUBBASIN,NAME,ISO_TIME,LAT,LON,TRACK_TYPE,NEWDELHI_WIND,USA_WIND
 ,Year, , , , ,degrees_north,degrees_east, ,kts,kts
A,2000,1,BB,ALPHA,2000-05-01 00:00:00,15.0,85.0,main,30,35
A,2000,1,BB,ALPHA,2000-05-01 03:00:00,15.2,84.8,main, ,40
A,2000,1,BB,ALPHA,2000-05-01 06:00:00,15.4,84.6,main,50,55
A,2000,1,BB,ALPHA,2000-05-01 09:00:00,15.6,84.4,main, ,60
B,2000,2,BB,BRAVO,2000-06-01 00:00:00,15.0,85.0,spur-merge,60,60
C,1979,3,BB,CHARLIE,1979-06-01 00:00:00,15.0,85.0,main,60,60
D,2001,4,BB,DELTA,2001-06-01 00:00:00,15.0,85.0,main, ,70
"""


def test_select_tracks_filters_and_fills_wind_inside_only() -> None:
    frame = ib.read_ibtracs(io.StringIO(CSV))
    tracks = ib.select_tracks(frame, CONFIG)
    assert [track.sid for track in tracks.tracks] == ["A"]
    assert tracks.no_imd_wind == ["D"]
    assert tracks.spur_excluded == 1
    assert tracks.out_of_period == 1
    wind = tracks.tracks[0].wind_kmh
    # 03:00 is filled with 40 kt (midpoint of 30 and 50); 09:00 is past the last report, so unknown.
    assert np.nanmax(wind) == pytest.approx(50 * ib.KNOT_TO_KMH)
    assert np.isnan(wind[-1])



def test_storm_catalogue_flags_provisional_tracks_and_keeps_agency_winds_apart() -> None:
    import importlib

    cat = importlib.import_module("07_storm_catalogue")
    frame = ib.read_ibtracs(
        io.StringIO(
            "SID,SEASON,SUBBASIN,NAME,ISO_TIME,LAT,LON,TRACK_TYPE,NEWDELHI_WIND,USA_WIND\n"
            " , , , , , , , , kts, kts\n"
            "2024001N15085,2024,BB,OLD,2024-05-01 00:00:00,15.0,85.0,main,60,70\n"
            "2025001N15085,2025,BB,BEST,2025-05-01 00:00:00,19.8,85.8,main,50,55\n"
            "2025001N15085,2025,BB,BEST,2025-05-01 06:00:00,20.0,86.0,main,55,60\n"
            "2026001N15085,2026,BB,LIVE,2026-10-01 00:00:00,19.8,85.8,PROVISIONAL, ,119\n"
            "2026001N15085,2026,BB,LIVE,2026-10-01 06:00:00,25.0,90.0,PROVISIONAL, ,100\n"
        )
    )
    storms = cat.catalogue(frame, {"369": (85.83, 19.81), "102": (75.8, 26.9)}, radius_km=100)
    assert [s["name"] for s in storms] == ["BEST", "LIVE"]  # 2024 is the chronic window, not here
    best, live = storms
    assert best["track_status"] == "best track" and best["peak_wind_kt_imd"] == 55
    assert live["track_status"] == "provisional" and live["imd_wind_missing"]
    assert live["peak_wind_kt_imd"] is None and live["peak_wind_kt_jtwc"] == 119
    assert best["districts_within_radius"] == ["369"] and live["districts_within_radius"] == ["369"]
