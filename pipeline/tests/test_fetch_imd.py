"""The IMD fetch skips cached years and stops after repeated failures. No network."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import importlib

fetch = importlib.import_module("01_fetch_imd")


def test_years_reject_a_range_outside_the_window() -> None:
    args = fetch.parse_args(["--start", "1990", "--end", "1991"])
    with pytest.raises(ValueError):
        fetch.years_from_args(args)


def test_full_window_is_not_the_default() -> None:
    with pytest.raises(SystemExit):
        fetch.parse_args([])


def test_cached_year_is_not_downloaded(tmp_path: Path) -> None:
    calls: list[tuple[str, int]] = []

    def cached(cache_dir: Path, variable: str, year: int) -> bool:
        return variable == "rain" and year == 2020

    def download(cache_dir: Path, variable: str, year: int) -> None:
        calls.append((variable, year))

    done = fetch.fetch_years(
        [2020],
        tmp_path,
        cached=cached,
        download=download,
        max_failures=3,
    )
    assert ("rain", 2020, "cached") in done
    assert calls == [("tmax", 2020)]


def test_stops_after_repeated_failures_and_does_not_request_the_next_year(tmp_path: Path) -> None:
    calls: list[tuple[str, int]] = []

    def cached(cache_dir: Path, variable: str, year: int) -> bool:
        return False

    def download(cache_dir: Path, variable: str, year: int) -> None:
        calls.append((variable, year))
        raise fetch.DownloadError("imd down")

    with pytest.raises(fetch.FetchStopped):
        fetch.fetch_years(
            [2020, 2021, 2022],
            tmp_path,
            variables=("rain",),
            cached=cached,
            download=download,
            max_failures=2,
        )
    assert calls == [("rain", 2020), ("rain", 2021)]


def test_years_accept_2025_and_reject_after_the_last_year() -> None:
    assert fetch.years_from_args(fetch.parse_args(["--year", "2025"])) == [2025]
    args = fetch.parse_args(["--start", "2025", "--end", str(fetch.LAST_YEAR + 1)])
    with pytest.raises(ValueError):
        fetch.years_from_args(args)


def test_an_unpublished_year_is_skipped_not_counted_as_a_failure(tmp_path) -> None:
    from imdlib.util import DataNotAvailableError

    def download(_cache, _variable, year):
        if year == 2026:
            raise DataNotAvailableError("rain 2026 is not published yet: archive ends 2025-12-31")

    done = fetch.fetch_years(
        [2025, 2026],
        tmp_path,
        variables=("rain", "tmax"),
        max_failures=1,
        cached=lambda *_: False,
        download=download,
    )
    assert done == [
        ("rain", 2025, "downloaded"),
        ("tmax", 2025, "downloaded"),
        ("rain", 2026, "not published"),
        ("tmax", 2026, "not published"),
    ]
