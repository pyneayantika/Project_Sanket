"""District population from a gridded population raster (ROADMAP 1.10, ADR-031).

Used only to place the synthetic portfolio (DATA.md §4); never by the engine.

- `zonal_population`: sum of raster cells whose centre is inside each polygon;
  a polygon too small to hold a cell centre takes every cell it touches.
- `allocate`: districts without a polygon of their own (crosswalk, ADR-025) share
  their parent's polygon population equally with the parent; a district with two
  parents takes half of its share from each.
"""

from __future__ import annotations

from collections import defaultdict

import numpy as np
from pyproj import Geod
from shapely.geometry import mapping, shape

GEOD = Geod(ellps="WGS84")


def area_km2(geometry) -> float:
    return abs(GEOD.geometry_area_perimeter(geometry)[0]) / 1e6


def zonal_population(raster_path, features: list[dict]) -> dict[str, dict]:
    """{district_code: {population, area_km2, all_touched}} for GeoJSON polygon features."""
    import rasterio
    from rasterio.mask import mask

    out: dict[str, dict] = {}
    with rasterio.open(raster_path) as src:
        nodata = src.nodata
        for feature in features:
            geometry = shape(feature["geometry"])
            code = feature["properties"]["district_code"]
            total, touched = 0.0, False
            for all_touched in (False, True):
                data, _ = mask(src, [mapping(geometry)], crop=True, all_touched=all_touched, filled=True)
                values = data[0].astype("float64")
                valid = np.isfinite(values) & (values >= 0)
                if nodata is not None:
                    valid &= values != nodata
                total = float(values[valid].sum())
                touched = all_touched
                if total > 0:
                    break
            out[code] = {"population": total, "area_km2": area_km2(geometry), "all_touched": touched}
    return out


def allocate(own: dict[str, dict], inherited: dict[str, list[str]]) -> dict[str, dict]:
    """Population and area for every district: own-polygon districts and inheriting children.

    A parent polygon's population and area are split equally among the parent and every
    child that names it; a child naming k parents gets 1/k of each parent's per-member share.
    """
    members: dict[str, float] = defaultdict(lambda: 1.0)  # parent -> number of member shares
    for parents in inherited.values():
        for parent in parents:
            if parent not in own:
                raise ValueError(f"parent {parent} has no polygon population")
            members[parent] += 1.0 / len(parents)
    result: dict[str, dict] = {}
    for code, row in own.items():
        n = members[code] if code in members else 1.0
        result[code] = {"population": row["population"] / n, "area_km2": row["area_km2"] / n, "source": "own_polygon"}
    for code, parents in inherited.items():
        population = sum(own[p]["population"] / members[p] / len(parents) for p in parents)
        area = sum(own[p]["area_km2"] / members[p] / len(parents) for p in parents)
        result[code] = {"population": population, "area_km2": area, "source": "shared_with:" + "+".join(parents)}
    return result
