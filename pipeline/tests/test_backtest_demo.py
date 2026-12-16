"""Tests for the pipeline's demo backtest metrics (METHODOLOGY §12.3–12.4) and synthetic regeneration."""

import hashlib
import importlib.util
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backtest_demo import evaluate, observation_months

ROOT = Path(__file__).resolve().parents[2]
BACKTEST = {"stressThresholdPp": 1.5, "observationWindowStartMonth": 1, "observationWindowEndMonth": 3,
            "districtSegmentExposureShare": 0.05}


def panel(stressed: set[str], codes: list[str], stress_month: str = "2024-06") -> list[dict]:
    rows = []
    for code in codes:
        for month in ("2023-05", "2023-06", "2023-07", "2023-08", "2024-05", "2024-06", "2024-07", "2024-08"):
            rate = 0.04 + (0.02 if code in stressed and month == stress_month else 0.0)
            rows.append({"segment": "NBFC_MSME", "district_code": code, "month": month, "exposure_inr": 100, "dpd30_rate": rate})
    return rows


def test_fixture_matches_testing_md_b_series():
    """TESTING.md §2.1 fixture: 100 districts, 20 stressed, 25 flagged of which 15 stressed."""
    codes = [str(i) for i in range(1, 101)]
    stressed = set(codes[:20])
    flags = {code: date(2024, 5, 9) for code in codes[:15] + codes[20:30]}
    m = evaluate(panel(stressed, codes), flags, date(2024, 4, 1), BACKTEST)
    assert (m["tp"], m["fp"], m["fn"], m["tn"]) == (15, 10, 5, 70)
    assert m["recall"] == pytest.approx(0.75)
    assert m["precision"] == pytest.approx(0.6)
    assert m["lift"] == pytest.approx(0.6 / (5 / 75))
    assert m["median_lead_weeks"] == pytest.approx((date(2024, 6, 1) - date(2024, 5, 9)).days / 7)


def test_lift_na_without_unflagged_stress_and_window():
    codes = ["1", "2"]
    m = evaluate(panel({"1"}, codes), {"1": date(2024, 5, 9), "2": date(2024, 5, 9)}, date(2024, 4, 1), BACKTEST)
    assert m["lift"] is None
    assert observation_months(date(2024, 5, 9), 1, 3) == ["2024-06", "2024-07", "2024-08"]
    assert observation_months(date(2024, 4, 1), 1, 3) == ["2024-05", "2024-06", "2024-07"]


def test_stress_outside_window_is_not_counted():
    m = evaluate(panel({"1"}, ["1"], stress_month="2024-05"), {"1": date(2024, 5, 9)}, date(2024, 4, 1), BACKTEST)
    assert m["tp"] == 0 and m["fp"] == 1


def _load(name):
    spec = importlib.util.spec_from_file_location(name[:-3], ROOT / "pipeline" / name)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_same_seed_regenerates_identical_files(tmp_path):
    """TESTING.md: synthetic generator, same seed → identical checksum (committed files)."""
    portfolio = _load("20_synthetic_portfolio.py")
    portfolio.OUT, portfolio.REPORT = tmp_path, tmp_path / "p.md"
    portfolio.main()
    dpd = _load("21_synthetic_dpd.py")
    dpd.AGGREGATED, dpd.OUT, dpd.REPORT = tmp_path / "aggregated.v0.1.csv", tmp_path / "dpd_history.v0.1.csv", tmp_path / "d.md"
    dpd.main()
    committed = ROOT / "public" / "data" / "synthetic"
    for name in ("loans.v0.1.csv", "policies.v0.1.csv", "aggregated.v0.1.csv", "dpd_history.v0.1.csv", "README.md"):
        digest = lambda p: hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()  # noqa: E731
        assert digest(tmp_path / name) == digest(committed / name), name
