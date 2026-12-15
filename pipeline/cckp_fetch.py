"""Download World Bank CCKP climatologies and crop them to India.

The 64 files are the annual-mean ensemble products named in PROMPT.md P1.3.
A file already stored under pipeline/cache/cckp/ is skipped. Each download is
tried at most three times; the run then stops. After a file opens, it is
cropped to 6°N–38°N, 68°E–98°E and the global original is deleted. If the
crop fails, the global file is kept.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import requests
import xarray as xr

log = logging.getLogger("cckp")

BASE_URL = "https://wbg-cckp.s3.us-west-2.amazonaws.com/"
CITATION = "World Bank, Climate Change Knowledge Portal (2025), accessed {access_date}"
ERA5_CITATION = (
    "World Bank, Climate Change Knowledge Portal (2025), accessed {access_date}. "
    "ERA5 via Copernicus Climate Data Store."
)
# Covers the mainland, Lakshadweep, and the Andaman and Nicobar Islands.
INDIA_LAT = (6.0, 38.0)
INDIA_LON = (68.0, 98.0)
MAX_ATTEMPTS = 3
ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT / "pipeline" / "cache" / "cckp"
MANIFEST = ROOT / "public" / "data" / "manifest.json"
QA_DIR = ROOT / "pipeline" / "qa"


class FetchStopped(RuntimeError):
    """Raised when one file has failed three times."""

    def __init__(self, message: str, done: list[dict] | None = None) -> None:
        super().__init__(message)
        self.done = done or []


@dataclass(frozen=True)
class CckpFile:
    key: str
    variable: str
    scenario: str
    period: str
    percentile: str
    collection: str

    @property
    def name(self) -> str:
        return self.key.rsplit("/", 1)[-1]

    @property
    def url(self) -> str:
        return BASE_URL + self.key

    @property
    def statistic(self) -> str:
        return "mean"


def _cmip6(variable: str, dataset: str, scenario: str, percentile: str, period: str) -> CckpFile:
    name = (
        f"climatology-{variable}-annual-mean_cmip6-x0.25_{dataset}"
        f"_climatology_{percentile}_{period}.nc"
    )
    return CckpFile(
        key=f"data/cmip6-x0.25/{variable}/{dataset}/{name}",
        variable=variable,
        scenario=scenario,
        period=period,
        percentile=percentile,
        collection="cmip6-x0.25",
    )


def catalog() -> list[CckpFile]:
    """The approved 64-file list. No other periods or SSPs."""
    files: list[CckpFile] = []
    for variable in ("hd40", "r50mm", "rx1day"):
        for percentile in ("median", "p10", "p90"):
            files.append(
                _cmip6(variable, "ensemble-all-historical", "historical", percentile, "1995-2014")
            )
        for scenario in ("ssp126", "ssp245", "ssp370"):
            for period in ("2020-2039", "2040-2059"):
                for percentile in ("median", "p10", "p90"):
                    files.append(
                        _cmip6(
                            variable,
                            f"ensemble-all-{scenario}",
                            scenario,
                            percentile,
                            period,
                        )
                    )
    era5_name = (
        "climatology-hd40-annual-mean_era5-x0.25_era5-x0.25-historical"
        "_climatology_mean_1991-2020.nc"
    )
    files.append(
        CckpFile(
            key=f"data/era5-x0.25/hd40/era5-x0.25-historical/{era5_name}",
            variable="hd40",
            scenario="historical",
            period="1991-2020",
            percentile="mean",
            collection="era5-x0.25",
        )
    )
    return files


def open_cckp(path: Path) -> xr.Dataset:
    """Open NetCDF4 (CMIP6 hd40) or classic NetCDF (ERA5 and the rain indices)."""
    errors: list[Exception] = []
    for engine in ("h5netcdf", "scipy"):
        try:
            return xr.open_dataset(path, engine=engine)
        except Exception as exc:
            errors.append(exc)
    raise OSError(f"Could not open {path.name}: {errors[-1]}") from errors[-1]


def crop_india(dataset: xr.Dataset) -> xr.Dataset:
    lat_name = "lat" if "lat" in dataset.coords else "latitude"
    lon_name = "lon" if "lon" in dataset.coords else "longitude"
    lat = dataset[lat_name]
    lon = dataset[lon_name]
    lat_slice = slice(*INDIA_LAT) if float(lat[0]) < float(lat[-1]) else slice(*reversed(INDIA_LAT))
    lon_slice = slice(*INDIA_LON) if float(lon[0]) < float(lon[-1]) else slice(*reversed(INDIA_LON))
    cropped = dataset.sel({lat_name: lat_slice, lon_name: lon_slice})
    if int(cropped.sizes.get(lat_name, 0)) < 10 or int(cropped.sizes.get(lon_name, 0)) < 10:
        raise ValueError(f"India crop is too small: {dict(cropped.sizes)}")
    return cropped


def metadata_problems(dataset: xr.Dataset, spec: CckpFile) -> list[str]:
    expected = {
        "wb_variable_label": spec.variable,
        "wb_period_label": spec.period,
        "wb_scenario_label": spec.scenario,
        "wb_percentile_label": spec.percentile,
        "wb_statistic_label": spec.statistic,
    }
    problems = []
    for key, want in expected.items():
        got = str(dataset.attrs.get(key, ""))
        if got != want:
            problems.append(f"{key}: expected {want}, file has {got or 'nothing'}")
    if not any(spec.variable in name for name in dataset.data_vars):
        problems.append(f"no data variable contains {spec.variable}")
    return problems


def _download(url: str, dest: Path) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with requests.get(url, stream=True, timeout=180) as response:
        response.raise_for_status()
        expected = response.headers.get("Content-Length")
        with dest.open("wb") as handle:
            for chunk in response.iter_content(chunk_size=1024 * 256):
                if chunk:
                    handle.write(chunk)
    size = dest.stat().st_size
    if expected is not None and size != int(expected):
        raise OSError(f"downloaded {size} bytes, Content-Length was {expected}")
    if size < 1000:
        raise OSError(f"downloaded file is only {size} bytes")
    return size


def _save(dataset: xr.Dataset, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    temporary = dest.with_suffix(".writing")
    if temporary.exists():
        temporary.unlink()
    # Classic NetCDF has no compression. NetCDF4 keeps the cropped grid small.
    try:
        dataset.to_netcdf(temporary, engine="h5netcdf")
    except Exception:
        if temporary.exists():
            temporary.unlink()
        dataset.to_netcdf(temporary, engine="scipy")
    temporary.replace(dest)


def fetch_file(spec: CckpFile, cache_dir: Path, *, attempts: int = MAX_ATTEMPTS) -> dict:
    dest = cache_dir / spec.name
    if dest.exists() and dest.stat().st_size > 0:
        log.info("skip %s", spec.name)
        return {"status": "skipped", "file": spec, "path": dest, "problems": []}
    part = cache_dir / f"{spec.name}.download"
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            log.info("download %s (%s/%s)", spec.name, attempt, attempts)
            before = _download(spec.url, part)
            dataset = open_cckp(part)
            try:
                problems = metadata_problems(dataset, spec)
                try:
                    cropped = crop_india(dataset)
                    _save(cropped, dest)
                    cropped.close()
                    part.unlink(missing_ok=True)
                    status = "cropped"
                except Exception as exc:
                    log.error("crop failed for %s: %s", spec.name, exc)
                    part.replace(dest)
                    problems = [*problems, f"crop failed: {exc}"]
                    status = "crop_failed"
            finally:
                dataset.close()
            after = dest.stat().st_size
            log.info("%s %s before=%s after=%s", status, spec.name, before, after)
            return {
                "status": status,
                "file": spec,
                "path": dest,
                "bytes_before": before,
                "bytes_after": after,
                "problems": problems,
            }
        except Exception as exc:
            last_error = exc
            log.error("failed %s (%s/%s): %s", spec.name, attempt, attempts, exc)
            if part.exists():
                part.unlink()
    raise FetchStopped(f"Stopped after {attempts} failures on {spec.name}: {last_error}")


def fetch_all(specs: list[CckpFile], cache_dir: Path) -> list[dict]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    done: list[dict] = []
    for spec in specs:
        try:
            done.append(fetch_file(spec, cache_dir))
        except FetchStopped as exc:
            raise FetchStopped(str(exc), done) from exc
    return done


def record_manifest(results: list[dict], manifest_path: Path, access: date) -> None:
    payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    collections = {result["file"].collection for result in results}
    drop = {f"cckp-{collection}" for collection in collections}
    sources = [item for item in payload.get("sources", []) if item.get("id") not in drop]
    by_collection: dict[str, list[dict]] = {}
    for result in results:
        spec: CckpFile = result["file"]
        path: Path = result["path"]
        citation = ERA5_CITATION if spec.collection == "era5-x0.25" else CITATION
        by_collection.setdefault(spec.collection, []).append(
            {
                "file": spec.name,
                "url": spec.url,
                "bytes_before_crop": result.get("bytes_before"),
                "bytes_after_crop": path.stat().st_size,
                "access_date": access.isoformat(),
                "citation": citation.format(access_date=access.isoformat()),
                "variable": spec.variable,
                "period": spec.period,
                "scenario": spec.scenario,
                "percentile": spec.percentile,
                "statistic": spec.statistic,
                "status": result["status"],
                "problems": result["problems"],
            }
        )
    for collection, files in by_collection.items():
        citation = ERA5_CITATION if collection == "era5-x0.25" else CITATION
        sources.append(
            {
                "id": f"cckp-{collection}",
                "role": (
                    "ERA5 hd40 climatology 1991-2020, baseline cross-check"
                    if collection == "era5-x0.25"
                    else "CMIP6 0.25 degree climatologies for future heat and rain"
                ),
                "bucket": "s3://wbg-cckp",
                "access_date": access.isoformat(),
                "citation": citation.format(access_date=access.isoformat()),
                "licence": "World Bank open data. CMIP6 model output is CC BY-SA 4.0.",
                "cropped_to": "6N-38N, 68E-98E",
                "files": files,
            }
        )
    payload["sources"] = sources
    manifest_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def save_hd40_compare(cache_dir: Path, qa_dir: Path) -> Path:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    historical = next(
        item
        for item in catalog()
        if item.variable == "hd40"
        and item.period == "1995-2014"
        and item.percentile == "median"
        and item.scenario == "historical"
    )
    future = next(
        item
        for item in catalog()
        if item.variable == "hd40"
        and item.period == "2040-2059"
        and item.percentile == "median"
        and item.scenario == "ssp370"
    )
    opened = []
    panels = []
    for spec, title in (
        (historical, "hd40 median, 1995–2014 historical"),
        (future, "hd40 median, 2040–2059 SSP3-7.0"),
    ):
        dataset = open_cckp(cache_dir / spec.name)
        opened.append(dataset)
        name = next(data_name for data_name in dataset.data_vars if "hd40" in data_name)
        field = dataset[name].isel(time=0) if "time" in dataset[name].dims else dataset[name]
        panels.append((title, field))
    qa_dir.mkdir(parents=True, exist_ok=True)
    out = qa_dir / "cckp_hd40_1995-2014_vs_2040-2059_ssp370.png"
    figure, axes = plt.subplots(1, 2, figsize=(11, 6), sharex=True, sharey=True)
    high = max(float(field.max()) for _, field in panels)
    for axis, (title, field) in zip(axes, panels):
        mesh = axis.pcolormesh(field.lon, field.lat, field.values, shading="auto", vmin=0, vmax=high)
        axis.set_title(title)
        axis.set_aspect("equal", adjustable="box")
        axis.set_xlabel("Longitude")
        figure.colorbar(mesh, ax=axis, label="days")
    axes[0].set_ylabel("Latitude")
    figure.suptitle("CCKP CMIP6 hd40 over India")
    figure.tight_layout()
    figure.savefig(out, dpi=120)
    plt.close(figure)
    for dataset in opened:
        dataset.close()
    return out
