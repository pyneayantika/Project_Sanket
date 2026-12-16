"""District crosswalk: reconcile LGD master districts with the 2023 polygon vintage.

DATA.md §1.2, ADR-025. Input: `pipeline/reference/district_crosswalk.csv`, compiled by
the product owner from government notifications and news reports (2026-12-16), to be
replaced by the official LGD modifications report before any pilot.

Rules:
- `abolished_merged_into`: the abolished district's polygon is dissolved into
  `parent_primary`; the parent's values are then computed on the dissolved shape.
- `new_from_split`: a master district with no polygon inherits `parent_primary`'s
  values, or the mean of both parents when `parent_secondary` is set; confidence
  `low`, `inherited_from` = parent code(s).
- A polygon whose code is not on the master and is not in the crosswalk is analysed
  on its own shape and flagged `on_lgd_master = false` (Mahe, Yanam). It is not merged
  into another district and is not counted in the master total.
- A polygon with code 0 (Muzaffarabad, Mirpur) is kept on the map outline only and
  is not analysed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from boundaries import MASTER_CODE, MASTER_NAME, MASTER_STATE, MASTER_STATE_CODE, normalise_code

CROSSWALK = Path(__file__).resolve().parent / "reference" / "district_crosswalk.csv"

# Product-owner confirmed 2026-12-16: these crosswalk names are the LGD names of the same districts.
PARENT_ALIASES = {
    ("rajasthan", "sriganganagar"): "Ganganagar",
    ("ladakh", "leh"): "Leh Ladakh",
}
MAP_ONLY_CODE = "0"


def _key(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text).lower().replace("&", "and"))


@dataclass(frozen=True)
class Change:
    district: str
    state: str
    change_type: str
    code: str  # own LGD code (master for new districts, polygon code for abolished ones)
    parents: tuple[str, ...]  # primary first
    parent_names: tuple[str, ...]
    effective: str
    confidence: str
    note: str


def resolve(crosswalk: pd.DataFrame, master: pd.DataFrame, polygon_codes: dict[str, str]) -> list[Change]:
    """Resolve names to LGD codes. `polygon_codes` maps normalised polygon name → polygon code.

    Raises on any name that does not resolve, so an unmatched parent can never be guessed.
    """
    lookup = {
        (_key(row[MASTER_STATE]), _key(row[MASTER_NAME])): normalise_code(row[MASTER_CODE])
        for _, row in master.iterrows()
    }

    def master_code(name: str, state: str) -> str:
        alias = PARENT_ALIASES.get((_key(state), _key(name)), name)
        code = lookup.get((_key(state), _key(alias)))
        if code is None:
            raise ValueError(f"Crosswalk name not on the LGD master: {name!r} ({state})")
        return code

    changes = []
    for row in crosswalk.fillna("").itertuples(index=False):
        if row.change_type == "abolished_merged_into":
            code = polygon_codes.get(_key(row.district))
            if code is None:
                raise ValueError(f"Abolished district has no polygon: {row.district!r}")
            if (_key(row.state), _key(row.district)) in lookup:
                raise ValueError(f"Abolished district is still on the LGD master: {row.district!r}")
        elif row.change_type == "new_from_split":
            code = master_code(row.district, row.state)
        else:
            raise ValueError(f"Unknown change_type {row.change_type!r} for {row.district!r}")
        names = tuple(name for name in (row.parent_primary, row.parent_secondary) if name)
        changes.append(
            Change(
                district=row.district,
                state=row.state,
                change_type=row.change_type,
                code=code,
                parents=tuple(master_code(name, row.state) for name in names),
                parent_names=names,
                effective=row.effective,
                confidence=row.confidence,
                note=row.note,
            )
        )
    return changes


def classify_polygons(excluded: pd.DataFrame, changes: list[Change]) -> dict[str, list[str]]:
    """Split polygons whose code is not on the master into dissolve / not-on-master / map-only codes."""
    abolished = {change.code for change in changes if change.change_type == "abolished_merged_into"}
    groups: dict[str, list[str]] = {"dissolve": [], "not_on_master": [], "map_only": []}
    for code in excluded["polygon_code"].map(normalise_code):
        if code in abolished:
            groups["dissolve"].append(code)
        elif code == MAP_ONLY_CODE:
            groups["map_only"].append(code)
        else:
            groups["not_on_master"].append(code)
    return groups


def inherit(values_by_code: dict[str, object], parents: tuple[str, ...]):
    """Mean of the parents' values, slot by slot. Nested dicts are walked; None stays None if any parent is None."""
    items = [values_by_code[code] for code in parents]
    return _mean(items)


def polygonal(geometry):
    """Drop line and point slivers that `make_valid` can leave; keep only the area."""
    from shapely.geometry import MultiPolygon, Polygon
    from shapely.ops import unary_union

    if geometry is None or isinstance(geometry, (Polygon, MultiPolygon)):
        return geometry
    parts = [part for part in getattr(geometry, "geoms", []) if isinstance(part, (Polygon, MultiPolygon))]
    return unary_union(parts) if parts else geometry


