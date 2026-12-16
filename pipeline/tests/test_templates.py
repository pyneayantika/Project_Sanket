"""25_templates.py regenerates the committed templates exactly (ROADMAP 1.11)."""

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_regenerates_committed_templates(tmp_path):
    spec = importlib.util.spec_from_file_location("templates25", ROOT / "pipeline" / "25_templates.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.OUT = tmp_path
    module.main()
    committed = ROOT / "public" / "data" / "templates"
    names = sorted(p.name for p in committed.iterdir())
    assert names == sorted(p.name for p in tmp_path.iterdir())
    for name in names:
        assert (tmp_path / name).read_bytes() == (committed / name).read_bytes().replace(b"\r\n", b"\n"), name


def test_ts_object_keeps_colons_and_commas_inside_strings(tmp_path):
    import sys

    sys.path.insert(0, str(ROOT / "pipeline"))
    from ts_config import ts_object

    path = tmp_path / "x.ts"
    path.write_text('export const X = {\n  // note\n  rule: "a: b, c",\n  list: ["p", "q",],\n} as const;\n')
    assert ts_object("X", path) == {"rule": "a: b, c", "list": ["p", "q"]}
