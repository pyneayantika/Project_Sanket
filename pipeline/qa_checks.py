"""Blocking data checks for task 1.12 (TESTING.md §6, DATA.md §6).

Pure functions over already-loaded files, so pytest can feed them small fixtures.
`30_qa.py` loads the committed files, runs every check and writes the report.
Each check returns a `Check`; a failed check names what failed in `detail`.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from statistics import mean

HORIZONS = {"baseline": ["observed"], "2030": ["orderly", "delayed", "hothouse"], "2050": ["orderly", "delayed", "hothouse"]}
PERILS = ["heat", "rain", "cyclone"]


@dataclass(frozen=True)
class Check:
    id: str
    area: str
    rule: str
    ok: bool
    detail: str


def _sample(items, n: int = 5) -> str:
    items = list(items)
    more = f" (+{len(items) - n} more)" if len(items) > n else ""
    return ", ".join(str(i) for i in items[:n]) + more


def scores_of(row: dict) -> list[tuple[str, float | None]]:
    """Every published score of a district as (horizon.scenario.peril, value)."""
    out = []
    for horizon, scenarios in HORIZONS.items():
        for scenario in scenarios:
            for peril in PERILS:
                value = ((row.get("scores") or {}).get(horizon) or {}).get(scenario, {}).get(peril)
                out.append((f"{horizon}.{scenario}.{peril}", value))
    return out


def is_finite_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


# ---------- hazard_scores ----------

def district_count(scores: dict, master_count: int, manifest_records: int | None, tolerance: float) -> Check:
    rows = scores["districts"]
    on_master = sum(1 for r in rows if r["on_lgd_master"])
    share = on_master / master_count if master_count else 0.0
    ok = abs(share - 1) <= tolerance and (manifest_records is None or manifest_records == len(rows))
    return Check("H-01", "Hazard", f"District count within ±{tolerance:.0%} of the LGD master; records match manifest",
                 ok, f"{on_master} of {master_count} master districts ({share:.1%}); {len(rows)} records, manifest says {manifest_records}")


def district_codes(scores: dict) -> Check:
    codes = [r.get("district_code") for r in scores["districts"]]
    blank = [r.get("district_name") for r in scores["districts"] if not r.get("district_code")]
    dupes = [c for c, n in Counter(codes).items() if n > 1]
    return Check("H-02", "Hazard", "Every district has a unique district_code", not blank and not dupes,
                 f"{len(codes)} codes; blank: {_sample(blank) or 'none'}; duplicates: {_sample(dupes) or 'none'}")


def score_range(scores: dict, lo: float, hi: float) -> Check:
    bad, n = [], 0
    for row in scores["districts"]:
        for key, value in scores_of(row):
            if value is None:
                continue
            n += 1
            if not is_finite_number(value) or not lo <= value <= hi:
                bad.append(f"{row['district_name']}:{key}={value}")
    return Check("H-03", "Hazard", f"All scores finite and in [{lo:g}, {hi:g}] (no NaN)", not bad,
                 f"{n} non-null scores; outside: {_sample(bad) or 'none'}")


def nulls_only_excluded(scores: dict, excluded: dict[str, set[str]]) -> Check:
    """excluded: district_code → approved excluded perils (pipeline/reference/excluded_perils.csv)."""
    bad = []
    for row in scores["districts"]:
        allowed = excluded.get(row["district_code"], set())
        for key, value in scores_of(row):
            peril = key.split(".")[2]
            if value is None and peril not in allowed:
                bad.append(f"{row['district_name']}:{key} null")
            if peril in allowed and value is not None:
                bad.append(f"{row['district_name']}:{key}={value} (excluded, must be null)")
        partial = bool(row.get("partial_hazard"))
        if partial != bool(allowed):
            bad.append(f"{row['district_name']}: partial_hazard={partial}")
    return Check("H-04", "Hazard", "No null score except an approved exclusion; excluded perils are null and flagged partial",
                 not bad, f"{len(excluded)} approved exclusions; problems: {_sample(bad) or 'none'}")


def heat_scenarios(raw: dict) -> list[Check]:
    rows = []
    for row in raw["districts"]:
        if row.get("inherited_from"):
            continue  # inherited districts repeat their parent's values (ADR-025)
        future = (row.get("heat") or {}).get("future") or {}
        values = [(future.get(k) or {}).get("median") for k in ("2050.hothouse", "2050.orderly", "2030.hothouse")]
        if all(v is not None for v in values):
            rows.append(values)
    if not rows:
        return [Check(i, "Hazard", r, False, "no districts with future heat") for i, r in
                (("H-05", "Mean 2050 hothouse heat ≥ orderly"), ("H-06", "2050 hothouse ≥ 2030 hothouse in ≥ 90%"))]
    hot, orderly = mean(r[0] for r in rows), mean(r[1] for r in rows)
    share = sum(1 for r in rows if r[0] >= r[2]) / len(rows)
    return [
        Check("H-05", "Hazard", "All-India mean 2050 hothouse heat ≥ 2050 orderly (raw hot days, ADR-024)", hot >= orderly,
              f"{hot:.2f} vs {orderly:.2f} hot days/yr over {len(rows)} own-polygon districts"),
        Check("H-06", "Hazard", "2050 hothouse heat ≥ 2030 hothouse heat in ≥ 90% of districts (ADR-024)", share >= 0.9,
              f"{share:.1%} of {len(rows)} districts"),
    ]


def cyclone_spot_check(scores: dict, coastal: dict[str, str], inland: dict[str, str]) -> Check:
    by_code = {r["district_code"]: r for r in scores["districts"]}
    bad, seen = [], []
    for codes, positive in ((coastal, True), (inland, False)):
        for code, name in codes.items():
            row = by_code.get(code)
            value = row["scores"]["baseline"]["observed"]["cyclone"] if row else None
            seen.append(f"{name} {value}")
            if value is None or (value > 0) != positive:
                bad.append(name)
    return Check("H-07", "Hazard", "Coastal spot-check districts score > 0 for cyclone; inland score 0", not bad,
                 "; ".join(seen) + (f"; failed: {_sample(bad)}" if bad else ""))


def cyclone_index_agrees(scores: dict, index: dict[str, float]) -> Check:
    bad = [r["district_name"] for r in scores["districts"] if r["raw"]["cyclone"]["baseline"] != index.get(r["district_code"])]
    return Check("H-08", "Hazard", "Raw cyclone index equals cyclone_index file", not bad,
                 f"{len(scores['districts']) - len(bad)} of {len(scores['districts'])} agree; differ: {_sample(bad) or 'none'}")


# ---------- map layer, raw metrics, sample points ----------

def map_layer(topology: dict, size_bytes: int, scores: dict, max_bytes: int) -> Check:
    geoms = [g for obj in topology["objects"].values() for g in obj["geometries"]]
    props = [g.get("properties") or {} for g in geoms]
    codes = [p.get("district_code") for p in props if p.get("district_code")]
    own = {r["district_code"] for r in scores["districts"] if not r.get("inherited_from")}
    problems = []
    if size_bytes >= max_bytes:
        problems.append(f"size {size_bytes} ≥ {max_bytes}")
    if set(codes) != own:
        problems.append(f"codes not in scores: {_sample(set(codes) - own) or 'none'}; own-polygon districts missing: {_sample(own - set(codes)) or 'none'}")
    dupes = [c for c, n in Counter(codes).items() if n > 1]
    if dupes:
        problems.append(f"duplicate codes: {_sample(dupes)}")
    outline = [p.get("district_name") for p in props if not p.get("district_code")]
    if any(p.get("in_analysis") for p in props if not p.get("district_code")):
        problems.append("a polygon without a code is marked in_analysis")
    return Check("M-01", "Map", "Map layer < 3 MB; one polygon per own-polygon district; uncoded polygons are outline only",
                 not problems, f"{len(geoms)} polygons, {size_bytes / 1e6:.2f} MB, outline only: {_sample(outline) or 'none'}"
                 + (f"; {'; '.join(problems)}" if problems else ""))


def raw_metrics(raw: dict, scores: dict, version: str) -> Check:
    problems = []
    if raw.get("methodology_version") != version:
        problems.append(f"version {raw.get('methodology_version')} ≠ {version}")
    if [r["district_code"] for r in raw["districts"]] != [r["district_code"] for r in scores["districts"]]:
        problems.append("district list differs from hazard_scores")

    def walk(value, path):
        if isinstance(value, dict):
            for k, v in value.items():
                yield from walk(v, f"{path}.{k}")
        elif isinstance(value, (int, float)) and not isinstance(value, bool):
            yield path, value

    bad = []
    for row in raw["districts"]:
        for peril in PERILS:
            for path, value in walk(row.get(peril) or {}, peril):
                if not math.isfinite(value) or value < 0:
                    bad.append(f"{row['district_name']}:{path}={value}")
    if bad:
        problems.append(f"negative or non-finite: {_sample(bad)}")
    return Check("M-02", "Map", "Raw metrics cover the same districts; every value finite and ≥ 0", not problems,
                 f"{len(raw['districts'])} districts" + (f"; {'; '.join(problems)}" if problems else ""))


def sample_points(points: dict, scores: dict, max_interior: int) -> Check:
    own = {r["district_code"] for r in scores["districts"] if not r.get("inherited_from")}
    kinds: dict[str, Counter] = {}
    for f in points["features"]:
        p = f["properties"]
        kinds.setdefault(p["district_code"], Counter())[p["kind"]] += 1
    bad = [c for c in own if kinds.get(c, Counter())["centroid"] != 1 or kinds.get(c, Counter())["interior"] > max_interior]
    extra = set(kinds) - own
    return Check("M-03", "Map", f"Sample points: one centroid and ≤ {max_interior} interior points per own-polygon district",
                 not bad and not extra, f"{len(points['features'])} points for {len(kinds)} districts; "
                 f"wrong: {_sample(bad) or 'none'}; unknown codes: {_sample(extra) or 'none'}")


def event_districts(events: dict, scores: dict, version: str) -> Check:
    same = events["district_codes"] == [r["district_code"] for r in scores["districts"]]
    ok = same and events.get("methodology_version") == version
    return Check("E-01", "Events", "Event windows use the hazard file's districts and the current version", ok,
                 f"{len(events['district_codes'])} districts, version {events.get('methodology_version')}")


# ---------- synthetic files ----------

def forbidden(column: str, terms: list[str]) -> bool:
    """Python mirror of src/data/privacy.ts isForbiddenColumn (word match after splitting)."""
    allowed = {"district_name", "state_name"}
    if column.strip().lower() in allowed:
        return False
    words = [w for w in re.split(r"[\s_.\-]+", column.strip().lower()) if w]
    return any(w in terms for w in words)


def privacy(headers: dict[str, list[str]], terms: list[str]) -> Check:
    bad = [f"{name}:{c}" for name, cols in headers.items() for c in cols if forbidden(c, terms)]
    return Check("S-01", "Synthetic", "No personal-data column in any synthetic file or template (RULES §1)", not bad,
                 f"{sum(len(c) for c in headers.values())} columns in {len(headers)} files; blocked: {_sample(bad) or 'none'}")


def aggregation(loans: list[dict], policies: list[dict], aggregated: list[dict]) -> Check:
    totals: Counter = Counter()
    counts: Counter = Counter()
    for row in loans + policies:
        key = (row["entity"], row["segment"], row["district_code"])
        totals[key] += int(row["ead_inr"] if "ead_inr" in row else row["sum_insured_inr"])
        counts[key] += 1
    agg = {(r["entity"], r["segment"], r["district_code"]): (int(r["exposure_inr"]), int(r["count"])) for r in aggregated}
    bad = [k for k in set(agg) | set(totals) if agg.get(k) != (totals.get(k), counts.get(k))]
    return Check("S-02", "Synthetic", "Aggregated file sums exactly to the row-level loans and policies", not bad,
                 f"{len(agg)} groups; differ: {_sample(bad) or 'none'}")


def same_seed(digests: dict[str, tuple[str, str]]) -> Check:
    """digests: file → (committed sha256, regenerated sha256)."""
    bad = [name for name, (a, b) in digests.items() if a != b]
    return Check("S-03", "Synthetic", "Same seed → identical checksum (regenerated in a temp folder)", not bad,
                 f"{len(digests)} files compared; differ: {_sample(bad) or 'none'}")


def dpd_panel(dpd: list[dict], months: list[str]) -> Check:
    bad = [r for r in dpd if not 0 <= float(r["dpd30_rate"]) <= 1 or int(r["exposure_inr"]) <= 0]
    cells = Counter((r["segment"], r["district_code"]) for r in dpd)
    gaps = [k for k, n in cells.items() if n != len(months)]
    return Check("S-04", "Synthetic", "DPD history: rates in [0, 1], positive exposure, full monthly panel", not bad and not gaps,
                 f"{len(dpd)} rows, {len(cells)} segment × district series of {len(months)} months; "
                 f"bad rows: {len(bad)}; incomplete series: {_sample(gaps) or 'none'}")


# ---------- manifest ----------

def manifest_integrity(manifest: dict, actual: dict[str, str], version: str) -> Check:
    """actual: repo-relative path → sha256 over LF bytes, for every file in public/data except the manifest."""
    listed = {o["file"]: o for o in manifest["outputs"]}
    problems = []
    if manifest.get("methodology_version") != version:
        problems.append(f"manifest version {manifest.get('methodology_version')} ≠ {version}")
    if set(listed) != set(actual):
        problems.append(f"unlisted: {_sample(set(actual) - set(listed)) or 'none'}; missing: {_sample(set(listed) - set(actual)) or 'none'}")
    stale = [f for f in set(listed) & set(actual) if listed[f]["sha256_lf"] != actual[f]]
    if stale:
        problems.append(f"checksum differs (re-run 90_manifest.py): {_sample(stale)}")
    old = [f for f, o in listed.items() if o.get("methodology_version") not in (None, version)]
    if old:
        problems.append(f"older methodology version: {_sample(old)}")
    return Check("X-01", "Manifest", "Every public file listed with a current checksum and methodology version", not problems,
                 f"{len(actual)} files" + (f"; {'; '.join(problems)}" if problems else ""))
