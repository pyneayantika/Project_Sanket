"""Join district polygons onto the LGD master list.

The master list decides which districts exist. A code that appears only on a
polygon is excluded. A master district with no polygon is reported and is not
given a guessed parent.
"""

from __future__ import annotations

from shapely.geometry import Point

MASTER_CODE = "District Code"
MASTER_NAME = "District Name(In English)"
MASTER_STATE = "State Name (In English)"
MASTER_STATE_CODE = "State Code"


def normalise_code(value: object) -> str:
    text = "" if value is None else str(value).strip()
    if text.endswith(".0"):
        text = text[:-2]
    return text


def sample_points(geometry, limit: int = 4) -> list[Point]:
    """Centroid (or a point guaranteed to lie inside) plus up to `limit` other interior points."""
    if geometry is None or geometry.is_empty:
        return []
    origin = geometry.representative_point()
    points = [origin]
    min_x, min_y, max_x, max_y = geometry.bounds
    if max_x == min_x or max_y == min_y:
        return points
    for step in (1, 2, 3):
        for other in (1, 2, 3):
            candidate = Point(
                min_x + (max_x - min_x) * step / 4,
                min_y + (max_y - min_y) * other / 4,
            )
            if geometry.contains(candidate) and candidate.distance(origin) > 0:
                points.append(candidate)
                if len(points) == limit + 1:
                    return points
    return points


def join_master(master, polygons, polygon_code_column: str):
    """Return (matched GeoDataFrame, missing master rows, excluded polygon rows)."""
    districts = master.copy()
    districts["district_code"] = districts[MASTER_CODE].map(normalise_code)
    shapes = polygons.copy()
    shapes["polygon_code"] = shapes[polygon_code_column].map(normalise_code)
    master_codes = set(districts["district_code"])
    excluded = shapes.loc[~shapes["polygon_code"].isin(master_codes)].copy()
    usable = shapes.loc[shapes["polygon_code"].isin(master_codes)].copy()
    usable = usable.drop_duplicates("polygon_code", keep="first")
    keep = ["polygon_code", "geometry"]
    merged = districts.merge(usable[keep], left_on="district_code", right_on="polygon_code", how="left")
    missing = merged.loc[merged["geometry"].isna(), [MASTER_STATE, "district_code", MASTER_NAME]].copy()
    matched = merged.loc[merged["geometry"].notna()].copy()
    matched = matched.set_geometry("geometry")
    matched = matched.rename(
        columns={
            MASTER_NAME: "district_name",
            MASTER_STATE: "state_name",
            MASTER_STATE_CODE: "state_code",
        }
    )
    matched = matched[["district_code", "district_name", "state_name", "state_code", "geometry"]]
    return matched, missing, excluded
