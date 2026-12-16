"""Download IBTrACS North Indian Ocean and build the district cyclone index.

ROADMAP 1.5 · METHODOLOGY.md §3.1. Tracks 1980–2024 within 100 km of each
district centroid, weighted by IMD intensity category, divided by the number of
years. Radius, years and weights are read from `src/config/thresholds.ts`.

The CSV is cached in `pipeline/cache/ibtracs/` (gitignored). A cached file is
reused; pass --refresh to download again. Centroids are the `centroid` field of
`public/data/hazard_scores.v0.1.json`, so the index and the app use the same
point for each district.

Writes:
    public/data/cyclone_index.v0.1.json
    pipeline/qa/cyclone_top30.png
    pipeline/qa/cyclone_report.md
    public/data/manifest.json (IBTrACS source entry)

    pipeline/.venv/bin/python pipeline/04_fetch_ibtracs.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
from datetime import date
from pathlib import Path

import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ibtracs as ib
from ts_config import cyclone_config

log = logging.getLogger("ibtracs")

ROOT = Path(__file__).resolve().parents[1]
URL = (
    "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/"
    "v04r01/access/csv/ibtracs.NI.list.v04r01.csv"
)
CACHE = ROOT / "pipeline" / "cache" / "ibtracs"
CSV = CACHE / "ibtracs.NI.list.v04r01.csv"
META = CACHE / "download.json"
PUBLIC = ROOT / "public" / "data"
SCORES = PUBLIC / "hazard_scores.v0.1.json"
OUTPUT = PUBLIC / "cyclone_index.v0.1.json"
MANIFEST = PUBLIC / "manifest.json"
TOPO = PUBLIC / "districts.topo.json"
QA = ROOT / "pipeline" / "qa"
METHODOLOGY_VERSION = "v0.1"
CITATION = (
    "Knapp, K. R., M. C. Kruk, D. H. Levinson, H. J. Diamond, and C. J. Neumann, 2010: The International "
    "Best Track Archive for Climate Stewardship (IBTrACS): Unifying tropical cyclone best track data. "
    "Bull. Amer. Meteor. Soc., 91, 363–376. doi:10.1175/2009BAMS2755.1. Gahtan, J., et al., 2024: "
    "IBTrACS Project, Version 4r01. NOAA National Centers for Environmental Information. doi:10.25921/82ty-9e16."
)
# TESTING.md §6 spot-check (district_code: name). Coastal must be > 0, inland must be 0.
COASTAL = {"369": "Puri", "354": "Ganjam", "568": "Chennai", "515": "Sri Potti Sriramulu Nellore"}
INLAND = {"102": "Jaipur", "396": "Bhopal"}
TOP_N = 30


def download(refresh: bool) -> dict:
    CACHE.mkdir(parents=True, exist_ok=True)
    if CSV.exists() and CSV.stat().st_size > 0 and not refresh:
        log.info("cached: %s", CSV)
        meta = json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}
    else:
        log.info("downloading %s", URL)
        part = CSV.with_suffix(".part")
        with requests.get(URL, stream=True, timeout=120) as response:
            response.raise_for_status()
            with part.open("wb") as handle:
                for chunk in response.iter_content(chunk_size=1 << 20):
                    handle.write(chunk)
            meta = {"last_modified": response.headers.get("Last-Modified"), "download_date": date.today().isoformat()}
        part.replace(CSV)
    digest = hashlib.sha256(CSV.read_bytes()).hexdigest()
    meta.update({"bytes": CSV.stat().st_size, "sha256": digest})
    meta.setdefault("download_date", date.fromtimestamp(CSV.stat().st_mtime).isoformat())
    META.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return meta


def build(config) -> dict:
    frame = ib.read_ibtracs(str(CSV))
    selected = ib.select_tracks(frame, config)
    log.info("%d tracks with IMD wind; %d without", len(selected.tracks), len(selected.no_imd_wind))

    # Sensitivity only (not published): storms with no IMD wind, using the US (JTWC) 1-minute wind
    # scaled by the median IMD/US ratio over fixes where both agencies report.
    both = frame[frame[ib.WIND_COLUMN].notna() & frame["USA_WIND"].notna() & (frame["USA_WIND"] > 0)]
    ratio = float((both[ib.WIND_COLUMN] / both["USA_WIND"]).median())
    fallback_frame = frame[frame["SID"].isin(selected.no_imd_wind)].copy()
    fallback_frame["US_SCALED"] = fallback_frame["USA_WIND"] * ratio
    fallback = ib.select_tracks(fallback_frame, config, wind_column="US_SCALED")

    districts = json.loads(SCORES.read_text(encoding="utf-8"))["districts"]
    rows = []
    for district in districts:
        base = {key: district[key] for key in ("district_code", "district_name", "state_name", "centroid")}
        if district.get("inherited_from"):
            continue  # valued from the parents below
        if district["centroid"] is None:
            rows.append({**base, "cyclone_index": None, "missing_reason": district.get("missing_reason")})
            continue
        lon, lat = district["centroid"]
        hits = ib.hits_for_point(lat, lon, selected.tracks, config)
        extra = ib.hits_for_point(lat, lon, fallback.tracks, config)
        counted = sorted((hit for hit in hits if hit.weight > 0), key=lambda hit: (hit.season, hit.sid))
        rows.append(
            {
                **base,
                "cyclone_index": round(ib.cyclone_index(hits, config), 6),
                "tracks_within_radius": len(hits),
                "tracks_by_weight": {
                    band.category: sum(1 for hit in hits if hit.weight == band.weight) for band in config.bands
                },
                "tracks": [
                    {
                        "sid": hit.sid,
                        "season": hit.season,
                        "name": hit.name,
                        "max_wind_kmh": round(hit.max_wind_kmh, 1),
                        "weight": hit.weight,
                        "closest_km": round(hit.min_distance_km, 1),
                    }
                    for hit in counted
                ],
                "_sensitivity_index": round(ib.cyclone_index(hits + extra, config), 6),
            }
        )
    # New districts with no polygon of their own (crosswalk, ADR-025): parent's index, or the mean of two parents.
    by_code = {row["district_code"]: row for row in rows}
    for district in districts:
        parents = district.get("inherited_from")
        if not parents:
            continue
        values = [by_code[code]["cyclone_index"] for code in parents]
        rows.append(
            {
                **{key: district[key] for key in ("district_code", "district_name", "state_name", "centroid")},
                "inherited_from": parents,
                "cyclone_index": None if None in values else round(sum(values) / len(values), 6),
            }
        )
    first = frame[frame["SID"].isin(selected.no_imd_wind)].sort_values("ISO_TIME").groupby("SID")
    origin = first["SUBBASIN"].first().value_counts().to_dict()
    return {"rows": rows, "selected": selected, "fallback": fallback, "ratio": ratio, "both_fixes": len(both), "origin": origin}


def write_json(result: dict, config, meta: dict) -> None:
    rows = [{key: value for key, value in row.items() if not key.startswith("_")} for row in result["rows"]]
    payload = {
        "methodology_version": METHODOLOGY_VERSION,
        "peril": "cyclone",
        "metric": "cyclone_index",
        "unit": "intensity-weighted tracks per year",
        "definition": (
            f"Sum over IBTrACS North Indian Ocean main tracks {config.year_start}–{config.year_end} passing within "
            f"{config.radius_km:g} km of the district centroid of the IMD intensity weight (max sustained wind within "
            f"the radius), divided by {config.years} years. METHODOLOGY.md §3.1."
        ),
        "wind_source": "IBTrACS NEWDELHI_WIND (RSMC New Delhi / IMD, 3-minute sustained, knots), rounded to whole km/h",
        "weights": [
            {"category": band.category, "min_wind_kmh": band.min_wind_kmh, "weight": band.weight} for band in config.bands
        ],
        "future_multiplier_note": "Cyclone has no downscaled projection; future = baseline × 1.0 (A-08).",
        "source": {"url": URL, "sha256": meta["sha256"], "last_modified": meta.get("last_modified")},
        "districts": sorted(rows, key=lambda row: row["district_code"]),
    }
    OUTPUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def spot_checks(rows: list[dict]) -> list[tuple[str, str, float | None, bool]]:
    by_code = {row["district_code"]: row for row in rows}
    checks = []
    for code, name in COASTAL.items():
        value = by_code.get(code, {}).get("cyclone_index")
        checks.append((name, "coastal: > 0", value, value is not None and value > 0))
    for code, name in INLAND.items():
        value = by_code.get(code, {}).get("cyclone_index")
        checks.append((name, "inland: = 0", value, value == 0))
    return checks


def write_map(rows: list[dict]) -> None:
    import geopandas as gpd
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    shapes = gpd.read_file(TOPO)
    values = {row["district_code"]: row["cyclone_index"] for row in rows}
    shapes["cyclone_index"] = shapes["district_code"].map(values)
    ranked = sorted((row for row in rows if row["cyclone_index"] and row["centroid"]), key=lambda row: -row["cyclone_index"])[:TOP_N]

    figure, (axis, table_axis) = plt.subplots(1, 2, figsize=(15, 10), gridspec_kw={"width_ratios": [2.1, 1]})
    shapes.plot(ax=axis, color="#f2f2f2", edgecolor="#c8c8c8", linewidth=0.2)
    positive = shapes[shapes["cyclone_index"] > 0]
    positive.plot(
        ax=axis, column="cyclone_index", cmap="Blues", edgecolor="#9a9a9a", linewidth=0.2, legend=True,
        legend_kwds={"label": "Cyclone index (weighted tracks per year)", "shrink": 0.55},
    )
    top_codes = [row["district_code"] for row in ranked]
    shapes[shapes["district_code"].isin(top_codes)].boundary.plot(ax=axis, color="#c0392b", linewidth=0.9)
    for rank, row in enumerate(ranked, start=1):
        lon, lat = row["centroid"]
        axis.annotate(str(rank), (lon, lat), fontsize=6.5, ha="center", va="center", color="#111",
                      bbox={"boxstyle": "round,pad=0.15", "fc": "white", "ec": "#c0392b", "lw": 0.5})
    axis.set_title(f"Cyclone index: top {TOP_N} districts (red outline), IBTrACS NI 1980–2024, 100 km", fontsize=11)
    axis.set_axis_off()

    table_axis.set_axis_off()
    lines = [f"{rank:>2}. {row['district_name'][:24]:<24} {row['state_name'][:16]:<16} {row['cyclone_index']:.3f}"
             for rank, row in enumerate(ranked, start=1)]
    table_axis.text(0, 1, "Rank  District                 State            Index\n" + "\n".join(lines),
                    family="monospace", fontsize=8, va="top")
    figure.text(0.01, 0.01, "Districts with index 0 shown in light grey. Source: NOAA NCEI IBTrACS v04r01; IMD intensity weights.",
                fontsize=7, color="#555")
    figure.tight_layout()
    QA.mkdir(parents=True, exist_ok=True)
    figure.savefig(QA / "cyclone_top30.png", dpi=150)
    plt.close(figure)


def write_report(result: dict, config, meta: dict, checks) -> None:
    rows = result["rows"]
    inherited = [row for row in rows if row.get("inherited_from")]
    valued = [row for row in rows if row["cyclone_index"] is not None and not row.get("inherited_from")]
    positive = [row for row in valued if row["cyclone_index"] > 0]
    ranked = sorted(positive, key=lambda row: -row["cyclone_index"])
    changed = sorted(
        (row for row in valued if row["_sensitivity_index"] != row["cyclone_index"]),
        key=lambda row: -(row["_sensitivity_index"] - row["cyclone_index"]),
    )
    selected = result["selected"]
    no_wind = len(selected.no_imd_wind)
    lines = [
        "# Cyclone index QA report (ROADMAP 1.5)",
        "",
        f"Source: IBTrACS v04r01 North Indian Ocean CSV, {meta['bytes']:,} bytes, sha256 `{meta['sha256'][:16]}…`,"
        f" server Last-Modified {meta.get('last_modified')}. Method: METHODOLOGY.md §3.1; radius {config.radius_km:g} km,"
        f" seasons {config.year_start}–{config.year_end} ({config.years} years), weights read from `src/config/thresholds.ts`.",
        "",
        "## Counts",
        "",
        f"- Main tracks in the period with IMD wind: {len(selected.tracks)}",
        f"- Main tracks in the period with no IMD wind at any fix (left out): {no_wind}",
        f"- Spur tracks left out: {selected.spur_excluded}",
        f"- Districts valued from their own centroid: {len(valued)} of {len(rows)} (includes Mahe and Yanam, not on the LGD master)."
        f" The other {len(inherited)} are new districts with no polygon that take their parent's index, or the mean of two"
        f" parents ({sum(1 for row in inherited if row['cyclone_index'])} of them > 0; see the hazard QA report, boundary reconciliation).",
        f"- Own-centroid districts with cyclone index > 0: {len(positive)}; equal to 0: {len(valued) - len(positive)}",
        "",
        "## Spot-check (TESTING.md §6)",
        "",
        "| District | Rule | Index | Result |",
        "|---|---|---:|---|",
    ]
    for name, rule, value, ok in checks:
        lines.append(f"| {name} | {rule} | {'—' if value is None else f'{value:.4f}'} | {'pass' if ok else 'FAIL'} |")
    lines += ["", f"## Top {TOP_N}", "", "| Rank | District | State | Index | CS | SCS | VSCS+ |", "|---:|---|---|---:|---:|---:|---:|"]
    for rank, row in enumerate(ranked[:TOP_N], start=1):
        counts = row["tracks_by_weight"]
        lines.append(
            f"| {rank} | {row['district_name']} | {row['state_name']} | {row['cyclone_index']:.4f} | "
            f"{counts['cyclonic-storm']} | {counts['severe-cyclonic-storm']} | {counts['very-severe-and-above']} |"
        )
    lines += [
        "",
        "Map: `pipeline/qa/cyclone_top30.png`.",
        "",
        "## Sensitivity: storms with no IMD wind (not published)",
        "",
        f"{no_wind} main tracks have no `NEWDELHI_WIND` at any fix. By first sub-basin: "
        + ", ".join(f"{name} {count}" for name, count in sorted(result["origin"].items()))
        + " (MM = entered from the east, mostly West Pacific typhoons whose peak was outside the basin;"
        " BB = Bay of Bengal; AS = Arabian Sea). If they were scored with the US (JTWC) 1-minute wind scaled by the median IMD/US ratio"
        f" ({result['ratio']:.3f}, from {result['both_fixes']:,} fixes where both report),"
        f" {len(changed)} districts would change.",
        "",
    ]
    if changed:
        lines += ["| District | State | Published | With US fallback |", "|---|---|---:|---:|"]
        for row in changed[:15]:
            lines.append(f"| {row['district_name']} | {row['state_name']} | {row['cyclone_index']:.4f} | {row['_sensitivity_index']:.4f} |")
        if len(changed) > 15:
            lines.append(f"| … {len(changed) - 15} more | | | |")
    lines += [
        "",
        "## Notes",
        "",
        "- Wind is rounded to whole km/h before banding, so 48 kt (88.9 km/h) is a severe cyclonic storm, as IMD classifies it.",
        "- Missing IMD wind between two reported fixes is interpolated in time; it is never extrapolated past the first or last report.",
        "- Tracks are densified to 5 km steps so a pass between two 3-hourly fixes is caught.",
        "- Future cyclone values use multiplier 1.0 (A-08). Scores (§3.2) are built with the other perils in task 1.6.",
        "",
    ]
    (QA / "cyclone_report.md").write_text("\n".join(lines), encoding="utf-8")


def update_manifest(meta: dict, config, rows: list[dict]) -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entry = {
        "id": "ibtracs-ni",
        "role": "cyclone tracks for the district cyclone index (METHODOLOGY.md §3.1)",
        "url": URL,
        "version": "v04r01",
        "basin": "NI (North Indian Ocean)",
        "download_date": meta.get("download_date"),
        "server_last_modified": meta.get("last_modified"),
        "bytes": meta["bytes"],
        "sha256": meta["sha256"],
        "cached_file": "pipeline/cache/ibtracs/ibtracs.NI.list.v04r01.csv",
        "licence": "Public domain (NOAA NCEI). Cite NOAA IBTrACS.",
        "citation": CITATION,
        "parameters": {"seasons": f"{config.year_start}-{config.year_end}", "radius_km": config.radius_km, "wind": "NEWDELHI_WIND"},
        "output": "public/data/cyclone_index.v0.1.json",
        "districts_valued": sum(1 for row in rows if row["cyclone_index"] is not None),
    }
    manifest["sources"] = [source for source in manifest["sources"] if source.get("id") != entry["id"]] + [entry]
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="Download again even if the CSV is cached")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    config = cyclone_config()
    meta = download(args.refresh)
    result = build(config)
    write_json(result, config, meta)
    checks = spot_checks(result["rows"])
    write_map(result["rows"])
    write_report(result, config, meta, checks)
    update_manifest(meta, config, result["rows"])
    failed = [name for name, _rule, _value, ok in checks if not ok]
    for name, rule, value, ok in checks:
        log.info("spot-check %-28s %-12s %s %s", name, rule, value, "pass" if ok else "FAIL")
    if failed:
        log.error("spot-check failed: %s", ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
