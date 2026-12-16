"""Download WorldPop 2020 (India, 1 km, UN-adjusted) and sum it per district.

ROADMAP 1.10 · DATA.md §4 · ADR-031. Population only places the synthetic demo
portfolio; the engine never reads it. The raster is cached in
`pipeline/cache/population/` (gitignored; reused unless --refresh). The small
per-district table is committed so the generator runs without the raster.

Writes:
    pipeline/reference/district_population_worldpop2020.csv
    public/data/manifest.json (worldpop-2020 source entry)

    pipeline/.venv/bin/python pipeline/05_fetch_population.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from datetime import date
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

from population import allocate, zonal_population

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "pipeline" / "cache" / "population"
URL = (
    "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2020/IND/"
    "ind_ppp_2020_1km_Aggregated_UNadj.tif"
)
RASTER = CACHE / URL.rsplit("/", 1)[1]
BOUNDARIES = ROOT / "pipeline" / "cache" / "boundaries" / "districts.geojson"
SCORES = ROOT / "public" / "data" / "hazard_scores.v0.1.json"
OUT = ROOT / "pipeline" / "reference" / "district_population_worldpop2020.csv"
MANIFEST = ROOT / "public" / "data" / "manifest.json"


def download(refresh: bool) -> None:
    if RASTER.exists() and not refresh:
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    partial = RASTER.with_suffix(".part")
    with requests.get(URL, stream=True, timeout=120) as response:
        response.raise_for_status()
        with partial.open("wb") as handle:
            for chunk in response.iter_content(1 << 20):
                handle.write(chunk)
    partial.replace(RASTER)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args(argv)
    download(args.refresh)

    features = [f for f in json.loads(BOUNDARIES.read_text(encoding="utf-8"))["features"] if f["properties"]["in_analysis"]]
    names = {f["properties"]["district_code"]: f["properties"] for f in features}
    own = zonal_population(RASTER, features)
    scores = json.loads(SCORES.read_text(encoding="utf-8"))["districts"]
    inherited = {row["district_code"]: row["inherited_from"] for row in scores if row.get("inherited_from")}
    for row in scores:
        names.setdefault(row["district_code"], row)
    table = allocate(own, inherited)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["district_code", "district_name", "state_name", "population", "area_km2", "density_per_km2", "source"])
        for code in sorted(table, key=int):
            row = table[code]
            density = row["population"] / row["area_km2"] if row["area_km2"] else 0.0
            writer.writerow(
                [code, names[code]["district_name"], names[code]["state_name"], round(row["population"]),
                 round(row["area_km2"], 1), round(density, 1), row["source"]]
            )
    touched = sorted(code for code, row in own.items() if row["all_touched"])
    total = sum(row["population"] for row in table.values())
    print(f"{len(table)} districts, total population {total / 1e6:,.1f} million; all-touched fallback: {touched}")

    sha = hashlib.sha256(RASTER.read_bytes()).hexdigest()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entry = {
        "id": "worldpop-2020",
        "role": "district population and density to place the synthetic demo portfolio (DATA.md §4); not used by the engine",
        "url": URL,
        "dataset": "WorldPop Global 2000-2020, 1 km, UN-adjusted, 2020, India",
        "download_date": date.today().isoformat(),
        "bytes": RASTER.stat().st_size,
        "sha256": sha,
        "cached_file": str(RASTER.relative_to(ROOT)),
        "output": str(OUT.relative_to(ROOT)),
        "method": "Sum of cells whose centre is inside each polygon (all touched cells if none); districts without a polygon share their parent's population equally (ADR-031).",
        "licence": "CC BY 4.0. Attribute WorldPop (www.worldpop.org).",
        "citation": (
            "WorldPop (www.worldpop.org - School of Geography and Environmental Science, University of Southampton; "
            "Department of Geography and Geosciences, University of Louisville; Departement de Geographie, Universite de "
            "Namur) and Center for International Earth Science Information Network (CIESIN), Columbia University (2018). "
            "Global High Resolution Population Denominators Project. doi:10.5258/SOTON/WP00671"
        ),
    }
    manifest["sources"] = [s for s in manifest["sources"] if s["id"] != entry["id"]] + [entry]
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
