"""Event windows (ROADMAP 1.8): daily district series, monthly hot days, acute rule (METHODOLOGY §12.2)."""

import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import events as ev
from ts_config import event_thresholds


def test_thresholds_are_read_from_the_ts_config():
    t = event_thresholds()
    assert (t.hot_day_c, t.heat_amber_c, t.heat_red_c) == (40.0, 42.0, 45.0)
    assert (t.rain_amber_mm, t.rain_red_mm) == (115.6, 204.5)
    assert (t.acute_min_days, t.acute_window_days) == ({"heat": 3, "rain": 1}, 14)


def test_district_series_is_area_weighted_per_day_skips_nan_and_fills():
    # 2 days on a 1×3 grid.
    daily = np.array([[[10.0, 20.0, np.nan]], [[30.0, np.nan, np.nan]]])
    weights = [
        (np.array([0, 1]), np.array([1.0, 3.0])),  # both cells, weighted 1:3
        (np.array([2]), np.array([1.0])),  # only a NaN cell → fill from cell 0
        (np.array([2]), np.array([1.0])),  # NaN cell, no fill → null
    ]
    out = ev.district_series(daily, weights, [None, 0, None])
    assert out[0, 0] == pytest.approx(17.5)
    assert out[1, 0] == pytest.approx(30.0)  # NaN cell dropped that day
    assert list(out[:, 1]) == [10.0, 30.0]
    assert np.isnan(out[:, 2]).all()


def test_inherit_series_is_the_parent_mean_and_keeps_nan():
    columns = {"a": np.array([1.0, np.nan]), "b": np.array([3.0, 5.0])}
    result = ev.inherit_series(columns, ["a", "b"])
    assert result[0] == 2.0 and np.isnan(result[1])


def test_monthly_exceedance_counts_days_at_or_above_threshold_per_cell():
    dates = [date(2024, 1, 30), date(2024, 1, 31), date(2024, 2, 1)]
    daily = np.array([[[40.0, np.nan]], [[39.9, np.nan]], [[41.0, np.nan]]])
    counts = ev.monthly_exceedance(daily, dates, 40.0)
    assert counts[1][0, 0] == 1 and counts[2][0, 0] == 1
    assert np.isnan(counts[1][0, 1])  # no data → NaN, never 0
    assert 3 not in counts


def test_acute_flag_needs_min_days_in_the_rolling_window_and_uses_no_future_data():
    start = date(2024, 4, 1)
    dates = [start + timedelta(days=i) for i in range(30)]
    series = np.zeros((30, 3))
    series[[2, 8, 15], 0] = 43  # 3 hits within 14 days (days 2..15) → flag on day 15
    series[[0, 14, 28], 1] = 43  # never 3 within 14 days → no flag
    series[[5, 6, 7], 2] = 43
    flags = ev.acute_flag_dates(series, dates, 42.0, 3, 14)
    assert flags == [dates[15], None, dates[7]]
    # Point in time: truncating the data after the flag date does not change the flag.
    assert ev.acute_flag_dates(series[:16], dates[:16], 42.0, 3, 14)[0] == dates[15]
    assert ev.acute_flag_dates(series[:15], dates[:15], 42.0, 3, 14)[0] is None


def test_one_day_rule_for_rain_flags_on_the_first_extreme_day():
    """v0.3 (ADR-029): rain n_days = 1, so a single day ≥ Amber flags on that day."""
    start = date(2023, 12, 1)
    dates = [start + timedelta(days=i) for i in range(10)]
    series = np.zeros((10, 2))
    series[3, 0] = 180.8
    series[:, 1] = 115.5  # never reaches Amber
    t = event_thresholds()
    flags = ev.acute_flag_dates(series, dates, t.rain_amber_mm, t.acute_min_days["rain"], t.acute_window_days)
    assert flags == [dates[3], None]
    # The heat rule (3 days) would not flag the same single day.
    assert ev.acute_flag_dates(series, dates, t.rain_amber_mm, t.acute_min_days["heat"], t.acute_window_days)[0] is None
