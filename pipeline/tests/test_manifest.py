"""Tests for pipeline/90_manifest.py helpers (ROADMAP 1.9)."""

import hashlib
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("manifest90", ROOT / "pipeline" / "90_manifest.py")
manifest90 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manifest90)


def test_lf_bytes_hash_ignores_crlf(tmp_path):
    unix = tmp_path / "a.json"
    windows = tmp_path / "b.json"
    unix.write_bytes(b'{\n  "a": 1\n}\n')
    windows.write_bytes(b'{\r\n  "a": 1\r\n}\r\n')
    assert manifest90.lf_bytes(unix) == manifest90.lf_bytes(windows)
    assert hashlib.sha256(manifest90.lf_bytes(windows)).hexdigest() == hashlib.sha256(unix.read_bytes()).hexdigest()


def test_records_counts_each_shape(tmp_path):
    path = tmp_path / "x.json"
    districts = {"districts": [{"on_lgd_master": True}, {"on_lgd_master": False}]}
    assert manifest90.records(path, districts) == {"records": 2, "lgd_master_districts": 1}
    assert manifest90.records(path, {"features": [1, 2, 3]}) == {"records": 3}
    topology = {"type": "Topology", "objects": {"d": {"geometries": [1, 2]}}}
    assert manifest90.records(path, topology) == {"records": 2}
    events = {"district_codes": ["1", "2"], "windows": [{"days": [1, 2, 3]}, {"days": [4]}]}
    assert manifest90.records(path, events) == {"records": 2, "days": 4}


def test_every_public_file_is_registered():
    names = {p.name for p in manifest90.PUBLIC.iterdir() if p.is_file()} - manifest90.SKIP
    assert names == set(manifest90.OUTPUTS)


def test_registered_scripts_exist():
    for spec_ in manifest90.OUTPUTS.values():
        for script in spec_["scripts"]:
            assert (ROOT / script).exists(), script


def test_committed_manifest_matches_files():
    manifest = json.loads((manifest90.MANIFEST).read_text(encoding="utf-8"))
    for output in manifest["outputs"]:
        data = manifest90.lf_bytes(ROOT / output["file"])
        assert hashlib.sha256(data).hexdigest() == output["sha256_lf"], output["file"]
