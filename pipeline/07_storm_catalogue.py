"""Catalogue of recent North Indian Ocean storms from the cached IBTrACS file (DATA.md §2.1).

For each storm from FIRST_SEASON on: dates, sub-basin, track status, peak wind by agency and
the district centroids its track passed within the cyclone radius (METHODOLOGY §3.1). It is a
list to choose replay and backtest presets from once the acute method is defined; it adds no
preset and changes no score. The chronic cyclone index stays on 1980–2024 main tracks with
IMD wind (pipeline/04_fetch_ibtracs.py), so nothing here reaches it.

Track status:
- `best track`: IBTrACS `main`, the agencies' post-season best track.
- `provisional`: IBTrACS `PROVISIONAL`, real-time positions not yet reanalysed; IMD (New
  Delhi) wind is usually missing, so the peak shown is JTWC's 1-minute wind, which runs
  higher than IMD's 3-minute wind. Not comparable, and not converted.

    pipeline/.venv/bin/python pipeline/07_storm_catalogue.py

Reads pipeline/cache/ibtracs/ (refresh it with 04_fetch_ibtracs.py --refresh).
Writes pipeline/reference/ibtracs_storms_2025_2026.json and pipeline/qa/storm_catalogue_report.md.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ibtracs as ib
from ts_config import cyclone_config

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "pipeline" / "cache" / "ibtracs" / "ibtracs.NI.list.v04r01.csv"
META = ROOT / "pipeline" / "cache" / "ibtracs" / "download.json"
SCORES = ROOT / "public" / "data" / "hazard_scores.v0.1.json"
OUTPUT = ROOT / "pipeline" / "reference" / "ibtracs_storms_2025_2026.json"
REPORT = ROOT / "pipeline" / "qa" / "storm_catalogue_report.md"
FIRST_SEASON = 2025  # first season after the chronic window (1980–2024)
STATUS = {"main": "best track", "PROVISIONAL": "provisional"}


def track_status(types: set[str]) -> str:
    """A storm is provisional if any of its main points are; spur tracks are ignored."""
    if "PROVISIONAL" in types:
        return "provisional"
    if "main" in types:
        return "best track"
    return "other"


def peak(series: pd.Series) -> float | None:
    values = pd.to_numeric(series, errors="coerce")
    return None if values.notna().sum() == 0 else float(values.max())


def kt(value: float | None) -> str:
    return "—" if value is None else f"{value:g}"


def districts_hit(points: pd.DataFrame, centroids: dict[str, tuple[float, float]], radius_km: float) -> list[str]:
    lat, lon, _ = ib.densify(points["LAT"].to_numpy(float), points["LON"].to_numpy(float), np.zeros(len(points)))
    hit = []
    for code, (c_lon, c_lat) in centroids.items():
        if (ib.haversine_km(c_lat, c_lon, lat, lon) <= radius_km).any():
            hit.append(code)
    return sorted(hit, key=lambda c: int(c) if c.isdigit() else c)


def catalogue(frame: pd.DataFrame, centroids: dict[str, tuple[float, float]], radius_km: float, first_season: int = FIRST_SEASON) -> list[dict]:
    recent = frame[(frame["SEASON"] >= first_season) & frame["TRACK_TYPE"].isin(STATUS)]
    storms = []
    for sid, points in recent.groupby("SID", sort=False):
        points = points.sort_values("ISO_TIME")
        imd, jtwc = peak(points[ib.WIND_COLUMN]), peak(points["USA_WIND"])
        hit = districts_hit(points, centroids, radius_km)
        storms.append(
            {
                "sid": str(sid),
                "name": str(points["NAME"].iloc[0]),
                "season": int(points["SEASON"].iloc[0]),
                "subbasin": str(points["SUBBASIN"].iloc[0]),
                "start": points["ISO_TIME"].iloc[0].strftime("%Y-%m-%d"),
                "end": points["ISO_TIME"].iloc[-1].strftime("%Y-%m-%d"),
                "track_status": track_status(set(points["TRACK_TYPE"])),
                "peak_wind_kt_imd": imd,
                "peak_wind_kt_jtwc": jtwc,
                "imd_wind_missing": imd is None,
                "districts_within_radius": hit,
            }
        )
    return sorted(storms, key=lambda s: (s["start"], s["sid"]))


def main() -> int:
    config = cyclone_config()
    frame = ib.read_ibtracs(str(CSV))
    rows = json.loads(SCORES.read_text(encoding="utf-8"))["districts"]
    centroids = {str(r["district_code"]): tuple(r["centroid"]) for r in rows if r.get("centroid")}
    names = {str(r["district_code"]): r.get("district_name", "") for r in rows}
    storms = catalogue(frame, centroids, config.radius_km)
    meta = json.loads(META.read_text(encoding="utf-8"))
    sha = hashlib.sha256(CSV.read_bytes()).hexdigest()
    out = {
        "source": "IBTrACS v04r01, North Indian Ocean (NOAA NCEI)",
        "file_sha256": sha,
        "file_last_modified": meta.get("last_modified"),
        "checked_on": meta.get("checked_on", meta.get("download_date")),
        "last_fix": frame["ISO_TIME"].max().strftime("%Y-%m-%d %H:%M"),
        "first_season": FIRST_SEASON,
        "radius_km": config.radius_km,
        "note": "Candidates for replay and backtest presets only. Not in the chronic cyclone index (1980–2024). Provisional tracks can change; JTWC 1-minute wind is not comparable with IMD 3-minute wind.",
        "storms": storms,
    }
    OUTPUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    lines = [
        "# IBTrACS storms from 2025 (catalogue)",
        "",
        f"- File: IBTrACS v04r01 NI, SHA-256 `{sha[:16]}…`, Last-Modified {meta.get('last_modified')}; last fix {out['last_fix']} UTC.",
        f"- Storms: {len(storms)} ({sum(s['track_status'] == 'best track' for s in storms)} best track, "
        f"{sum(s['track_status'] == 'provisional' for s in storms)} provisional).",
        f"- Districts within {config.radius_km:g} km: centroid test on the densified track, as in the cyclone index.",
        "- Not in the chronic cyclone index (1980–2024) and not a preset yet.",
        "",
        "| Storm | Season | Basin | Dates | Status | Peak IMD kt | Peak JTWC kt | Districts within radius |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for s in storms:
        hit = s["districts_within_radius"]
        listed = ", ".join(names.get(c, c) for c in hit[:6]) + (f" … (+{len(hit) - 6})" if len(hit) > 6 else "")
        lines.append(
            f"| {s['name'].title()} (`{s['sid']}`) | {s['season']} | {s['subbasin']} | {s['start']} – {s['end']} | {s['track_status']} | "
            f"{kt(s['peak_wind_kt_imd'])} | {kt(s['peak_wind_kt_jtwc'])} | {len(hit)}{': ' + listed if hit else ''} |"
        )
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(storms)} storms → {OUTPUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
