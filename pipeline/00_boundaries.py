"""Build the district layer from the LGD master CSV and cached polygons.

Reads pipeline/reference/lgd_districts_2026-12-16.csv,
pipeline/cache/boundaries/LGD_Districts.parquet and the district crosswalk
(`crosswalk.py`, ADR-025). Writes a GeoJSON for mapshaper, sample points, and
the QA lists. Then build the map layer with:

    npx mapshaper -i pipeline/cache/boundaries/districts.geojson snap -simplify visvalingam 8% keep-shapes \
        -o format=topojson public/data/districts.topo.json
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

from boundaries import sample_points
from crosswalk import reconcile

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "pipeline" / "reference" / "lgd_districts_2026-12-16.csv"
POLYGONS = ROOT / "pipeline" / "cache" / "boundaries" / "LGD_Districts.parquet"
CACHE = ROOT / "pipeline" / "cache" / "boundaries"
QA = ROOT / "pipeline" / "qa"
PUBLIC = ROOT / "public" / "data"


def main() -> int:
    master = pd.read_csv(MASTER, dtype=str)
    polygons = gpd.read_parquet(POLYGONS)
    reconciled = reconcile(master, polygons, "dist_lgd")
    matched = reconciled.analysis
    CACHE.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)

    # Map layer: analysed districts (with dissolved parents and the two not-on-master
    # polygons), plus code-0 polygons as outline only so the outer boundary is unchanged.
    layer = matched[["district_code", "district_name", "state_name", "state_code", "on_lgd_master", "geometry"]].copy()
    layer["in_analysis"] = True
    outline = gpd.GeoDataFrame(
        {
            "district_code": None,
            "district_name": [str(name).title() for name in reconciled.map_only["dtname"]],
            "state_name": [str(name).title() for name in reconciled.map_only["stname"]],
            "state_code": None,
            "on_lgd_master": False,
            "in_analysis": False,
            "geometry": list(reconciled.map_only.geometry),
        },
        crs=matched.crs,
    )
    layer = gpd.GeoDataFrame(pd.concat([layer, outline], ignore_index=True), crs=matched.crs)
    layer.to_file(CACHE / "districts.geojson", driver="GeoJSON")
    pd.DataFrame(reconciled.inherited).to_csv(QA / "districts_inherited.csv", index=False)
    matched.loc[~matched["on_lgd_master"], ["district_code", "district_name", "state_name"]].to_csv(
        QA / "polygons_not_on_master.csv", index=False
    )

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
    outline.plot(ax=axis, color="#f2f2f2", edgecolor="#888888", linewidth=0.15)
    axis.set_axis_off()
    on_master = int(matched["on_lgd_master"].sum())
    axis.set_title(
        f"Districts on the LGD master with a polygon: {on_master} of {len(master)}; "
        f"{len(reconciled.inherited)} inherit a parent"
    )
    figure.tight_layout()
    figure.savefig(QA / "districts_master_join.png", dpi=140)
    plt.close(figure)
    print(
        f"analysed {len(matched)} (on master {on_master}) inherited {len(reconciled.inherited)} "
        f"map_only {len(reconciled.map_only)}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