def _mean(items: list):
    first = items[0]
    if isinstance(first, dict):
        return {key: _mean([item[key] for item in items]) for key in first}
    if any(item is None for item in items):
        return None
    if isinstance(first, bool):
        return any(items)
    if isinstance(first, (int, float)):
        return round(sum(float(item) for item in items) / len(items), 4)
    return first if all(item == first for item in items) else None


@dataclass
class Reconciled:
    analysis: object  # GeoDataFrame: district_code, district_name, state_name, state_code, on_lgd_master, dissolved, geometry
    inherited: list[dict]  # master districts with no polygon, valued from parent(s)
    map_only: object  # GeoDataFrame: code-0 polygons kept as map outline only
    changes: list[Change]
    master_count: int


def reconcile(master: pd.DataFrame, polygons, polygon_code_column: str = "dist_lgd", crosswalk_path: Path = CROSSWALK) -> Reconciled:
    """Apply the crosswalk to the master × polygon join (rules in the module docstring)."""
    import geopandas as gpd
    from shapely import make_valid
    from shapely.ops import unary_union

    from boundaries import join_master

    matched, missing, excluded = join_master(master, polygons, polygon_code_column)
    matched = matched.set_crs(polygons.crs)
    excluded = excluded.copy()
    excluded["polygon_code"] = excluded["polygon_code"].map(normalise_code)
    polygon_codes = {_key(name): code for name, code in zip(excluded["dtname"], excluded["polygon_code"]) if code != MAP_ONLY_CODE}
    changes = resolve(pd.read_csv(crosswalk_path, dtype=str), master, polygon_codes)
    groups = classify_polygons(excluded, changes)

    def valid(geom):
        return polygonal(make_valid(geom)) if geom is not None else geom

    matched["geometry"] = matched.geometry.map(valid)
    matched["on_lgd_master"] = True
    matched["dissolved"] = [[] for _ in range(len(matched))]
    shapes = {code: valid(geom) for code, geom in zip(excluded["polygon_code"], excluded.geometry) if code != MAP_ONLY_CODE}
    position = {code: index for index, code in enumerate(matched["district_code"])}
    for change in changes:
        if change.change_type != "abolished_merged_into":
            continue
        parent = change.parents[0]
        if parent not in position:
            raise ValueError(f"Parent {parent} of {change.district} has no polygon to dissolve into")
        index = position[parent]
        merged = polygonal(unary_union([matched.geometry.iloc[index], shapes[change.code]]))
        matched.iloc[index, matched.columns.get_loc("geometry")] = merged
        matched.iat[index, matched.columns.get_loc("dissolved")] = matched["dissolved"].iloc[index] + [
            f"{change.code} {change.district}"
        ]

    states = {_key(name): name for name in master[MASTER_STATE]}
    state_codes = dict(zip(master[MASTER_STATE], master[MASTER_STATE_CODE]))
    extra = excluded.loc[excluded["polygon_code"].isin(groups["not_on_master"])]
    extra_rows = gpd.GeoDataFrame(
        {
            "district_code": list(extra["polygon_code"]),
            "district_name": [str(name).title() for name in extra["dtname"]],
            "state_name": [states.get(_key(name), str(name).title()) for name in extra["stname"]],
            "state_code": [state_codes.get(states.get(_key(name), ""), "") for name in extra["stname"]],
            "on_lgd_master": False,
            "dissolved": [[] for _ in range(len(extra))],
            "geometry": [valid(geom) for geom in extra.geometry],
        },
        crs=polygons.crs,
    )
    analysis = gpd.GeoDataFrame(pd.concat([matched, extra_rows], ignore_index=True), crs=polygons.crs)

    new = {change.code: change for change in changes if change.change_type == "new_from_split"}
    uncovered = sorted(set(missing["district_code"]) - set(new))
    if uncovered:
        raise ValueError(f"Master districts with no polygon and no crosswalk row: {uncovered}")
    stale = sorted(set(new) - set(missing["district_code"]))
    if stale:
        raise ValueError(f"Crosswalk new districts that already have a polygon: {stale}")
    inherited = [
        {
            "district_code": code,
            "district_name": name,
            "state_name": state,
            "parents": list(new[code].parents),
            "parent_names": list(new[code].parent_names),
            "effective": new[code].effective,
            "note": new[code].note,
        }
        for state, code, name in missing[[MASTER_STATE, "district_code", MASTER_NAME]].itertuples(index=False)
    ]
    map_only = excluded.loc[excluded["polygon_code"] == MAP_ONLY_CODE, ["polygon_code", "dtname", "stname", "geometry"]]
    return Reconciled(analysis=analysis, inherited=inherited, map_only=map_only, changes=changes, master_count=len(master))
