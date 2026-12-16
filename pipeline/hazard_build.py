"""District hazard values from IMD and the cropped CCKP climatologies.

IMD 1991–2020 is the baseline. CCKP supplies the model change and the ERA5
cross-check. Boundaries are reconciled with `pipeline/reference/district_crosswalk.csv`
(`crosswalk.py`, DATA.md §1.2, ADR-025): abolished districts are dissolved into their
parent, new districts inherit their parent's values, polygons not on the LGD master
are valued but flagged, and code-0 polygons stay on the map only. Cyclone (task 1.6)
is the IBTrACS index at each published centroid (`ibtracs.py`, the same code and
points as `04_fetch_ibtracs.py`), scored by §3.2; future = baseline × A-08.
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
from shapely.geometry import Point

from cckp_fetch import catalog, open_cckp
from crosswalk import CROSSWALK, inherit, reconcile
import ibtracs as ib
from ts_config import cyclone_config, methodology_version, rag_bounds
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
from hazard_zonal import INDIA_ALBERS, cell_weights, nearest_cell, reduce_field

log = logging.getLogger("hazard")

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "pipeline" / "reference" / "lgd_districts_2026-12-16.csv"
POLYGONS = ROOT / "pipeline" / "cache" / "boundaries" / "LGD_Districts.parquet"
IMD_CACHE = ROOT / "pipeline" / "cache"
CCKP_CACHE = ROOT / "pipeline" / "cache" / "cckp"
PUBLIC = ROOT / "public" / "data"
QA = ROOT / "pipeline" / "qa"
EXCLUDED_PERILS = ROOT / "pipeline" / "reference" / "excluded_perils.csv"
BASELINE_YEARS = range(1991, 2021)
HOT_DAY = 40.0
VERY_HEAVY = 115.6
KM_PER_DEGREE = 111.0
IBTRACS_CSV = ROOT / "pipeline" / "cache" / "ibtracs" / "ibtracs.NI.list.v04r01.csv"
CYCLONE_FILE = PUBLIC / "cyclone_index.v0.1.json"
CYCLONE_UNIT = "intensity-weighted tracks/year"
PERILS = ("heat", "rain", "cyclone")
METHODOLOGY_VERSION = methodology_version()
RAG_AMBER, RAG_RED = rag_bounds()  # src/config/thresholds.ts RAG (amberMin, redAbove)


def load_districts():
    master = pd.read_csv(MASTER, dtype=str)
    polygons = gpd.read_parquet(POLYGONS)
    return reconcile(master, polygons, "dist_lgd", CROSSWALK)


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


def _round6(value: float) -> float | None:
    """Cyclone index keeps 6 decimals, as in `cyclone_index.v0.1.json`."""
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), 6)


def _round(value: float) -> float | None:
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), 4)


def build() -> dict:
    reconciled = load_districts()
    matched = reconciled.analysis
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

    era5_heat = [value for value, _cells in model[("era5-x0.25", "hd40", "1991-2020", "historical", "mean")]]
    heat_fill = fill_missing("heat", geometries, imd_heat, heat_grid, heat_lat, heat_lon, era5_heat)
    rain_fill = fill_missing("rain", geometries, imd_rain, rain_grid, rain_lat, rain_lon, None)

    exclusions = load_exclusions()
    unapproved = unapproved_nulls(codes, {"heat": heat_fill, "rain": rain_fill}, exclusions)
    if unapproved:
        raise ValueError(
            f"Null hazard values without an approved exclusion in {EXCLUDED_PERILS.name}: {unapproved}. "
            "Add a row with a reason after product-owner approval, or fix the data."
        )

    rows = []
    for position, code in enumerate(codes):
        row = matched.iloc[position]
        point: Point = row.geometry.representative_point()
        heat_cells = imd_heat[position][1]
        rain_cells = imd_rain[position][1]
        fills = {"heat": heat_fill[position], "rain": rain_fill[position]}
        confidence = confidence_from_cells(min(heat_cells, rain_cells))
        if any(fill is not None for fill in fills.values()):
            unresolved = any(fill is not None and fill["source"] is None for fill in fills.values())
            confidence = "low" if unresolved else "medium"
        era5 = era5_heat[position]
        rows.append(
            {
                "district_code": code,
                "district_name": row.district_name,
                "state_name": row.state_name,
                "centroid": [round(float(point.x), 5), round(float(point.y), 5)],
                "on_lgd_master": bool(row.on_lgd_master),
                "dissolved": list(row.dissolved),
                "confidence": confidence,
                "heat_cells": heat_cells,
                "rain_cells": rain_cells,
                "imd_heat": imd_heat[position][0],
                "imd_rain": imd_rain[position][0],
                "era5_hd40": era5,
                "fills": fills,
                "excluded_perils": {
                    peril: exclusions[(code, peril)] for peril in ("heat", "rain") if (code, peril) in exclusions
                },
                "model": {
                    key: model[key][position][0]
                    for key in model
                    if key[0] == "cmip6-x0.25"
                },
            }
        )

    config = cyclone_config()
    cyclone = cyclone_baseline(rows, config)
    for row in rows:
        row["cyclone"] = cyclone[row["district_code"]]
    _apply_scores(rows, config.future_multiplier)
    inherited = inherit_rows(rows, reconciled.inherited)
    return {
        "rows": rows,
        "inherited": inherited,
        "map_only": reconciled.map_only,
        "changes": reconciled.changes,
        "master_count": reconciled.master_count,
        "cyclone_multiplier": config.future_multiplier,
        "matched": matched,
    }


def cyclone_baseline(rows: list[dict], config) -> dict[str, float]:
    """METHODOLOGY §3.1 cyclone index at each district's published centroid (ADR-022)."""
    if not IBTRACS_CSV.exists():
        raise FileNotFoundError(f"{IBTRACS_CSV} is missing: run pipeline/04_fetch_ibtracs.py once to download it.")
    tracks = ib.select_tracks(ib.read_ibtracs(str(IBTRACS_CSV)), config).tracks
    log.info("cyclone index for %d districts from %d tracks", len(rows), len(tracks))
    return ib.district_indices({row["district_code"]: tuple(row["centroid"]) for row in rows}, tracks, config)


