"""Area-weighted means of a regular lat/lon grid over district polygons.

Weights are intersection areas in EPSG:7755 (India Albers, metres). Cells with
a missing value are dropped and the remaining weights are renormalised.
"""

from __future__ import annotations

import numpy as np
from shapely import STRtree
from shapely.geometry import box

INDIA_ALBERS = "EPSG:7755"


def _half_step(values: np.ndarray) -> float:
    diffs = np.diff(np.asarray(values, dtype=float))
    return float(np.median(np.abs(diffs))) / 2


def cell_weights(geometries, lats: np.ndarray, lons: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """For each geometry, flat cell indices and their area weights."""
    lats = np.asarray(lats, dtype=float)
    lons = np.asarray(lons, dtype=float)
    half_lat = _half_step(lats)
    half_lon = _half_step(lons)
    cells = []
    flat = []
    for i, lat in enumerate(lats):
        for j, lon in enumerate(lons):
            cells.append(box(lon - half_lon, lat - half_lat, lon + half_lon, lat + half_lat))
            flat.append(i * len(lons) + j)
    projected = _project_boxes(cells)
    tree = STRtree(projected)
    weights = []
    for geometry in geometries:
        hits = tree.query(geometry, predicate="intersects")
        indices = []
        areas = []
        for hit in np.atleast_1d(hits):
            shared = geometry.intersection(projected[int(hit)]).area
            if shared > 0:
                indices.append(flat[int(hit)])
                areas.append(shared)
        weights.append((np.asarray(indices, dtype=int), np.asarray(areas, dtype=float)))
    return weights


def _project_boxes(cells):
    import geopandas as gpd

    series = gpd.GeoSeries(cells, crs="EPSG:4326").to_crs(INDIA_ALBERS)
    return list(series.geometry)


def reduce_field(field: np.ndarray, index: np.ndarray, area: np.ndarray) -> tuple[float, int]:
    if index.size == 0:
        return float("nan"), 0
    values = np.asarray(field, dtype=float).ravel()[index]
    ok = np.isfinite(values) & np.isfinite(area) & (area > 0)
    count = int(ok.sum())
    if count == 0:
        return float("nan"), 0
    chosen = area[ok]
    return float(np.dot(values[ok], chosen / chosen.sum())), count
