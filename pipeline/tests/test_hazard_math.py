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