INHERITED_KEYS = ("imd_heat", "imd_rain", "cyclone", "era5_hd40", "model", "scores", "futures", "rain_ratio_source", "exceeds_baseline")


def inherit_rows(rows: list[dict], inherited: list[dict]) -> list[dict]:
    """New districts with no polygon: the parent's values, or the mean of two parents (DATA.md §1.2)."""
    by_code = {row["district_code"]: row for row in rows}
    out = []
    for item in inherited:
        parents = [by_code[code] for code in item["parents"]]
        values = {key: inherit({code: by_code[code][key] for code in item["parents"]}, tuple(item["parents"])) for key in INHERITED_KEYS}
        cyclone = [by_code[code]["cyclone"] for code in item["parents"]]
        values["cyclone"] = round(sum(cyclone) / len(cyclone), 6)  # same rounding as cyclone_index.v0.1.json
        excluded = {}
        for parent in parents:
            excluded.update(parent["excluded_perils"])
        out.append(
            {
                "district_code": item["district_code"],
                "district_name": item["district_name"],
                "state_name": item["state_name"],
                "centroid": None,
                "on_lgd_master": True,
                "dissolved": [],
                "confidence": "low",
                "inherited_from": item["parents"],
                "inherited_names": [parent["district_name"] for parent in parents],
                "inherit_note": item["note"],
                "effective": item["effective"],
                "heat_cells": 0,
                "rain_cells": 0,
                "fills": {"heat": None, "rain": None},
                "excluded_perils": excluded,
                **values,
            }
        )
    return out


def unapproved_nulls(codes: list[str], fills: dict[str, list], exclusions: dict) -> list[tuple[str, str]]:
    """(district_code, peril) pairs left null after the fill that have no approved exclusion."""
    return [
        (codes[position], peril)
        for peril, per_district in fills.items()
        for position, fill in enumerate(per_district)
        if fill is not None and fill["source"] is None and (codes[position], peril) not in exclusions
    ]


def load_exclusions() -> dict[tuple[str, str], str]:
    """Approved (district_code, peril) → reason for perils published as missing (DATA.md §1.2, ADR-023)."""
    if not EXCLUDED_PERILS.exists():
        return {}
    table = pd.read_csv(EXCLUDED_PERILS, dtype=str)
    return {(row.district_code, row.peril): row.reason for row in table.itertuples(index=False)}


