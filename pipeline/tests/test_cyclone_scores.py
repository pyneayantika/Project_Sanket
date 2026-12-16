"""Cyclone in hazard_scores (task 1.6): METHODOLOGY §3.1–3.3 (v0.2: rank among exposed), A-08."""

import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import hazard_build
import ibtracs as ib
from ts_config import cyclone_config

CONFIG = cyclone_config()


def test_future_multiplier_is_read_from_thresholds_ts():
    assert CONFIG.future_multiplier == 1.0


def test_district_indices_match_hits_and_round_to_six_places():
    # One very severe storm passing straight over (lon 80, lat 13): weight 4 over the period.
    track = ib.Track(
        sid="T1",
        season=2000,
        name="TEST",
        lat=np.array([12.0, 13.0, 14.0]),
        lon=np.array([80.0, 80.0, 80.0]),
        wind_kmh=np.array([150.0, 150.0, 150.0]),
    )
    result = ib.district_indices({"1": (80.0, 13.0), "2": (75.0, 25.0)}, [track], CONFIG)
    assert result == {"1": round(4 / CONFIG.years, 6), "2": 0.0}


def _row(code, cyclone, on_master=True):
    return {
        "district_code": code,
        "on_lgd_master": on_master,
        "imd_heat": 10.0,
        "imd_rain": 1.0,
        "cyclone": cyclone,
        "model": {},
    }


def test_cyclone_scores_follow_percentile_rank_zero_and_multiplier():
    rows = [_row("a", 0.0), _row("b", 0.0), _row("c", 0.1), _row("d", 0.4), _row("x", 0.2, on_master=False)]
    hazard_build._apply_scores(rows, 1.0)
    base = {row["district_code"]: row["scores"]["baseline"]["observed"]["cyclone"] for row in rows}
    assert base["a"] == 0 and base["b"] == 0  # zero → 0, not a percentile
    # v0.2: ranked among exposed master districts only (0.1 and 0.4).
    assert base["c"] == pytest.approx(50.0)
    assert base["d"] == pytest.approx(100.0)
    assert base["x"] == pytest.approx(50.0)  # not on master: scored against the exposed master values only
    for row in rows:
        for horizon in ("2030", "2050"):
            for scenario in ("orderly", "delayed", "hothouse"):
                assert row["scores"][horizon][scenario]["cyclone"] == base[row["district_code"]]
                assert row["futures"]["cyclone"][f"{horizon}.{scenario}"] == pytest.approx(row["cyclone"])
        assert row["exceeds_baseline"]["cyclone"] is False


def test_inherited_cyclone_is_parent_mean_with_six_places():
    rows = [_row("p", 0.022222), _row("q", 0.044444)]
    hazard_build._apply_scores(rows, 1.0)
    for row in rows:
        row.update({"district_name": row["district_code"], "era5_hd40": 0.0, "excluded_perils": {}, "rain_ratio_source": {}})
    inherited = hazard_build.inherit_rows(
        rows, [{"district_code": "n", "district_name": "N", "state_name": "S", "parents": ["p", "q"], "note": "", "effective": ""}]
    )
    assert inherited[0]["cyclone"] == 0.033333
    assert inherited[0]["scores"]["baseline"]["observed"]["cyclone"] == pytest.approx(75.0)  # mean of 50 and 100
    assert inherited[0]["confidence"] == "low"
