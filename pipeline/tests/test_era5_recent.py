"""ERA5 provisional fetch (DATA.md §2.7). No network: a fake transport and clock."""

import gzip
import importlib
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

era5 = importlib.import_module("06_fetch_era5_recent")
D = era5.District
START, END = date(2026, 1, 1), date(2026, 1, 28)  # 28 days = 2 units per location


def fake_payload(params):
    lats = params["latitude"].split(",")
    days = [
        (date.fromisoformat(params["start_date"]) + timedelta(days=i)).isoformat()
        for i in range((date.fromisoformat(params["end_date"]) - date.fromisoformat(params["start_date"])).days + 1)
    ]
    items = [
        {"latitude": float(lat), "longitude": 80.0, "daily": {"time": days, "temperature_2m_max": [30.0] * len(days), "precipitation_sum": [1.5] * len(days)}}
        for lat in lats
    ]
    return items[0] if len(items) == 1 else items


class Clock:
    def __init__(self):
        self.t = datetime(2026, 12, 26, 9, 0, tzinfo=timezone.utc)

    def __call__(self):
        return self.t

    def sleep(self, seconds):
        self.t += timedelta(seconds=seconds)


def districts(n):
    return [D(f"{i:03d}", 20.0 + i / 100, 80.0) for i in range(1, n + 1)]


def test_call_units_follow_open_meteo_weights() -> None:
    assert era5.units_for(1, 14) == 1
    assert era5.units_for(1, 7) == 1  # at least one unit
    assert era5.units_for(20, 355) == pytest.approx(20 * 355 / 14)
    assert era5.units_for(1, 14, variables=20) == 2
    with pytest.raises(ValueError):
        era5.units_for(0, 14)


def test_default_end_leaves_the_era5_lag() -> None:
    assert era5.default_end(date(2026, 12, 26)) == date(2026, 12, 20)


def test_every_record_is_labelled_provisional_and_checked_for_the_full_window() -> None:
    group = districts(2)
    records = era5.parse_response(fake_payload(era5.request_params(group, START, END)), group, START, END)
    assert set(records) == {"001", "002"}
    assert all(r["status"] == "reanalysis, provisional" and r["model"] == "era5" for r in records.values())
    short = fake_payload(era5.request_params(group, START, END - timedelta(days=1)))
    with pytest.raises(ValueError):
        era5.parse_response(short, group, START, END)


def test_a_single_location_response_is_an_object_not_a_list() -> None:
    group = districts(1)
    records = era5.parse_response(fake_payload(era5.request_params(group, START, END)), group, START, END)
    assert list(records) == ["001"]


def test_fetch_stops_at_the_daily_budget_and_the_next_day_resumes(tmp_path) -> None:
    clock = Clock()
    calls = []

    def get(params):
        calls.append(params)
        return fake_payload(params)

    ds = districts(50)  # batches of 20, 20, 10 at 2 units each: 40, 40, 20
    first = era5.fetch(ds, START, END, tmp_path, budget=85, get=get, sleep=clock.sleep, now=clock)
    assert first == {"fetched": 40, "remaining": 10, "units_today": 80, "stopped_for_budget": True}
    assert json.loads((tmp_path / "ledger.json").read_text())["2026-12-26"] == 80

    clock.t += timedelta(days=1)
    second = era5.fetch(ds, START, END, tmp_path, budget=85, get=get, sleep=clock.sleep, now=clock)
    assert second["fetched"] == 10 and second["remaining"] == 0 and second["units_today"] == 20
    assert len(calls) == 3  # nothing cached is asked for again


def test_fetch_waits_rather_than_pass_the_minute_cap(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(era5, "MINUTE_CAP", 100)
    clock = Clock()
    waits = []

    def sleep(seconds):
        waits.append(seconds)
        clock.sleep(seconds)

    # 20 locations × 28 days = 40 units a batch; 90% of a 100 cap allows two batches a minute.
    era5.fetch(districts(60), START, END, tmp_path, budget=1000, get=fake_payload, sleep=sleep, now=clock)
    assert waits and all(w > 0 for w in waits)


def test_repeated_failures_stop_the_run(tmp_path) -> None:
    def broken(_params):
        raise ValueError("bad payload")

    with pytest.raises(RuntimeError):
        era5.fetch(districts(80), START, END, tmp_path, get=broken, sleep=lambda _s: None, now=Clock())


def test_table_has_one_labelled_row_per_district_day(tmp_path) -> None:
    ds = districts(3)
    era5.fetch(ds, START, END, tmp_path, get=fake_payload, sleep=lambda _s: None, now=Clock())
    out = tmp_path / "table.csv.gz"
    assert era5.write_table(ds, START, END, tmp_path, out) == 3 * 28
    with gzip.open(out, "rt", encoding="utf-8") as handle:
        header, first = handle.readline().strip(), handle.readline().strip()
    assert header == "district_code,date,tmax_c,precip_mm,source,status"
    assert first == '001,2026-01-01,30.0,1.5,ERA5,"reanalysis, provisional"'


def test_centroids_come_from_the_published_scores_as_lat_lon() -> None:
    ds = era5.load_districts()
    assert len(ds) > 700
    assert all(5 < d.lat < 38 and 67 < d.lon < 98 for d in ds)  # India, so not swapped