def fill_missing(peril, geometries, zonal_values, grid, lats, lons, era5) -> list[dict | None]:
    """Fill districts with no finite IMD cell inside the polygon. Changes `zonal_values` in place.

    Order: the nearest finite IMD cell whose centre is within one grid step of the
    polygon; else the CCKP ERA5 value for the same metric (heat only: `hd40` is
    days ≥ 40 °C; CCKP has no ERA5 count of days ≥ 115.6 mm). A district that
    neither fills stays null and is listed in the report.
    """
    step_km = float(np.median(np.abs(np.diff(lats)))) * KM_PER_DEGREE
    fills: list[dict | None] = []
    for position, (value, _cells) in enumerate(zonal_values):
        if np.isfinite(value):
            fills.append(None)
            continue
        filled, km = nearest_cell(geometries[position], grid, lats, lons, max_km=step_km)
        if np.isfinite(filled):
            zonal_values[position] = (filled, 0)
            fills.append({"source": "imd_nearest_cell", "distance_km": round(km, 1), "limit_km": round(step_km, 1)})
        elif era5 is not None and np.isfinite(era5[position]):
            zonal_values[position] = (float(era5[position]), 0)
            fills.append({"source": "cckp_era5_hd40", "distance_km": None, "limit_km": round(step_km, 1)})
        else:
            fills.append({"source": None, "distance_km": None, "limit_km": round(step_km, 1)})
        log.info("%s fill %s: %s", peril, position, fills[-1])
    return fills


def _model(row: dict, variable: str, period: str, scenario: str, percentile: str) -> float:
    return row["model"].get(("cmip6-x0.25", variable, period, scenario, percentile), float("nan"))


