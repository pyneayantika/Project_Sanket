"""Task 1.12: each blocking QA check passes on good data and fails on the defect it guards against."""

import copy
import importlib.util
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))

import qa_checks as qa  # noqa: E402


def scores_block(value=50.0, cyclone=0.0):
    block = {"baseline": {"observed": {"heat": value, "rain": value, "cyclone": cyclone}}}
    for horizon in ("2030", "2050"):
        block[horizon] = {s: {"heat": value, "rain": value, "cyclone": cyclone} for s in ("orderly", "delayed", "hothouse")}
    return block


def district(code, name, cyclone=0.0, inherited=None, on_master=True):
    return {"district_code": code, "district_name": name, "on_lgd_master": on_master, "inherited_from": inherited,
            "scores": scores_block(cyclone=cyclone), "raw": {"cyclone": {"baseline": cyclone}}}


def scores_fixture():
    return {"districts": [district("1", "Inland"), district("2", "Coast", cyclone=80.0), district("3", "Child", inherited=["1"])]}


def test_district_count_tolerance_and_manifest():
    data = scores_fixture()
    assert qa.district_count(data, 3, 3, 0.02).ok
    assert not qa.district_count(data, 4, 3, 0.02).ok  # 3 of 4 = 75%
    assert not qa.district_count(data, 3, 4, 0.02).ok  # manifest disagrees


def test_district_codes_unique_and_present():
    data = scores_fixture()
    assert qa.district_codes(data).ok
    data["districts"][1]["district_code"] = "1"
    assert not qa.district_codes(data).ok
    data["districts"][1]["district_code"] = ""
    assert not qa.district_codes(data).ok


def test_score_range_rejects_nan_and_out_of_range():
    data = scores_fixture()
    assert qa.score_range(data, 0, 100).ok
    for bad in (math.nan, 101.0, -1.0, "50"):
        broken = copy.deepcopy(data)
        broken["districts"][0]["scores"]["2050"]["hothouse"]["heat"] = bad
        assert not qa.score_range(broken, 0, 100).ok, bad


def test_nulls_only_for_approved_exclusions():
    data = scores_fixture()
    assert qa.nulls_only_excluded(data, {}).ok
    data["districts"][0]["scores"]["2030"]["orderly"]["rain"] = None
    assert not qa.nulls_only_excluded(data, {}).ok
    for horizon in data["districts"][0]["scores"].values():
        for scenario in horizon.values():
            scenario["rain"] = None
    assert not qa.nulls_only_excluded(data, {"1": {"rain"}}).ok  # partial_hazard missing
    data["districts"][0]["partial_hazard"] = True
    assert qa.nulls_only_excluded(data, {"1": {"rain"}}).ok
    data["districts"][0]["scores"]["baseline"]["observed"]["rain"] = 0.0  # excluded must be null, not 0
    assert not qa.nulls_only_excluded(data, {"1": {"rain"}}).ok


def raw_fixture(rows):
    return {"districts": [{"inherited_from": inh, "heat": {"future": {
        "2050.hothouse": {"median": h50}, "2050.orderly": {"median": o50}, "2030.hothouse": {"median": h30}}}}
        for h50, o50, h30, inh in rows]}


def test_heat_scenarios_mean_and_share():
    good = qa.heat_scenarios(raw_fixture([(10, 9, 8, None)] * 10))
    assert all(c.ok for c in good)
    lower_mean = qa.heat_scenarios(raw_fixture([(5, 9, 4, None)] * 10))
    assert not lower_mean[0].ok and lower_mean[1].ok
    reversed_share = qa.heat_scenarios(raw_fixture([(10, 9, 8, None)] * 8 + [(10, 9, 11, None)] * 2))
    assert reversed_share[0].ok and not reversed_share[1].ok  # 80% < 90%
    ignores_inherited = qa.heat_scenarios(raw_fixture([(10, 9, 8, None)] * 9 + [(0, 50, 50, ["1"])] * 5))
    assert all(c.ok for c in ignores_inherited)


def test_cyclone_spot_check_and_index():
    data = scores_fixture()
    assert qa.cyclone_spot_check(data, {"2": "Coast"}, {"1": "Inland"}).ok
    assert not qa.cyclone_spot_check(data, {"1": "Inland"}, {}).ok
    assert not qa.cyclone_spot_check(data, {}, {"2": "Coast"}).ok
    assert qa.cyclone_index_agrees(data, {"1": 0.0, "2": 80.0, "3": 0.0}).ok
    assert not qa.cyclone_index_agrees(data, {"1": 0.0, "2": 79.0, "3": 0.0}).ok


def topology(codes):
    geoms = [{"properties": {"district_code": c, "district_name": c, "in_analysis": True}} for c in codes]
    geoms.append({"properties": {"district_code": None, "district_name": "Outline", "in_analysis": False}})
    return {"objects": {"districts": {"geometries": geoms}}}


