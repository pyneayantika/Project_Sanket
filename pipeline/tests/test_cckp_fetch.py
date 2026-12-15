"""Catalog, crop, and retry rules. No network."""

import sys
from pathlib import Path

import numpy as np
import xarray as xr

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import cckp_fetch as cckp


def test_catalog_is_the_approved_64_files() -> None:
    files = cckp.catalog()
    assert len(files) == 64
    assert sum(item.collection == "era5-x0.25" for item in files) == 1
    assert sum(item.collection == "cmip6-x0.25" for item in files) == 63
    periods = {item.period for item in files}
    assert periods == {"1995-2014", "2020-2039", "2040-2059", "1991-2020"}
    assert all(item.scenario != "ssp585" for item in files)
    era5 = next(item for item in files if item.collection == "era5-x0.25")
    assert era5.period == "1991-2020"
    assert era5.percentile == "mean"
    assert era5.variable == "hd40"


def test_crop_keeps_india_and_rejects_a_tiny_grid() -> None:
    lat = np.arange(-90, 90.1, 0.25)
    lon = np.arange(-180, 180, 0.25)
    data = np.ones((lat.size, lon.size))
    dataset = xr.Dataset({"hd40": (("lat", "lon"), data)}, coords={"lat": lat, "lon": lon})
    cropped = cckp.crop_india(dataset)
    assert float(cropped.lat.min()) >= 6
    assert float(cropped.lat.max()) <= 38
    assert float(cropped.lon.min()) >= 68
    assert float(cropped.lon.max()) <= 98
    tiny = dataset.sel(lat=slice(0, 1), lon=slice(0, 1))
    try:
        cckp.crop_india(tiny)
    except ValueError:
        return
    raise AssertionError("a grid outside India should fail the crop")


def test_metadata_check_names_a_wrong_period() -> None:
    spec = next(item for item in cckp.catalog() if item.variable == "hd40" and item.percentile == "median")
    dataset = xr.Dataset({"climatology-hd40-annual-mean": 1})
    dataset.attrs.update(
        {
            "wb_variable_label": "hd40",
            "wb_period_label": "2080-2099",
            "wb_scenario_label": spec.scenario,
            "wb_percentile_label": spec.percentile,
            "wb_statistic_label": "mean",
        }
    )
    problems = cckp.metadata_problems(dataset, spec)
    assert any("2080-2099" in problem for problem in problems)


def test_three_failures_stop_the_run(tmp_path: Path, monkeypatch) -> None:
    spec = cckp.catalog()[0]

    def boom(url: str, dest: Path) -> int:
        raise OSError("network")

    monkeypatch.setattr(cckp, "_download", boom)
    try:
        cckp.fetch_file(spec, tmp_path, attempts=3)
    except cckp.FetchStopped:
        return
    raise AssertionError("three failures should stop the run")


def test_an_existing_file_is_not_downloaded(tmp_path: Path, monkeypatch) -> None:
    spec = cckp.catalog()[0]
    dest = tmp_path / spec.name
    dest.write_bytes(b"already here")

    def boom(url: str, dest: Path) -> int:
        raise AssertionError("should not download")

    monkeypatch.setattr(cckp, "_download", boom)
    result = cckp.fetch_file(spec, tmp_path)
    assert result["status"] == "skipped"