def _apply_scores(rows: list[dict], cyclone_multiplier: float = 1.0) -> None:
    # The score distribution is the LGD master districts only; a polygon not on the master
    # (Mahe, Yanam) is scored against it without changing anyone else's score.
    reference = [row for row in rows if row["on_lgd_master"]]
    heat_base = np.array([row["imd_heat"] for row in reference], dtype=float)
    rain_base = np.array([row["imd_rain"] for row in reference], dtype=float)
    heat_ranks = dict(zip((row["district_code"] for row in reference), baseline_scores(heat_base)))
    rain_ranks = dict(zip((row["district_code"] for row in reference), baseline_scores(rain_base)))
    cyclone_base = np.array([row["cyclone"] for row in reference], dtype=float)
    # v0.2 (ADR-027): cyclone ranks among exposed districts only (index > 0); zero stays 0.
    cyclone_ranks = dict(
        zip((row["district_code"] for row in reference), baseline_scores(cyclone_base, exposed_only=True))
    )
    cyclone_scores = [
        cyclone_ranks.get(row["district_code"], future_score(row["cyclone"], cyclone_base, exposed_only=True)[0])
        for row in rows
    ]
    heat_scores = [heat_ranks.get(row["district_code"], future_score(row["imd_heat"], heat_base)[0]) for row in rows]
    rain_scores = [rain_ranks.get(row["district_code"], future_score(row["imd_rain"], rain_base)[0]) for row in rows]
    for index, row in enumerate(rows):
        futures = {"heat": {}, "rain": {}, "cyclone": {}}
        sources = {}
        exceeds = {"heat": False, "rain": False, "cyclone": False}
        scores = {
            "baseline": {
                "observed": {
                    "heat": _round(heat_scores[index]),
                    "rain": _round(rain_scores[index]),
                    "cyclone": _round(cyclone_scores[index]),
                }
            },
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
                # A-08: no downscaled cyclone projection; future raw = baseline × multiplier (1.0).
                cyclone_future = row["cyclone"] * cyclone_multiplier
                cyclone_score, cyclone_flag = future_score(cyclone_future, cyclone_base, exposed_only=True)
                exceeds["heat"] = exceeds["heat"] or heat_flag
                exceeds["rain"] = exceeds["rain"] or rain_flag
                exceeds["cyclone"] = exceeds["cyclone"] or cyclone_flag
                scores[horizon][scenario] = {
                    "heat": _round(heat_score),
                    "rain": _round(rain_score),
                    "cyclone": _round(cyclone_score),
                }
                futures["cyclone"][f"{horizon}.{scenario}"] = _round6(cyclone_future)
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
    for row in result["rows"] + result["inherited"]:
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
                    "cyclone": {"baseline": _round6(row["cyclone"]), "unit": CYCLONE_UNIT},
                },
                "confidence": row["confidence"],
                "inherited_from": row.get("inherited_from"),
                "on_lgd_master": row["on_lgd_master"],
                "exceeds_baseline": row["exceeds_baseline"],
                "partial_hazard": bool(row["excluded_perils"]),
                "excluded_perils": row["excluded_perils"],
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
                "fills": row["fills"],
                "inherited_from": row.get("inherited_from"),
                "on_lgd_master": row["on_lgd_master"],
                "dissolved": row["dissolved"],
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
                "cyclone": {
                    "ibtracs_1980_2024": _round6(row["cyclone"]),
                    "unit": CYCLONE_UNIT,
                    "future": row["futures"]["cyclone"],
                },
            }
        )
    scores.sort(key=lambda item: item["district_code"])
    raw.sort(key=lambda item: item["district_code"])
    (PUBLIC / "hazard_scores.v0.1.json").write_text(
        json.dumps(
            {
                "methodology_version": METHODOLOGY_VERSION,
                "perils_included": list(PERILS),
                "perils_omitted": [],
                "cyclone_future_note": (
                    f"Cyclone has no downscaled projection; future = baseline × {result['cyclone_multiplier']:g} (A-08)."
                ),
                "districts": scores,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (PUBLIC / "hazard_raw.v0.1.json").write_text(
        json.dumps({"methodology_version": METHODOLOGY_VERSION, "districts": raw}, indent=2) + "\n",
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
    published = rows + result["inherited"]
    master_valued = sum(1 for row in published if row["on_lgd_master"])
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
        f"- Master districts valued: {master_valued} of {result['master_count']}"
        f" ({sum(1 for row in rows if row['on_lgd_master'])} from their own polygon, of which"
        f" {sum(1 for row in rows if row['dissolved'])} include a dissolved abolished district;"
        f" {len(result['inherited'])} inherited from a parent). Explicitly excluded: 0.",
        f"- Valued but not on the LGD master (own polygon, flagged `on_lgd_master = false`, not in the master count):"
        f" {sum(1 for row in rows if not row['on_lgd_master'])}"
        f" ({', '.join(row['district_name'] for row in rows if not row['on_lgd_master'])})",
        f"- Map outline only, not analysed (polygon code 0): {len(result['map_only'])}"
        f" ({', '.join(str(name).title() for name in result['map_only']['dtname'])})",
        f"- Records published in `hazard_scores.v0.1.json`: {len(published)}",
        f"- Districts with no IMD cell inside the polygon: heat {_fill_count(rows, 'heat')}, rain {_fill_count(rows, 'rain')} (filled as listed below)",
        f"- Still null after the fill: heat {null_heat}, rain {null_rain}",
        f"- Rain ratios that used rx1day because the r50mm reference was below 0.1 day: {rx_fallback} of {_ratio_total(rows)} (all horizons, scenarios and p10/median/p90); {_rx_median(rows)} in the published median",
        f"- Cyclone (task 1.6): IBTrACS index at each own-polygon centroid, {sum(1 for row in rows if row['cyclone'] > 0)} of {len(rows)}"
        f" > 0; inherited districts take the parent mean. Future = baseline × {result['cyclone_multiplier']:g} (A-08), so every"
        " cyclone score equals its baseline score. Detail: `pipeline/qa/cyclone_report.md`.",
        "",
        "## Sanity checks (TESTING.md §6)",
        "",
        f"- Scores outside 0–100 (all published records): {_scores_out_of_range(published)}",
        f"- Null scores outside the approved exclusion list: {_null_scores(published)}",
        *_scenario_checks(rows),
        f"- Partial hazard (perils excluded with an approved reason): {sum(1 for row in published if row['excluded_perils'])} districts"
        f" ({', '.join(sorted(row['district_name'] + ': ' + '/'.join(row['excluded_perils']) for row in published if row['excluded_perils']))})",
        f"- District count versus the master list (±2%): {'pass' if abs(master_valued - result['master_count']) <= 0.02 * result['master_count'] else 'fail'}"
        f" ({master_valued} of {result['master_count']}, {master_valued / result['master_count']:.1%})",
        *_cyclone_checks(published),
        "",
        *_fill_section(rows),
        *_hothouse_section(rows),
        *_rx1day_section(rows),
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
    lines.extend(_reconciliation_section(result))
    lines.extend(_limitations_section(rows))
    lines.extend(
        [
            "",
            "## Figures",
            "",
            "![Heat scores](hazard_heat_scores.png)",
            "",
            "![Rain scores](hazard_rain_scores.png)",
            "",
            "![Cyclone scores](hazard_cyclone_scores.png)",
            "",
            "![Histograms](hazard_histograms.png)",
            "",
        ]
    )
    (QA / "report.md").write_text("\n".join(lines), encoding="utf-8")
    log.info("correlation %.3f; hothouse>=orderly %.1f%%", correlation, 100 * share)


def _cyclone_checks(published: list[dict]) -> list[str]:
    """TESTING.md §6 spot-check on the published cyclone score, and agreement with cyclone_index.v0.1.json."""
    by_code = {row["district_code"]: row for row in published}
    results = []
    for codes, rule in ((ib.SPOT_CHECK_COASTAL, "> 0"), (ib.SPOT_CHECK_INLAND, "= 0")):
        for code, name in codes.items():
            score = by_code[code]["scores"]["baseline"]["observed"]["cyclone"]
            ok = score is not None and (score > 0 if rule == "> 0" else score == 0)
            results.append((name, rule, score, ok))
    lines = [
        f"- Cyclone spot-check (score {', '.join(sorted({rule for _n, rule, _s, _ok in results}))}): "
        f"{'pass' if all(ok for *_rest, ok in results) else 'fail'} ("
        + ", ".join(f"{name} {score:.1f}" for name, _rule, score, _ok in results)
        + ")"
    ]
    if CYCLONE_FILE.exists():
        published_index = {
            row["district_code"]: row["cyclone_index"]
            for row in json.loads(CYCLONE_FILE.read_text(encoding="utf-8"))["districts"]
        }
        differ = [
            code for code, row in by_code.items() if published_index.get(code) != round(float(row["cyclone"]), 6)
        ]
        lines.append(
            f"- Cyclone index agrees with `cyclone_index.v0.1.json`: {'pass' if not differ else 'fail'}"
            f" ({len(by_code) - len(differ)} of {len(by_code)}"
            + (f"; differ: {', '.join(differ[:10])}. Re-run 04_fetch_ibtracs.py after this build" if differ else "")
            + ")"
        )
    return lines


def _score_values(rows: list[dict]):
    for row in rows:
        for horizon in row["scores"].values():
            for perils in horizon.values():
                yield from perils.values()


def _scores_out_of_range(rows: list[dict]) -> str:
    values = [value for value in _score_values(rows) if value is not None]
    bad = sum(1 for value in values if not 0 <= value <= 100)
    return f"{'pass' if bad == 0 else 'fail'} ({bad} of {len(values)} non-null scores; min {min(values):.1f}, max {max(values):.1f})"


def _null_scores(rows: list[dict]) -> str:
    total = 0
    unexpected = 0
    excluded = 0
    for row in rows:
        for horizon in row["scores"].values():
            for perils in horizon.values():
                for peril, value in perils.items():
                    total += 1
                    if value is None and peril in row["excluded_perils"]:
                        excluded += 1
                    elif value is None:
                        unexpected += 1
    return f"{'pass' if unexpected == 0 else 'fail'} ({unexpected} of {total}; {excluded} excluded with an approved reason)"


def _fill_count(rows: list[dict], peril: str) -> int:
    return sum(1 for row in rows if row["fills"][peril] is not None)


def _ratio_total(rows: list[dict]) -> int:
    return sum(len(row["rain_ratio_source"]) for row in rows)


def _rx_median(rows: list[dict]) -> int:
    return sum(1 for row in rows for key, source in row["rain_ratio_source"].items() if source == "rx1day" and key.endswith(".median"))


def _fill_section(rows: list[dict]) -> list[str]:
    lines = [
        "## Districts filled because no IMD cell falls inside the polygon",
        "",
        "Order: nearest finite IMD cell whose centre is within one grid step of the polygon (Tmax 1° ≈ 111 km, rain 0.25° ≈ 28 km);"
        " else CCKP ERA5 `hd40` 1991–2020 for heat. CCKP has no ERA5 count of days ≥ 115.6 mm, so rain has no ERA5 fallback."
        " Filled districts have confidence `medium`; a district still null has `low`.",
        "",
        "| District | State | Peril | Source | Distance (km) | Value (days/yr) |",
        "|---|---|---|---|---:|---:|",
    ]
    for row in rows:
        for peril in ("heat", "rain"):
            fill = row["fills"][peril]
            if fill is None:
                continue
            value = row[f"imd_{peril}"]
            lines.append(
                f"| {row['district_name']} | {row['state_name']} | {peril} | {fill['source'] or 'not filled'} | "
                f"{'—' if fill['distance_km'] is None else fill['distance_km']} | {'—' if not np.isfinite(value) else f'{value:.2f}'} |"
            )
    return lines + [""]


def _model_sets() -> dict[str, list[str]]:
    sets = {}
    for spec in catalog():
        if spec.variable == "hd40" and spec.percentile == "median" and spec.collection == "cmip6-x0.25" and spec.period in (REFERENCE, "2040-2059"):
            dataset = open_cckp(CCKP_CACHE / spec.name)
            name = next(item for item in dataset.data_vars if not str(item).endswith("bnds"))
            sets[spec.scenario] = sorted(str(dataset[name].attrs.get("models_in_ensemble", "")).split(","))
            dataset.close()
    return sets


def _scenario_checks(rows: list[dict]) -> list[str]:
    """ADR-024: replaces the former "hothouse ≥ orderly in ≥ 90% of districts" check. Raw median hot days."""
    def heat(row, key):
        return row["futures"]["heat"][key]["median"]

    usable = [row for row in rows if None not in (heat(row, "2050.hothouse"), heat(row, "2050.orderly"), heat(row, "2030.hothouse"))]
    hot50 = np.array([heat(row, "2050.hothouse") for row in usable])
    ord50 = np.array([heat(row, "2050.orderly") for row in usable])
    hot30 = np.array([heat(row, "2030.hothouse") for row in usable])
    mean_ok = hot50.mean() >= ord50.mean()
    share = float(np.mean(hot50 >= hot30))
    return [
        f"- All-India mean 2050 heat, hothouse ≥ orderly: {'pass' if mean_ok else 'fail'} "
        f"({hot50.mean():.2f} vs {ord50.mean():.2f} hot days/yr, unweighted mean of {len(usable)} districts)",
        f"- 2050 hothouse heat ≥ 2030 hothouse heat in ≥ 90% of districts: {'pass' if share >= 0.9 else 'fail'} "
        f"({share:.1%}; {int(np.sum(hot50 < hot30))} below)",
    ]


def _hothouse_section(rows: list[dict]) -> list[str]:
    pairs = [
        (row, row["futures"]["heat"]["2050.hothouse"]["median"], row["futures"]["heat"]["2050.orderly"]["median"])
        for row in rows
    ]
    pairs = [(row, hot, ord_) for row, hot, ord_ in pairs if hot is not None and ord_ is not None]
    diff = np.array([hot - ord_ for _row, hot, ord_ in pairs])
    reversals = diff < 0
    bins = [-np.inf, -5, -2, -1, -0.5, 0, 0.5, 1, 2, 5, np.inf]
    counts, _ = np.histogram(diff, bins=bins)
    labels = ["< −5", "−5 to −2", "−2 to −1", "−1 to −0.5", "−0.5 to 0", "0 to 0.5", "0.5 to 1", "1 to 2", "2 to 5", "≥ 5"]
    states: dict[str, int] = {}
    for (row, _hot, _ord), flag in zip(pairs, reversals):
        if flag:
            states[row["state_name"]] = states.get(row["state_name"], 0) + 1
    sets = _model_sets()
    ssp126, ssp370 = set(sets.get("ssp126", [])), set(sets.get("ssp370", []))
    lines = [
        "## 2050 heat: hothouse (SSP3-7.0) minus orderly (SSP1-2.6), raw hot days per year (information; A-20)",
        "",
        f"- Districts compared: {len(diff)}. Hothouse ≥ orderly on raw days: {int((~reversals).sum())} ({np.mean(~reversals):.1%}; "
        f"{np.mean([s_hot >= s_ord for s_hot, s_ord in _score_pairs(rows)]):.1%} on published scores, where ties at the top of the scale also count); "
        f"{int(np.sum(diff == 0))} of these are equal (most are 0 vs 0).",
        f"- Reversals (hothouse < orderly): {int(reversals.sum())}. Within 1 day: {int(np.sum(reversals & (diff >= -1)))}; "
        f"within 0.5 day: {int(np.sum(reversals & (diff >= -0.5)))}; more than 2 days: {int(np.sum(diff < -2))}. Minimum {diff.min():.2f} days.",
        "- Percentiles of the difference (days): "
        + ", ".join(f"p{p} {np.percentile(diff, p):.2f}" for p in (1, 5, 10, 25, 50, 75, 90, 95, 99)),
        "- Reversals by state: " + ", ".join(f"{name} {count}" for name, count in sorted(states.items(), key=lambda item: -item[1])),
        "- The difference equals SSP3-7.0 minus SSP1-2.6 in the CCKP `hd40` 2040–2059 medians (the IMD baseline and the"
        " 1995–2014 reference cancel), so reversals come from the CCKP inputs, not from the delta code.",
        "",
        "| Difference (days) | Districts |",
        "|---|---:|",
        *[f"| {label} | {int(count)} |" for label, count in zip(labels, counts)],
        "",
        "**Model sets (CCKP `models_in_ensemble`, `hd40` median).** "
        + ", ".join(f"{scenario}: {len(models)}" for scenario, models in sorted(sets.items()))
        + f". In SSP1-2.6 but not SSP3-7.0: {', '.join(sorted(ssp126 - ssp370)) or 'none'}."
        f" In SSP3-7.0 but not SSP1-2.6: {', '.join(sorted(ssp370 - ssp126)) or 'none'}."
        f" In the 1995–2014 reference but in neither scenario: {', '.join(sorted(set(sets.get('historical', [])) - ssp126 - ssp370)) or 'none'}."
        " The scenario medians are therefore taken over different models, so part of the hothouse − orderly"
        " difference is model composition, not forcing. Accepted for the MVP as assumption A-20; the former"
        " ≥ 90% check is replaced by the two scenario checks above (ADR-024). V1 recomputes with a common model subset.",
        "",
    ]
    return lines


def _score_pairs(rows: list[dict]):
    for row in rows:
        hot = row["scores"]["2050"]["hothouse"]["heat"]
        orderly = row["scores"]["2050"]["orderly"]["heat"]
        if hot is not None and orderly is not None:
            yield hot, orderly


def _rx1day_section(rows: list[dict]) -> list[str]:
    by_state: dict[str, dict] = {}
    for row in rows:
        for key, source in row["rain_ratio_source"].items():
            if source != "rx1day":
                continue
            item = by_state.setdefault(row["state_name"], {"cases": 0, "median": 0, "districts": set()})
            item["cases"] += 1
            item["median"] += key.endswith(".median")
            item["districts"].add(row["district_name"])
    lines = [
        "## rx1day fallback by state (review item 5)",
        "",
        "Rain uses the CCKP `rx1day` ratio when the 1995–2014 `r50mm` reference is below 0.1 day (METHODOLOGY §3.3).",
        "A case is one district × horizon × scenario × percentile (18 per district). Only the median is published.",
        "",
        "| State | Districts | Cases | In published median | Districts (names) |",
        "|---|---:|---:|---:|---|",
    ]
    for state, item in sorted(by_state.items(), key=lambda pair: -pair[1]["cases"]):
        names = sorted(item["districts"])
        lines.append(
            f"| {state} | {len(names)} | {item['cases']} | {item['median']} | {', '.join(names[:12])}{' …' if len(names) > 12 else ''} |"
        )
    return lines + [""]


def _reconciliation_section(result: dict) -> list[str]:
    """DATA.md §1.2 boundary reconciliation (crosswalk applied, ADR-025)."""
    rows = result["rows"]
    lines = [
        "",
        "## Boundary reconciliation (crosswalk applied)",
        "",
        "Source: `pipeline/reference/district_crosswalk.csv`, compiled from government notifications and news reports,"
        " 2026-12-16; to be replaced by the official LGD modifications report before any pilot. Parent names resolved to"
        " LGD codes; two aliases confirmed by the product owner: Sri Ganganagar = Ganganagar (100), Leh = Leh Ladakh (9).",
        "",
        "### Abolished districts dissolved into their parent (parent values recomputed on the dissolved shape)",
        "",
        "| Parent (LGD code) | State | Dissolved polygon(s) | Heat baseline | Rain baseline |",
        "|---|---|---|---:|---:|",
    ]
    for row in rows:
        if row["dissolved"]:
            lines.append(
                f"| {row['district_name']} ({row['district_code']}) | {row['state_name']} | {', '.join(row['dissolved'])} | "
                f"{row['imd_heat']:.2f} | {row['imd_rain']:.2f} |"
            )
    lines += [
        "",
        "### New districts inheriting from their parent (confidence `low`, no centroid of their own)",
        "",
        "| District (LGD code) | State | Inherited from | Rule | Effective | Note |",
        "|---|---|---|---|---|---|",
    ]
    for row in sorted(result["inherited"], key=lambda item: (item["state_name"], item["district_name"])):
        parents = ", ".join(f"{name} ({code})" for name, code in zip(row["inherited_names"], row["inherited_from"]))
        rule = "mean of both parents" if len(row["inherited_from"]) > 1 else "copy of parent"
        lines.append(
            f"| {row['district_name']} ({row['district_code']}) | {row['state_name']} | {parents} | {rule} | {row['effective']} | {row['inherit_note'] or ''} |"
        )
    lines += [
        "",
        "### Polygons not on the LGD master",
        "",
        "- Valued from their own polygon, flagged **not on LGD master** (`on_lgd_master = false`), kept on the map, left out"
        " of the master count and of the score distribution (scored against the master districts' baseline):"
        + " "
        + "; ".join(
            f"{row['district_name']} ({row['district_code']}, {row['state_name']}): heat {row['imd_heat']:.2f}, rain"
            f" {row['imd_rain']:.2f} days/yr"
            for row in rows
            if not row["on_lgd_master"]
        )
        + ". The 2026-12-16 master lists only Karaikal (598) and Puducherry (600) under Puducherry; no spelling or"
        " code variant of Mahe or Yanam is present.",
        "- Map outline only, not analysed (polygon code 0, outside the area administered by India): "
        + ", ".join(str(name).title() for name in result["map_only"]["dtname"])
        + ". Kept so the map's outer boundary is unchanged.",
        "",
    ]
    return lines


def _limitations_section(rows: list[dict]) -> list[str]:
    exposed = [row for row in rows if row["cyclone"] > 0]
    zero_cyclone = len(rows) - len(exposed)
    exposed_scores = [row["scores"]["baseline"]["observed"]["cyclone"] for row in exposed]
    min_cyclone = min(exposed_scores)
    bands = {
        "green": sum(1 for score in exposed_scores if score < RAG_AMBER),
        "amber": sum(1 for score in exposed_scores if RAG_AMBER <= score <= RAG_RED),
        "red": sum(1 for score in exposed_scores if score > RAG_RED),
    }
    cyclone_years = cyclone_config().years
    zero_heat = sum(1 for row in rows if row["imd_heat"] <= 0)
    min_heat = min(row["scores"]["baseline"]["observed"]["heat"] for row in rows if row["imd_heat"] > 0)
    coastal = [row for row in rows if row["district_name"] in ("Kachchh", "Bhavnagar")]
    detail = "; ".join(
        f"{row['district_name']} IMD {row['imd_heat']:.1f} vs ERA5 {row['era5_hd40']:.1f} days/yr" for row in coastal
    )
    return [
        "",
        "## Known limitations",
        "",
        "- **IMD Tmax is a 1° grid (≈ 111 km).** A coastal district's value often comes from cells that are mostly sea or"
        " that mix a cool coast with a hot interior. Hot days are understated on some coasts and overstated on others;"
        f" the largest ERA5 − IMD gaps above include coastal Gujarat ({detail}). Rain is 0.25° and less affected.",
        "- **Small and island districts** have few or no cells. Filled values carry `medium` confidence. Rain for the three"
        " Andaman and Nicobar districts and Lakshadweep is excluded and reported, not set to 0 (nearest IMD rain cell"
        " 194–1,373 km away; ADR-023). Those districts carry `partial_hazard = true`, confidence `low`, and the map shows"
        " \"No reliable rain data\".",
        "- **Cyclone has no projection.** Future = baseline × 1.0 (A-08), flagged in the UI. The index is measured at one"
        " point per district (100 km radius), so a large district's coast and interior get the same value. 63 storms with"
        " no IMD wind score 0 (ADR-022).",
        f"- **Cyclone is ranked among exposed districts only (v0.2, ADR-027).** {zero_cyclone} of {len(rows)} own-polygon"
        f" districts have index 0 and score 0; the {len(exposed)} exposed districts are ranked among themselves:"
        f" lowest score {min_cyclone:.1f} (index {min(row['cyclone'] for row in exposed):.3f}, one cyclonic storm in"
        f" {cyclone_years} years, shared by {sum(1 for row in exposed if row['cyclone'] == min(r['cyclone'] for r in exposed))}"
        f" districts); RAG among exposed: Green {bands['green']}, Amber {bands['amber']}, Red {bands['red']}. Under v0.1"
        " (rank over all districts) every exposed district scored above 76.",
        f"- **Heat has many zero districts too** ({zero_heat} of {len(rows)} with no day ≥ 40 °C); the lowest non-zero heat"
        f" score is {min_heat:.1f} (Green). Heat still ranks over all districts (§3.2, unchanged in v0.2).",
        "- **Scenario medians use different CMIP6 model sets** (see the hothouse section).",
        "- **The district crosswalk is provisional.** It was compiled from government notifications and news reports"
        " (2026-12-16); four rows are marked VERIFY and Sankoo's parent is from geography. Inherited districts copy (or"
        " average) their parent and carry confidence `low`. Replace with the official LGD modifications report before any pilot.",
        "",
    ]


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
    # Cyclone: one panel; every horizon and scenario equals the baseline (A-08).
    frame["cyclone"] = [by_code[str(code)]["scores"]["baseline"]["observed"]["cyclone"] for code in frame["district_code"]]
    figure, axis = plt.subplots(figsize=(7, 8))
    frame.plot(column="cyclone", ax=axis, cmap="Blues", vmin=0, vmax=100, linewidth=0, legend=True,
               legend_kwds={"label": "score (0–100)", "shrink": 0.6})
    axis.set_title("cyclone score, baseline (all horizons and scenarios equal, A-08)")
    axis.set_axis_off()
    figure.tight_layout()
    figure.savefig(QA / "hazard_cyclone_scores.png", dpi=110)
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
