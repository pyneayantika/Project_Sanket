"""District crosswalk (DATA.md §1.2, ADR-025): dissolve, inherit, not-on-master, map-only."""

import sys
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pytest
from shapely.geometry import GeometryCollection, LineString, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import crosswalk

ROOT = Path(__file__).resolve().parents[2]


def _master() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "District Code": ["10", "20", "30", "40"],
            "District Name(In English)": ["Alpha", "Beta", "Gamma", "Leh Ladakh"],
            "State Name (In English)": ["State", "State", "State", "Ladakh"],
            "State Code": ["1", "1", "1", "2"],
        }
    )


def _polygons() -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        {
            "dist_lgd": ["10", "20", "40", "99", "98", "0"],
            "dtname": ["Alpha", "Beta", "Leh Ladakh", "Old Town", "Island", "Outside"],
            "stname": ["STATE", "STATE", "LADAKH", "STATE", "STATE", "STATE"],
        },
        geometry=[box(0, 0, 2, 2), box(2, 0, 4, 2), box(0, 5, 2, 7), box(0, 2, 2, 4), box(10, 10, 11, 11), box(20, 20, 21, 21)],
        crs="OGC:CRS84",
    )


def _crosswalk(tmp_path: Path, rows: list[str]) -> Path:
    path = tmp_path / "crosswalk.csv"
    header = "district,state,change_type,parent_primary,parent_secondary,effective,confidence,note"
    path.write_text("\n".join([header, *rows]) + "\n", encoding="utf-8")
    return path


ROWS = [
    "Old Town,State,abolished_merged_into,Alpha,Beta,2024,low,dissolve into primary",
    "Gamma,State,new_from_split,Alpha,Beta,2024,low,average parents",
]


def test_reconcile_dissolves_inherits_flags_and_keeps_map_only(tmp_path):
    result = crosswalk.reconcile(_master(), _polygons(), "dist_lgd", _crosswalk(tmp_path, ROWS))
    analysis = result.analysis.set_index("district_code")
    # Abolished polygon dissolved into the primary parent only.
    assert analysis.loc["10", "geometry"].area == pytest.approx(8.0)
    assert analysis.loc["20", "geometry"].area == pytest.approx(4.0)
    assert analysis.loc["10", "dissolved"] == ["99 Old Town"]
    assert "99" not in analysis.index
    # Not on the master: valued on its own shape, flagged, state name taken from the master.
    assert bool(analysis.loc["98", "on_lgd_master"]) is False
    assert analysis.loc["98", "state_name"] == "State"
    assert analysis["on_lgd_master"].sum() == 3
    # New district inherits from both parents.
    assert result.inherited == [
        {
            "district_code": "30",
            "district_name": "Gamma",
            "state_name": "State",
            "parents": ["10", "20"],
            "parent_names": ["Alpha", "Beta"],
            "effective": "2024",
            "note": "average parents",
        }
    ]
    # Code 0 stays on the map only.
    assert list(result.map_only["dtname"]) == ["Outside"]
    assert "0" not in analysis.index
    assert result.master_count == 4


def test_parent_alias_resolves_leh(tmp_path):
    rows = [*ROWS, "Nubra,Ladakh,new_from_split,Leh,,2024,low,"]
    master = pd.concat(
        [_master(), pd.DataFrame({"District Code": ["50"], "District Name(In English)": ["Nubra"], "State Name (In English)": ["Ladakh"], "State Code": ["2"]})]
    )
    result = crosswalk.reconcile(master, _polygons(), "dist_lgd", _crosswalk(tmp_path, rows))
    nubra = next(item for item in result.inherited if item["district_code"] == "50")
    assert nubra["parents"] == ["40"]


def test_unknown_parent_raises(tmp_path):
    rows = ["Old Town,State,abolished_merged_into,Nowhere,,2024,low,", ROWS[1]]
    with pytest.raises(ValueError, match="not on the LGD master"):
        crosswalk.reconcile(_master(), _polygons(), "dist_lgd", _crosswalk(tmp_path, rows))


def test_master_district_without_polygon_or_row_raises(tmp_path):
    with pytest.raises(ValueError, match="no crosswalk row"):
        crosswalk.reconcile(_master(), _polygons(), "dist_lgd", _crosswalk(tmp_path, ROWS[:1]))


def test_unknown_change_type_raises(tmp_path):
    rows = [ROWS[0].replace("abolished_merged_into", "renamed"), ROWS[1]]
    with pytest.raises(ValueError, match="Unknown change_type"):
        crosswalk.reconcile(_master(), _polygons(), "dist_lgd", _crosswalk(tmp_path, rows))


def test_inherit_means_nested_values_and_keeps_none():
    values = {
        "1": {"heat": 10.0, "rain": None, "flag": False, "source": "r50mm", "nested": {"a": 2}},
        "2": {"heat": 20.0, "rain": 5.0, "flag": True, "source": "rx1day", "nested": {"a": 4}},
    }
    assert crosswalk.inherit(values, ("1", "2")) == {
        "heat": 15.0,
        "rain": None,
        "flag": True,
        "source": None,
        "nested": {"a": 3.0},
    }
    assert crosswalk.inherit(values, ("2",)) == {"heat": 20.0, "rain": 5.0, "flag": True, "source": "rx1day", "nested": {"a": 4.0}}


def test_polygonal_drops_line_slivers():
    geometry = GeometryCollection([box(0, 0, 1, 1), LineString([(5, 5), (6, 6)])])
    assert crosswalk.polygonal(geometry).geom_type == "Polygon"
    assert crosswalk.polygonal(box(0, 0, 1, 1)).area == 1


def test_committed_crosswalk_resolves_against_the_master():
    """Every committed row resolves to LGD codes; 10 abolished, 19 new (product owner review, 2026-12-16)."""
    master = pd.read_csv(ROOT / "pipeline/reference/lgd_districts_2026-12-16.csv", dtype=str)
    table = pd.read_csv(crosswalk.CROSSWALK, dtype=str)
    abolished = table.loc[table["change_type"] == "abolished_merged_into", "district"]
    polygon_codes = {crosswalk._key(name): str(900 + index) for index, name in enumerate(abolished)}
    changes = crosswalk.resolve(table, master, polygon_codes)
    assert sum(change.change_type == "abolished_merged_into" for change in changes) == 10
    assert sum(change.change_type == "new_from_split" for change in changes) == 19
    by_name = {change.district: change for change in changes}
    assert by_name["Anoopgarh"].parents[0] == "100"  # Sri Ganganagar = Ganganagar
    assert by_name["Nubra"].parents == ("9",)  # Leh = Leh Ladakh
    assert by_name["Sankoo"].parents == ("6",)  # Kargil
    assert by_name["Bichom"].parents == ("242", "231")