def test_map_layer():
    data = scores_fixture()
    assert qa.map_layer(topology(["1", "2"]), 100, data, 3_000_000).ok
    assert not qa.map_layer(topology(["1", "2"]), 3_000_000, data, 3_000_000).ok  # too big
    assert not qa.map_layer(topology(["1"]), 100, data, 3_000_000).ok  # own polygon missing
    assert not qa.map_layer(topology(["1", "2", "3"]), 100, data, 3_000_000).ok  # inherited has no polygon
    bad = topology(["1", "2"])
    bad["objects"]["districts"]["geometries"][-1]["properties"]["in_analysis"] = True
    assert not qa.map_layer(bad, 100, data, 3_000_000).ok


def test_raw_metrics():
    scores = scores_fixture()
    raw = {"methodology_version": "v9", "districts": [
        {"district_code": d["district_code"], "district_name": d["district_name"], "heat": {"imd": 1.0, "future": {"a": {"median": 2.0}}}}
        for d in scores["districts"]]}
    assert qa.raw_metrics(raw, scores, "v9").ok
    assert not qa.raw_metrics(raw, scores, "v8").ok
    raw["districts"][0]["heat"]["future"]["a"]["median"] = -0.1
    assert not qa.raw_metrics(raw, scores, "v9").ok


def test_sample_points():
    scores = scores_fixture()
    feats = lambda pairs: {"features": [{"properties": {"district_code": c, "kind": k}} for c, k in pairs]}  # noqa: E731
    good = feats([("1", "centroid"), ("1", "interior"), ("2", "centroid")])
    assert qa.sample_points(good, scores, 4).ok
    assert not qa.sample_points(feats([("1", "centroid")]), scores, 4).ok  # district 2 missing
    assert not qa.sample_points(feats([("1", "centroid"), ("2", "centroid")] + [("2", "interior")] * 5), scores, 4).ok


def test_event_districts():
    scores = scores_fixture()
    assert qa.event_districts({"district_codes": ["1", "2", "3"], "methodology_version": "v1"}, scores, "v1").ok
    assert not qa.event_districts({"district_codes": ["1", "2"], "methodology_version": "v1"}, scores, "v1").ok


def test_forbidden_matches_privacy_ts():
    terms = ["name", "pan", "mobile", "customer"]
    assert qa.forbidden("customer_name", terms)
    assert qa.forbidden("PAN", terms)
    assert qa.forbidden("mobile-no", terms)
    assert not qa.forbidden("district_name", terms)
    assert not qa.forbidden("company_segment", terms)
    assert qa.privacy({"a.csv": ["loan_id", "district_code"]}, terms).ok
    assert not qa.privacy({"a.csv": ["loan_id", "borrower name"]}, terms + ["borrower"]).ok


def test_aggregation_and_seed_and_dpd():
    loans = [{"entity": "NBFC", "segment": "NBFC_2W", "district_code": "1", "ead_inr": "100"}] * 2
    policies = [{"entity": "GI", "segment": "GI_MOTOR", "district_code": "1", "sum_insured_inr": "50"}]
    agg = [{"entity": "NBFC", "segment": "NBFC_2W", "district_code": "1", "exposure_inr": "200", "count": "2"},
           {"entity": "GI", "segment": "GI_MOTOR", "district_code": "1", "exposure_inr": "50", "count": "1"}]
    assert qa.aggregation(loans, policies, agg).ok
    agg[0]["exposure_inr"] = "201"
    assert not qa.aggregation(loans, policies, agg).ok
    assert qa.same_seed({"a": ("x", "x")}).ok and not qa.same_seed({"a": ("x", "y")}).ok
    months = ["2024-01", "2024-02"]
    rows = [{"segment": "S", "district_code": "1", "month": m, "dpd30_rate": "0.02", "exposure_inr": "10"} for m in months]
    assert qa.dpd_panel(rows, months).ok
    assert not qa.dpd_panel(rows[:1], months).ok
    assert not qa.dpd_panel([{**rows[0], "dpd30_rate": "2"}, rows[1]], months).ok


def test_manifest_integrity():
    manifest = {"methodology_version": "v1", "outputs": [{"file": "a", "sha256_lf": "x", "methodology_version": "v1"},
                                                         {"file": "b", "sha256_lf": "y", "methodology_version": None}]}
    assert qa.manifest_integrity(manifest, {"a": "x", "b": "y"}, "v1").ok
    assert not qa.manifest_integrity(manifest, {"a": "x", "b": "z"}, "v1").ok  # stale checksum
    assert not qa.manifest_integrity(manifest, {"a": "x", "b": "y", "c": "w"}, "v1").ok  # unlisted file
    assert not qa.manifest_integrity(manifest, {"a": "x", "b": "y"}, "v2").ok  # old version


def test_committed_data_passes_every_check():
    """The real files: the same run as `30_qa.py --no-plots`, without writing the summary."""
    spec = importlib.util.spec_from_file_location("qa30", ROOT / "pipeline" / "30_qa.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    checks, _ = module.run_checks()
    assert [c.id for c in checks if not c.ok] == []
    assert len({c.id for c in checks}) == len(checks)
