"""Build the district layer from the LGD master CSV and cached polygons.

Reads pipeline/reference/lgd_districts_2026-12-16.csv and
pipeline/cache/boundaries/LGD_Districts.parquet. Writes a GeoJSON for
mapshaper, sample points, and the QA list of districts with no polygon.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import geopandas as gpd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from boundaries import join_master, sample_points

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "pipeline" / "reference" / "lgd_districts_2026-12-16.csv"
POLYGONS = ROOT / "pipeline" / "cache" / "boundaries" / "LGD_Districts.parquet"
CACHE = ROOT / "pipeline" / "cache" / "boundaries"
QA = ROOT / "pipeline" / "qa"
PUBLIC = ROOT / "public" / "data"


def main() -> int:
    master = pd.read_csv(MASTER, dtype=str)
    polygons = gpd.read_parquet(POLYGONS)
    matched, missing, excluded = join_master(master, polygons, "dist_lgd")
    matched = matched.set_crs(polygons.crs)
    CACHE.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    matched.to_file(CACHE / "matched.geojson", driver="GeoJSON")
    missing.to_csv(QA / "districts_without_polygon.csv", index=False)
    excluded[["polygon_code", "dtname", "stname"]].to_csv(QA / "polygons_not_in_master.csv", index=False)

    rows = []
    for record in matched.itertuples(index=False):
        for index, point in enumerate(sample_points(record.geometry)):
            rows.append(
                {
                    "district_code": record.district_code,
                    "kind": "centroid" if index == 0 else "interior",
                    "lon": point.x,
                    "lat": point.y,
                }
            )
    points = gpd.GeoDataFrame(
        rows,
        geometry=gpd.points_from_xy([row["lon"] for row in rows], [row["lat"] for row in rows]),
        crs=matched.crs,
    )
    points.to_file(PUBLIC / "district_sample_points.v0.1.geojson", driver="GeoJSON")

    figure, axis = plt.subplots(figsize=(8, 9))
    matched.plot(ax=axis, color="#d9e2ec", edgecolor="#1f4b6e", linewidth=0.15)
    axis.set_axis_off()
    axis.set_title(f"Districts joined to the LGD master ({len(matched)} of {len(master)})")
    figure.tight_layout()
    figure.savefig(QA / "districts_master_join.png", dpi=140)
    plt.close(figure)
    print(f"matched {len(matched)} missing {len(missing)} excluded_polygons {len(excluded)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
