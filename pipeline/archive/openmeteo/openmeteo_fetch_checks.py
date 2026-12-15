"""Quota math and batching. No network."""

import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import openmeteo_fetch as om


def test_weight_matches_the_published_examples() -> None:
    assert om.location_weight(5, 1, 7) == 1
    assert om.location_weight(10, 1, 28) == 2
    assert om.location_weight(1, 1, 28) == 1
    assert om.location_weight(10, 2, 7) == 2
    assert om.location_weight(10, 2, 28) == 4


def test_historical_window_stays_at_one_call_per_location() -> None:
    window = om.max_days_at_unit_weight(2, 1)
    assert window == 70
    assert om.location_weight(2, 1, window) == 1


def test_climate_window_with_all_models_pays_the_minimum_weight() -> None:
    window = om.max_days_at_unit_weight(2, 7)
    assert window == 14
    # Seven models make V=14, so even one day costs 1.4. Fourteen days costs the same.
    assert om.location_weight(2, 7, 1) == 1.4
    assert om.location_weight(2, 7, window) == 1.4


def test_chunks_cover_the_range_without_gaps() -> None:
    chunks = om.date_chunks(date(1991, 1, 1), date(1991, 3, 11), 70)
    assert chunks == [(date(1991, 1, 1), date(1991, 3, 11))]
    longer = om.date_chunks(date(1991, 1, 1), date(1991, 3, 20), 70)
    assert longer[0][1] == date(1991, 3, 11)
    assert longer[1] == (date(1991, 3, 12), date(1991, 3, 20))


def test_limit_keeps_every_point_of_the_first_districts() -> None:
    points = om.load_points(om.SAMPLE_POINTS, 5)
    codes = []
    for point in points:
        if point["district_code"] not in codes:
            codes.append(point["district_code"])
    assert codes == ["603", "632", "602", "745", "744"]
    assert len(points) == 16
    assert len(om.batches(points, 50)) == 1
