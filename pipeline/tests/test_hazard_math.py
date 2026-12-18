"""Delta method and score rules from METHODOLOGY.md §3.2–3.3. No climate files."""

import sys
from pathlib import Path

import numpy as np
import pytest
from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import hazard_math as hm
import hazard_zonal as hz


def test_heat_is_additive_and_floored_at_zero() -> None:
    assert hm.heat_future(40, 50, 30) == 60
    assert hm.heat_future(5, 1, 20) == 0


def test_rain_uses_r50mm_until_the_reference_is_below_a_tenth() -> None:
    value, source = hm.rain_future(2, 3, 1.5, 80, 40)
    assert source == "r50mm"
    assert value == pytest.approx(4)
    value, source = hm.rain_future(2, 9, 0.05, 80, 40)
    assert source == "rx1day"
    assert value == pytest.approx(4)
    assert hm.rain_future(2, 0, 1, 0, 10)[0] == 0


def test_zero_raw_scores_zero_and_a_value_past_the_max_scores_100() -> None:
    baseline = np.array([0.0, 0.0, 10.0, 20.0])
    scores = hm.baseline_scores(baseline)
    assert scores[0] == 0
    assert scores[1] == 0
    assert scores[2] == pytest.approx(75)
    assert scores[3] == pytest.approx(100)
    score, exceeds = hm.future_score(30, baseline)
    assert score == 100
    assert exceeds
    score, exceeds = hm.future_score(0, baseline)
    assert score == 0
    assert not exceeds
    score, exceeds = hm.future_score(20, baseline)
    assert score == 100
    assert not exceeds


def test_one_cell_inside_a_polygon_keeps_that_cells_value() -> None:
    import geopandas as gpd

    polygon = gpd.GeoSeries([box(77.2, 27.2, 77.4, 27.4)], crs="EPSG:4326").to_crs(hz.INDIA_ALBERS).iloc[0]
    weights = hz.cell_weights([polygon], np.array([27.25, 27.75]), np.array([77.25, 77.75]))
    field = np.array([[10.0, 0.0], [0.0, 0.0]])
    value, count = hz.reduce_field(field, *weights[0])
    assert count == 1
    assert value == pytest.approx(10)
    assert hm.confidence_from_cells(count) == "medium"
    assert hm.confidence_from_cells(3) == "high"


def _albers(geometry):
    import geopandas as gpd

    return gpd.GeoSeries([geometry], crs="EPSG:4326").to_crs(hz.INDIA_ALBERS).iloc[0]


def test_nearest_cell_fills_from_the_closest_finite_cell_within_the_limit() -> None:
    lats = np.array([10.0, 11.0])
    lons = np.array([80.0, 81.0])
    field = np.array([[np.nan, 7.0], [np.nan, np.nan]])
    island = _albers(box(80.4, 9.9, 80.5, 10.1))  # no cell centre inside; (10, 81) is ~55 km east
    value, km = hz.nearest_cell(island, field, lats, lons, max_km=111)
    assert value == 7.0
    assert 50 < km < 60
    assert np.isnan(hz.nearest_cell(island, field, lats, lons, max_km=30)[0])
    assert np.isnan(hz.nearest_cell(island, np.full((2, 2), np.nan), lats, lons, max_km=500)[0])


def _random_baseline(rng: np.random.Generator) -> np.ndarray:
    size = int(rng.integers(1, 400))
    values = rng.choice([0.0, 1.0, 1e-9, 5.0, 1e6], size=size) * rng.random(size) * rng.choice([1, 100], size=size)
    values[rng.random(size) < 0.1] = np.nan
    values[rng.random(size) < 0.2] = 0.0
    if size > 3:
        values[: size // 3] = values[0]  # ties
    return values


def test_property_every_score_is_within_0_and_100_or_nan_only_for_nan_input() -> None:
    """METHODOLOGY §3.2: baseline percentile and future ECDF are capped at 100 and floored at 0."""
    rng = np.random.default_rng(20261216)
    for _ in range(500):
        baseline = _random_baseline(rng)
        scores = hm.baseline_scores(baseline)
        finite_input = np.isfinite(baseline)
        assert np.all(np.isnan(scores[~finite_input]))
        if np.isfinite(baseline).any():
            assert np.all((scores[finite_input] >= 0) & (scores[finite_input] <= 100))
        for value in np.concatenate([rng.normal(0, 1e6, 5), [-1.0, 0.0, np.inf, -np.inf, 1e12, np.nan]]):
            score, exceeds = hm.future_score(float(value), baseline)
            if not np.isfinite(value) or not np.isfinite(baseline).any():
                assert np.isnan(score)
                continue
            assert 0 <= score <= 100
            if exceeds:
                assert score == 100
            if value <= 0:
                assert score == 0


def test_unapproved_nulls_are_reported_and_approved_ones_pass() -> None:
    pytest.importorskip("imdlib")
    import hazard_build as hb

    unresolved = {"source": None, "distance_km": None, "limit_km": 27.8}
    filled = {"source": "imd_nearest_cell", "distance_km": 10.0, "limit_km": 27.8}
    fills = {"heat": [None, filled, None], "rain": [unresolved, None, unresolved]}
    codes = ["553", "100", "999"]
    approved = {("553", "rain"): "No reliable rain data: test"}
    assert hb.unapproved_nulls(codes, fills, approved) == [("999", "rain")]
    assert hb.unapproved_nulls(codes, fills, {**approved, ("999", "rain"): "x"}) == []


def test_approved_exclusion_file_lists_only_rain_for_the_four_island_districts() -> None:
    import pandas as pd

    table = pd.read_csv(Path(__file__).resolve().parents[1] / "reference" / "excluded_perils.csv", dtype=str)
    assert sorted(table["district_code"]) == ["553", "602", "603", "632"]
    assert set(table["peril"]) == {"rain"}
    assert table["reason"].str.startswith("No reliable rain data").all()


def test_exposed_only_ranks_among_nonzero_values_and_keeps_zero_at_zero() -> None:
    """METHODOLOGY §3.2 v0.2 (cyclone): rank among districts with a value > 0."""
    values = np.array([0.0, 0.0, 0.0, 0.0, 0.1, 0.1, 0.2, 0.4])
    scores = hm.baseline_scores(values, exposed_only=True)
    assert list(scores[:4]) == [0.0, 0.0, 0.0, 0.0]
    assert scores[4] == pytest.approx(50.0)  # 2 of 4 exposed values ≤ 0.1
    assert scores[6] == pytest.approx(75.0)
    assert scores[7] == pytest.approx(100.0)
    # Over all districts (v0.1, heat and rain) the same value would sit above every zero.
    assert hm.baseline_scores(values)[4] == pytest.approx(75.0)
    assert hm.future_score(0.1, values, exposed_only=True) == (pytest.approx(50.0), False)
    assert hm.future_score(0.0, values, exposed_only=True) == (0.0, False)
    assert hm.future_score(0.5, values, exposed_only=True) == (100.0, True)


def test_methodology_version_and_rag_are_read_from_the_ts_config() -> None:
    from ts_config import methodology_version, rag_bounds

    assert methodology_version() == "v0.11"
    assert rag_bounds() == (40.0, 70.0)
