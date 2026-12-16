"""Tests for the synthetic portfolio and DPD generators (ROADMAP 1.10, TESTING.md: same seed → same checksum)."""

import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from population import allocate, zonal_population
from synthetic import (
    District,
    aggregate,
    cluster_members,
    district_weights,
    excess_hot_days,
    generate_dpd,
    generate_portfolio,
    months_between,
    previous_month,
    tickets,
)
from ts_config import synthetic_config

CONFIG = synthetic_config()


def districts():
    out = []
    for i in range(1, 41):
        state = "Odisha" if i <= 5 else "Rajasthan" if i <= 10 else "Bihar"
        out.append(District(str(i), f"D{i}", state, 1e6 + i * 1e4, 100.0 + 20 * i,
                            heat_score=80.0 if 6 <= i <= 10 else 30.0,
                            cyclone_score=90.0 if i <= 3 else 0.0,
                            cyclone_index=0.5 if i <= 3 else 0.0))
    return out


def digest(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()


def test_config_matches_data_md():
    segments = CONFIG["portfolio"]["segments"]
    assert {k: v["rows"] for k, v in segments.items()} == {
        "NBFC_MSME": 15000, "NBFC_2W": 15000, "NBFC_CONSUMER": 10000,
        "HFC_HOME": 8000, "GI_MOTOR": 15000, "GI_PROPERTY": 7000}
    assert CONFIG["portfolio"]["seed"] == 42 and CONFIG["dpd"]["seed"] == 7
    assert CONFIG["backtest"]["kappaPpPerExcessHotDay"]["NBFC_MSME"] == 0.42


def test_tickets_lognormal_within_range():
    rng = np.random.default_rng(1)
    t = tickets(rng, 20000, 200000, 2500000)
    assert t.min() >= 200000 and t.max() <= 2500000
    assert 0.03 < np.mean(t == 200000) < 0.07 and 0.03 < np.mean(t == 2500000) < 0.07


def test_same_seed_same_portfolio_and_counts():
    a = generate_portfolio(stub_config(), districts())
    b = generate_portfolio(stub_config(), districts())
    assert digest(a) == digest(b)
    loans, policies = a
    assert len(loans) == 48000 and len(policies) == 22000
    assert len({r["loan_id"] for r in loans}) == len(loans)
    for r in loans:
        spec = CONFIG["portfolio"]["segments"][r["segment"]]
        assert spec["pdMin"] <= r["pd_base"] <= spec["pdMax"]
        assert spec["lgdMin"] <= r["lgd_base"] <= spec["lgdMax"]
        assert r["collateral_insured"] <= r["secured"]
    assert not any(r["secured"] for r in loans if r["segment"] in ("NBFC_MSME", "NBFC_CONSUMER"))


CLUSTERS = [{"id": "coast", "districtCodes": ["1", "2", "3"], "multiplier": 3},
            {"id": "heat_belt", "states": ["Rajasthan"], "peril": "heat", "minScore": 70, "multiplier": 2}]


def test_config_clusters_are_master_districts():
    import json as _json
    from pathlib import Path as _Path

    scores = _json.loads((_Path(__file__).resolve().parents[2] / "public/data/hazard_scores.v0.1.json").read_text())
    master = {r["district_code"]: r["state_name"] for r in scores["districts"] if r["on_lgd_master"]}
    coastal = {c["id"]: c for c in CONFIG["portfolio"]["clusters"] if "districtCodes" in c}
    assert {master[code] for code in coastal["odisha_coast"]["districtCodes"]} == {"Odisha"}
    assert {master[code] for code in coastal["tamil_nadu_coast"]["districtCodes"]} == {"Tamil Nadu"}


def stub_config():
    import copy

    config = copy.deepcopy(CONFIG)
    config["portfolio"]["clusters"] = CLUSTERS
    return config


def test_clusters_raise_weight():
    ds = districts()
    members = cluster_members(ds, CLUSTERS)
    assert members["coast"] == ["1", "2", "3"]
    assert members["heat_belt"] == ["6", "7", "8", "9", "10"]
    with pytest.raises(ValueError):
        cluster_members(ds, [{"id": "x", "districtCodes": ["999"], "multiplier": 2}])
    weighted = district_weights(ds, CONFIG["portfolio"]["weighting"], CLUSTERS)["population"]
    plain = district_weights(ds, CONFIG["portfolio"]["weighting"], [])["population"]
    assert weighted[0] / plain[0] > 2 and weighted[20] < plain[20]
    urban = district_weights(ds, CONFIG["portfolio"]["weighting"], [])["urban"]
    assert urban[-1] / urban[11] > plain[-1] / plain[11]  # denser district gains share


def test_aggregate_sums_and_weighted_means():
    loans, policies = generate_portfolio(stub_config(), districts())
    rows = aggregate(loans, policies)
    assert sum(r["exposure_inr"] for r in rows) == sum(r["ead_inr"] for r in loans) + sum(r["sum_insured_inr"] for r in policies)
    assert sum(r["count"] for r in rows) == len(loans) + len(policies)
    gi = [r for r in rows if r["entity"] == "GI"]
    assert all(r["pd_base"] is None for r in gi)
    one = next(r for r in rows if r["segment"] == "HFC_HOME")
    cell = [l for l in loans if l["segment"] == "HFC_HOME" and l["district_code"] == one["district_code"]]
    expected = sum(l["pd_base"] * l["ead_inr"] for l in cell) / sum(l["ead_inr"] for l in cell)
    assert one["pd_base"] == pytest.approx(expected, abs=1e-6)


def test_months_and_lag():
    months = months_between("2023-01", "2024-12")
    assert len(months) == 24 and months[11] == "2023-12" and months[12] == "2024-01"
    assert previous_month("2024-01", 1) == "2023-12"


def test_excess_hot_days_floor_and_null():
    monthly = {"months": [{"month": "2024-05", "values": [10.0, 2.0, None]}],
               "climatology_1991_2020": [{"month": "05", "values": [4.0, 3.0, 1.0]}]}
    out = excess_hot_days(monthly, ["1", "2", "3"])
    assert out == {("1", "2024-05"): 6.0, ("2", "2024-05"): 0.0, ("3", "2024-05"): 0.0}


def test_dpd_plants_the_heat_effect_and_is_deterministic():
    aggregated = [{"entity": "NBFC", "segment": "NBFC_MSME", "district_code": str(i), "exposure_inr": 10**8} for i in range(1, 201)]
    excess = {(str(i), "2024-05"): 10.0 for i in range(1, 101)}
    rows = generate_dpd(CONFIG, aggregated, excess)
    assert digest(rows) == digest(generate_dpd(CONFIG, aggregated, excess))
    assert len(rows) == 200 * 24
    june = {r["district_code"]: r["dpd30_rate"] for r in rows if r["month"] == "2024-06"}
    hot = np.mean([june[str(i)] for i in range(1, 101)])
    cold = np.mean([june[str(i)] for i in range(101, 201)])
    assert (hot - cold) * 100 == pytest.approx(CONFIG["backtest"]["kappaPpPerExcessHotDay"]["NBFC_MSME"] * 10, abs=0.35)
    last = [r for r in rows if r["month"] == "2024-12"]
    first = [r for r in rows if r["month"] == "2023-01"]
    assert last[0]["exposure_inr"] == 10**8 and first[0]["exposure_inr"] < 10**8
    assert all(0 <= r["dpd30_rate"] <= 1 for r in rows)


def test_allocate_preserves_parent_population():
    own = {"1": {"population": 900.0, "area_km2": 90.0}, "2": {"population": 400.0, "area_km2": 40.0}}
    table = allocate(own, {"10": ["1"], "11": ["1", "2"]})
    assert sum(r["population"] for r in table.values()) == pytest.approx(1300.0)
    assert table["1"]["population"] == pytest.approx(900 / 2.5)
    assert table["11"]["population"] == pytest.approx(900 / 2.5 / 2 + 400 / 1.5 / 2)


def test_zonal_population_sums_cells(tmp_path):
    rasterio = pytest.importorskip("rasterio")
    from rasterio.transform import from_origin

    path = tmp_path / "pop.tif"
    data = np.ones((10, 10), dtype="float32")
    with rasterio.open(path, "w", driver="GTiff", height=10, width=10, count=1, dtype="float32",
                       crs="EPSG:4326", transform=from_origin(70, 30, 0.1, 0.1), nodata=-99999) as dst:
        dst.write(data, 1)
    square = {"type": "Polygon", "coordinates": [[[70, 30], [70.5, 30], [70.5, 29.5], [70, 29.5], [70, 30]]]}
    tiny = {"type": "Polygon", "coordinates": [[[70.91, 29.11], [70.93, 29.11], [70.93, 29.13], [70.91, 29.13], [70.91, 29.11]]]}
    out = zonal_population(path, [{"geometry": square, "properties": {"district_code": "1"}},
                                  {"geometry": tiny, "properties": {"district_code": "2"}}])
    assert out["1"]["population"] == 25 and not out["1"]["all_touched"]
    assert out["2"]["population"] == 1 and out["2"]["all_touched"]
    assert 2500 < out["1"]["area_km2"] < 2800
