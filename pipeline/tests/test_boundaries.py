"""The LGD spreadsheet is the master list. Polygon-only codes are dropped."""

import sys
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import boundaries


def _master() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "District Code": ["10", "20"],
            "District Name(In English)": ["Alpha", "Beta"],
            "State Name (In English)": ["State", "State"],
            "State Code": ["1", "1"],
        }
    )


def _polygons() -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        {"dist_lgd": ["10", "99"]},
        geometry=[box(0, 0, 4, 4), box(10, 10, 12, 12)],
        crs="OGC:CRS84",
    )


def test_polygon_code_absent_from_the_master_is_excluded() -> None:
    matched, missing, excluded = boundaries.join_master(_master(), _polygons(), "dist_lgd")
    assert list(matched["district_code"]) == ["10"]
    assert list(missing["district_code"]) == ["20"]
    assert list(excluded["polygon_code"]) == ["99"]
    assert list(matched["district_name"]) == ["Alpha"]


def test_square_has_a_centroid_and_four_interior_points() -> None:
    points = boundaries.sample_points(box(0, 0, 4, 4))
    assert len(points) == 5
    assert all(box(0, 0, 4, 4).covers(point) for point in points)


def test_master_csv_has_no_blank_lgd_code() -> None:
    frame = pd.read_csv(
        Path(__file__).resolve().parents[1] / "reference" / "lgd_districts_2026-12-16.csv",
        dtype=str,
    )
    assert len(frame) == 790
    assert frame["District Code"].str.strip().ne("").all()
    assert frame["District Code"].isna().sum() == 0
    assert "Ladakh" in set(frame["State Name (In English)"])
    assert "Jammu And Kashmir" in set(frame["State Name (In English)"])
