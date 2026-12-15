"""District hazard values from IMD and the cropped CCKP climatologies.

IMD 1991–2020 is the baseline. CCKP supplies the model change and the ERA5
cross-check. Districts with no polygon are listed and left empty: the LGD
master file has no parent code, and parents are not guessed. Cyclone is left
out until IBTrACS is fetched.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

import geopandas as gpd
import imdlib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from shapely import make_valid
from shapely.geometry import Point

from boundaries import MASTER_NAME, MASTER_STATE, join_master, normalise_code
from cckp_fetch import catalog, open_cckp
from hazard_math import (
    HORIZONS,
    REFERENCE,
    SCENARIOS,
    baseline_scores,
    confidence_from_cells,
    future_score,
    heat_future,
    rain_future,
)
from hazard_zonal import INDIA_ALBERS, cell_weights, reduce_field

log = logging.getLogger("hazard")

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "pipeline" / "reference" / "lgd_districts_2026-12-16.csv"
POLYGONS = ROOT / "pipeline" / "cache" / "boundaries" / "LGD_Districts.parquet"
IMD_CACHE = ROOT / "pipeline" / "cache"
CCKP_CACHE = ROOT / "pipeline" / "cache" / "cckp"
PUBLIC = ROOT / "public" / "data"
QA = ROOT / "pipeline" / "qa"
EXCLUDED = QA / "polygons_not_in_master.csv"
BASELINE_YEARS = range(1991, 2021)
HOT_DAY = 40.0
VERY_HEAVY = 115.6


def load_districts():
    master = pd.read_csv(MASTER, dtype=str)
    polygons = gpd.read_parquet(POLYGONS)
    matched, missing, _excluded = join_master(master, polygons, "dist_lgd")
    matched = matched.set_crs(polygons.crs)
    matched["geometry"] = matched.geometry.map(lambda geom: make_valid(geom) if geom is not None else geom)
    return master, matched, missing


def annual_exceedance(variable: str, threshold: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    total = None
    lats = lons = None
    years = list(BASELINE_YEARS)
    for year in years:
        log.info("IMD %s %s", variable, year)
        data = imdlib.load(variable, year, year, cache_dir=IMD_CACHE, offline=True, progress=False)
        dataset = data.get_xarray()
        field = dataset[variable]
        valid = field.notnull().any("time")
        count = (field >= threshold).sum("time").where(valid)
        total = count.astype("float64") if total is None else total + count.astype("float64")
        lats = np.asarray(dataset.lat.values, dtype=float)
        lons = np.asarray(dataset.lon.values, dtype=float)
        dataset.close()
    return np.asarray(total / len(years)), lats, lons


def read_cckp(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    dataset = open_cckp(path)
    name = next(item for item in dataset.data_vars if not str(item).endswith("bnds"))
    field = dataset[name]
    if "time" in field.dims:
        field = field.isel(time=0)
    lat = np.asarray(dataset.lat.values, dtype=float)
    lon = np.asarray(dataset.lon.values, dtype=float)
    values = np.asarray(field.values, dtype=float)
    dataset.close()
    return lat, lon, values


def _same_grid(lat_a, lon_a, lat_b, lon_b) -> bool:
    return lat_a.shape == lat_b.shape and lon_a.shape == lon_b.shape and np.allclose(lat_a, lat_b) and np.allclose(lon_a, lon_b)


def zonal(geometries, field: np.ndarray, lats, lons, cache: dict) -> list[tuple[float, int]]:
    key = (round(float(lats[0]), 5), round(float(lats[-1]), 5), len(lats), round(float(lons[0]), 5), len(lons))
    if key not in cache:
        log.info("weights for grid %s", key)
        cache[key] = cell_weights(geometries, lats, lons)
    return [reduce_field(field, index, area) for index, area in cache[key]]


def _round(value: float) -> float | None:
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), 4)


def build() -> dict:
    master, matched, missing = load_districts()
    projected = matched.to_crs(INDIA_ALBERS)
    geometries = list(projected.geometry)
    codes = [str(code) for code in matched["district_code"]]
    weight_cache: dict = {}

    heat_grid, heat_lat, heat_lon = annual_exceedance("tmax", HOT_DAY)
    rain_grid, rain_lat, rain_lon = annual_exceedance("rain", VERY_HEAVY)
    imd_heat = zonal(geometries, heat_grid, heat_lat, heat_lon, weight_cache)
    imd_rain = zonal(geometries, rain_grid, rain_lat, rain_lon, weight_cache)

    model: dict[tuple, list[tuple[float, int]]] = {}
    for spec in catalog():
        lat, lon, field = read_cckp(CCKP_CACHE / spec.name)
        log.info("zonal %s %s %s %s", spec.variable, spec.period, spec.scenario, spec.percentile)
        model[(spec.collection, spec.variable, spec.period, spec.scenario, spec.percentile)] = zonal(
            geometries, field, lat, lon, weight_cache
        )

    rows = []
    for position, code in enumerate(codes):
        row = matched.iloc[position]
        point: Point = row.geometry.representative_point()
        heat_cells = imd_heat[position][1]
        rain_cells = imd_rain[position][1]
        confidence = confidence_from_cells(min(heat_cells, rain_cells))
        era5 = model[("era5-x0.25", "hd40", "1991-2020", "historical", "mean")][position][0]
        rows.append(
            {
                "district_code": code,
                "district_name": row.district_name,
                "state_name": row.state_name,
                "centroid": [round(float(point.x), 5), round(float(point.y), 5)],
                "confidence": confidence,
                "heat_cells": heat_cells,
                "rain_cells": rain_cells,
                "imd_heat": imd_heat[position][0],
                "imd_rain": imd_rain[position][0],
                "era5_hd40": era5,
                "model": {
                    key: model[key][position][0]
                    for key in model
                    if key[0] == "cmip6-x0.25"
                },
            }
        )

    _apply_scores(rows)
    unmatched = [
        {
            "district_code": normalise_code(code),
            "district_name": name,
            "state_name": state,
            "reason": "No polygon in the 2023-12-11 boundary file, and the LGD master has no parent code. No parent was guessed.",
        }
        for state, code, name in missing[[MASTER_STATE, "district_code", MASTER_NAME]].itertuples(index=False)
    ]
    excluded = pd.read_csv(EXCLUDED, dtype=str).to_dict(orient="records") if EXCLUDED.exists() else []
    return {"rows": rows, "unmatched": unmatched, "excluded": excluded, "master_count": len(master), "matched": matched}


def _model(row: dict, variable: str, period: str, scenario: str, percentile: str) -> float:
    return row["model"].get(("cmip6-x0.25", variable, period, scenario, percentile), float("nan"))


def _apply_scores(rows: list[dict]) -> None:
    heat_base = np.array([row["imd_heat"] for row in rows], dtype=float)
    rain_base = np.array([row["imd_rain"] for row in rows], dtype=float)
    heat_scores = baseline_scores(heat_base)
    rain_scores = baseline_scores(rain_base)
    for index, row in enumerate(rows):
        futures = {"heat": {}, "rain": {}}
        sources = {}
        exceeds = {"heat": False, "rain": False}
        scores = {
            "baseline": {"observed": {"heat": _round(heat_scores[index]), "rain": _round(rain_scores[index])}},
            "2030": {},
            "2050": {},
        }
        for horizon, period in HORIZONS.items():
            for scenario, ssp in SCENARIOS.items():
                heat_values = {}
                rain_values = {}
                for percentile in ("median", "p10", "p90"):
                    heat_values[percentile] = heat_future(
                        row["imd_heat"],
                        _model(row, "hd40", period, ssp, percentile),
                        _model(row, "hd40", REFERENCE, "historical", percentile),
                    )
                    rain_value, source = rain_future(
                        row["imd_rain"],
                        _model(row, "r50mm", period, ssp, percentile),
                        _model(row, "r50mm", REFERENCE, "historical", percentile),
                        _model(row, "rx1day", period, ssp, percentile),
                        _model(row, "rx1day", REFERENCE, "historical", percentile),
                    )
                    rain_values[percentile] = rain_value
                    sources[f"{horizon}.{scenario}.{percentile}"] = source
                heat_score, heat_flag = future_score(heat_values["median"], heat_base)
                rain_score, rain_flag = future_score(rain_values["median"], rain_base)
                exceeds["heat"] = exceeds["heat"] or heat_flag
                exceeds["rain"] = exceeds["rain"] or rain_flag
                scores[horizon][scenario] = {"heat": _round(heat_score), "rain": _round(rain_score)}
                futures["heat"][f"{horizon}.{scenario}"] = {key: _round(value) for key, value in heat_values.items()}
                futures["rain"][f"{horizon}.{scenario}"] = {key: _round(value) for key, value in rain_values.items()}
        row["scores"] = scores
        row["futures"] = futures
        row["rain_ratio_source"] = sources
        row["exceeds_baseline"] = exceeds


def write_outputs(result: dict) -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    scores = []
    raw = []
    for row in result["rows"]:
        scores.append(
            {
                "district_code": row["district_code"],
                "district_name": row["district_name"],
                "state_name": row["state_name"],
                "centroid": row["centroid"],
                "scores": row["scores"],
                "raw": {
                    "heat": {"baseline": _round(row["imd_heat"]), "unit": "days/year"},
                    "rain": {"baseline": _round(row["imd_rain"]), "unit": "days/year"},
                },
                "confidence": row["confidence"],
                "inherited_from": None,
                "exceeds_baseline": row["exceeds_baseline"],
            }
        )
        raw.append(
            {
                "district_code": row["district_code"],
                "district_name": row["district_name"],
                "state_name": row["state_name"],
                "confidence": row["confidence"],
                "heat_cells": row["heat_cells"],
                "rain_cells": row["rain_cells"],
                "inherited_from": None,
                "heat": {
                    "imd_1991_2020": _round(row["imd_heat"]),
                    "era5_hd40_1991_2020": _round(row["era5_hd40"]),
                    "cckp_hd40": _cckp_block(row, "hd40"),
                    "future": row["futures"]["heat"],
                },
                "rain": {
                    "imd_1991_2020": _round(row["imd_rain"]),
                    "cckp_r50mm": _cckp_block(row, "r50mm"),
                    "cckp_rx1day": _cckp_block(row, "rx1day"),
                    "future": row["futures"]["rain"],
                    "ratio_source": row["rain_ratio_source"],
                },
            }
        )
    for item in result["unmatched"]:
        empty = {
            "district_code": item["district_code"],
            "district_name": item["district_name"],
            "state_name": item["state_name"],
            "centroid": None,
            "scores": None,
            "raw": None,
            "confidence": "low",
            "inherited_from": None,
            "missing_reason": item["reason"],
        }
        scores.append(empty)
        raw.append({**item, "confidence": "low", "inherited_from": None, "heat": None, "rain": None})
    scores.sort(key=lambda item: item["district_code"])
    raw.sort(key=lambda item: item["district_code"])
    (PUBLIC / "hazard_scores.v0.1.json").write_text(
        json.dumps(
            {
                "methodology_version": "v0.1",
                "perils_included": ["heat", "rain"],
                "perils_omitted": ["cyclone"],
                "districts": scores,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (PUBLIC / "hazard_raw.v0.1.json").write_text(
        json.dumps({"methodology_version": "v0.1", "districts": raw}, indent=2) + "\n",
        encoding="utf-8",
    )
    _write_report(result)


def _cckp_block(row: dict, variable: str) -> dict:
    block: dict = {}
    for period in (REFERENCE, "2020-2039", "2040-2059"):
        scenarios = ("historical",) if period == REFERENCE else tuple(SCENARIOS.values())
        for scenario in scenarios:
            for percentile in ("median", "p10", "p90"):
                block[f"{period}.{scenario}.{percentile}"] = _round(_model(row, variable, period, scenario, percentile))
    return block


def _write_report(result: dict) -> None:
    rows = result["rows"]
    heat = np.array([row["imd_heat"] for row in rows], dtype=float)
    era5 = np.array([row["era5_hd40"] for row in rows], dtype=float)
    both = np.isfinite(heat) & np.isfinite(era5)
    correlation = float(np.corrcoef(heat[both], era5[both])[0, 1]) if both.sum() > 2 else float("nan")
    order = np.argsort(-np.abs(era5 - heat))
    top = []
    for index in order:
        if not both[index]:
            continue
        top.append(rows[int(index)])
        if len(top) == 20:
            break
    hothouse = np.array([row["scores"]["2050"]["hothouse"]["heat"] for row in rows], dtype=float)
    orderly = np.array([row["scores"]["2050"]["orderly"]["heat"] for row in rows], dtype=float)
    comparable = np.isfinite(hothouse) & np.isfinite(orderly)
    share = float(np.mean(hothouse[comparable] >= orderly[comparable])) if comparable.any() else float("nan")
    null_heat = int(np.sum(~np.isfinite(heat)))
    null_rain = int(np.sum(~np.isfinite([row["imd_rain"] for row in rows])))
    rx_fallback = sum(
        1
        for row in rows
        for source in row["rain_ratio_source"].values()
        if source == "rx1day"
    )
    _maps(result["matched"], rows)
    _histograms(rows)
    lines = [
        "# Hazard QA report",
        "",
        "Baseline is IMD 1991–2020. Future values use the CCKP median change from 1995–2014. p10 and p90 are in `hazard_raw.v0.1.json` and are not the published score.",
        "",
        "## Counts",
        "",
        f"- LGD master districts: {result['master_count']}",
        f"- Districts with a polygon and a value: {len(rows)}",
        f"- Inherited from a parent: 0. The master file has no parent code, so none was guessed.",
        f"- Master districts with no polygon: {len(result['unmatched'])}",
        f"- Polygon rows excluded (code not on the master list): {len(result['excluded'])}",
        f"- Null IMD heat among matched districts: {null_heat}",
        f"- Null IMD rain among matched districts: {null_rain}",
        f"- Rain ratios that used rx1day because r50mm reference was below 0.1 day: {rx_fallback}",
        "- Cyclone: not computed. IBTrACS has not been fetched, so the coastal and inland spot-check cannot be run.",
        "",
        "## Sanity checks (TESTING.md §6)",
        "",
        f"- Scores in 0–100 for matched districts: {_scores_in_range(rows)}",
        f"- 2050 hothouse heat ≥ 2050 orderly heat: {share:.1%} of {int(comparable.sum())} districts. Pass is ≥ 90%.",
        f"- District count versus the master list: {len(rows)} valued of {result['master_count']} ({len(rows) / result['master_count']:.1%}). The ±2% check needs the 19 unmatched districts to have a parent.",
        "- Cyclone spot-check: not run.",
        "",
        "## ERA5 hd40 (1991–2020) versus IMD hot days",
        "",
        f"Pearson correlation across {int(both.sum())} districts: **{correlation:.3f}**.",
        "",
        "Largest absolute differences (ERA5 minus IMD), days/year:",
        "",
        "| District | State | IMD | ERA5 | ERA5 − IMD |",
        "|---|---|---:|---:|---:|",
    ]
    for row in top:
        diff = row["era5_hd40"] - row["imd_heat"]
        lines.append(
            f"| {row['district_name']} | {row['state_name']} | {row['imd_heat']:.2f} | {row['era5_hd40']:.2f} | {diff:.2f} |"
        )
    lines.extend(["", "## Districts with no polygon", ""])
    for item in result["unmatched"]:
        lines.append(f"- {item['district_code']} {item['district_name']}, {item['state_name']}")
    lines.extend(["", "## Polygons not on the master list", ""])
    for item in result["excluded"]:
        lines.append(f"- {item.get('polygon_code')} {item.get('dtname')}, {item.get('stname')}")
    lines.extend(
        [
            "",
            "## Figures",
            "",
            "![Heat scores](hazard_heat_scores.png)",
            "",
            "![Rain scores](hazard_rain_scores.png)",
            "",
            "![Histograms](hazard_histograms.png)",
            "",
        ]
    )
    (QA / "report.md").write_text("\n".join(lines), encoding="utf-8")
    log.info("correlation %.3f; hothouse>=orderly %.1f%%", correlation, 100 * share)


def _scores_in_range(rows: list[dict]) -> str:
    bad = 0
    total = 0
    for row in rows:
        for horizon in row["scores"].values():
            for perils in horizon.values():
                for value in perils.values():
                    total += 1
                    if value is None or not 0 <= value <= 100:
                        bad += 1
    return "pass" if bad == 0 else f"fail ({bad} of {total})"


def _maps(matched: gpd.GeoDataFrame, rows: list[dict]) -> None:
    frame = matched.copy()
    by_code = {row["district_code"]: row for row in rows}
    panels = [("baseline", "observed", "Baseline")]
    for horizon in ("2030", "2050"):
        for scenario in SCENARIOS:
            panels.append((horizon, scenario, f"{horizon} {scenario}"))
    for peril, filename in (("heat", "hazard_heat_scores.png"), ("rain", "hazard_rain_scores.png")):
        figure, axes = plt.subplots(3, 3, figsize=(12, 12))
        for axis, (horizon, scenario, title) in zip(axes.ravel(), panels):
            frame[peril] = [
                by_code[str(code)]["scores"][horizon][scenario][peril] for code in frame["district_code"]
            ]
            frame.plot(column=peril, ax=axis, cmap="YlOrRd", vmin=0, vmax=100, linewidth=0, legend=False)
            axis.set_title(title)
            axis.set_axis_off()
        for axis in axes.ravel()[len(panels) :]:
            axis.set_axis_off()
        figure.suptitle(f"{peril} score (0–100)")
        figure.tight_layout()
        figure.savefig(QA / filename, dpi=110)
        plt.close(figure)


def _histograms(rows: list[dict]) -> None:
    figure, axes = plt.subplots(2, 2, figsize=(9, 7))
    specs = (
        (axes[0, 0], "heat", "baseline", "observed", "Heat baseline"),
        (axes[0, 1], "heat", "2050", "hothouse", "Heat 2050 hothouse"),
        (axes[1, 0], "rain", "baseline", "observed", "Rain baseline"),
        (axes[1, 1], "rain", "2050", "hothouse", "Rain 2050 hothouse"),
    )
    for axis, peril, horizon, scenario, title in specs:
        values = [
            row["scores"][horizon][scenario][peril]
            for row in rows
            if row["scores"][horizon][scenario][peril] is not None
        ]
        axis.hist(values, bins=20, range=(0, 100), color="#c45c26")
        axis.set_title(title)
        axis.set_xlabel("score")
    figure.tight_layout()
    figure.savefig(QA / "hazard_histograms.png", dpi=110)
    plt.close(figure)
