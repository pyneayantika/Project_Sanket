"""Download GHSL GHS-POP 2020 (1 km, Mollweide) for India and sum it per district.

ROADMAP 1.10 · DATA.md §4 · ADR-031, ADR-032. Population only places the synthetic
demo portfolio; the engine never reads it. WorldPop 2020 was the first choice; its
server returned empty replies (2026-12-16), so the product owner chose GHSL.

The 14 1000 km tiles that cover the district polygons are cached in
`pipeline/cache/population/ghsl/` (gitignored; reused unless --refresh) and merged
into one raster. Only the small per-district table is committed.

Writes:
    pipeline/reference/district_population_ghsl2020.csv
    public/data/manifest.json (ghsl-pop-2020 source entry)

    pipeline/.venv/bin/python pipeline/05_fetch_population.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import zipfile
from datetime import date
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

from population import allocate, zonal_population

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "pipeline" / "cache" / "population" / "ghsl"
BASE = (
    "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/"
    "GHS_POP_E2020_GLOBE_R2023A_54009_1000/V1-0/"
)
NAME = "GHS_POP_E2020_GLOBE_R2023A_54009_1000_V1_0"
# GHSL 1000 km Mollweide tiles intersecting the district polygons' bounding boxes.
TILES = ["R5_C25", "R5_C26", "R6_C25", "R6_C26", "R6_C27", "R6_C28", "R7_C25",
         "R7_C26", "R7_C27", "R8_C26", "R8_C27", "R8_C28", "R9_C26", "R9_C28"]
MOSAIC = CACHE / f"{NAME}_india.tif"
BOUNDARIES = ROOT / "pipeline" / "cache" / "boundaries" / "districts.geojson"
SCORES = ROOT / "public" / "data" / "hazard_scores.v0.1.json"
OUT = ROOT / "pipeline" / "reference" / "district_population_ghsl2020.csv"
MANIFEST = ROOT / "public" / "data" / "manifest.json"


def download(refresh: bool) -> list[dict]:
    CACHE.mkdir(parents=True, exist_ok=True)
    files = []
    for tile in TILES:
        url = f"{BASE}tiles/{NAME}_{tile}.zip"
        path = CACHE / url.rsplit("/", 1)[1]
        if refresh or not path.exists():
            response = requests.get(url, timeout=300)
            response.raise_for_status()
            path.write_bytes(response.content)
        with zipfile.ZipFile(path) as archive:
            archive.extract(f"{NAME}_{tile}.tif", CACHE / "tiles")
        files.append({"url": url, "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    return files


def mosaic() -> None:
    import rasterio
    from rasterio.merge import merge

    sources = [rasterio.open(CACHE / "tiles" / f"{NAME}_{tile}.tif") for tile in TILES]
    data, transform = merge(sources)
    profile = sources[0].profile | {"height": data.shape[1], "width": data.shape[2], "transform": transform,
                                    "compress": "deflate", "tiled": True}
    for source in sources:
        source.close()
    with rasterio.open(MOSAIC, "w", **profile) as dst:
        dst.write(data)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args(argv)
    files = download(args.refresh)
    mosaic()

    features = [f for f in json.loads(BOUNDARIES.read_text(encoding="utf-8"))["features"] if f["properties"]["in_analysis"]]
    names = {f["properties"]["district_code"]: f["properties"] for f in features}
    own = zonal_population(MOSAIC, features)
    scores = json.loads(SCORES.read_text(encoding="utf-8"))["districts"]
    inherited = {row["district_code"]: row["inherited_from"] for row in scores if row.get("inherited_from")}
    for row in scores:
        names.setdefault(row["district_code"], row)
    table = allocate(own, inherited)
    zero = sorted(code for code, row in table.items() if row["population"] <= 0)
    if zero:
        raise SystemExit(f"Districts with no population (tile missing?): {zero}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["district_code", "district_name", "state_name", "population", "area_km2", "density_per_km2", "source"])
        for code in sorted(table, key=int):
            row = table[code]
            writer.writerow([code, names[code]["district_name"], names[code]["state_name"], round(row["population"]),
                             round(row["area_km2"], 1), round(row["population"] / row["area_km2"], 1), row["source"]])
    touched = sorted(code for code, row in own.items() if row["all_touched"])
    total = sum(row["population"] for row in table.values())
    print(f"{len(table)} districts, total population {total / 1e6:,.1f} million; all-touched fallback: {touched}")

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entry = {
        "id": "ghsl-pop-2020",
        "role": "district population and density to place the synthetic demo portfolio (DATA.md §4); not used by the engine",
        "url": BASE,
        "dataset": "GHS-POP R2023A, epoch 2020, 1 km, Mollweide (ESRI:54009), 14 tiles covering India",
        "tiles": TILES,
        "download_date": date.today().isoformat(),
        "bytes": sum(f["bytes"] for f in files),
        "files": files,
        "cached_files": str(CACHE.relative_to(ROOT)) + " (gitignored)",
        "output": str(OUT.relative_to(ROOT)),
        "districts": len(table),
        "population_total": round(total),
        "method": "Sum of cells whose centre is inside each polygon (reprojected to Mollweide; all touched cells if none); "
                  "districts without a polygon share their parent's population equally (ADR-031).",
        "licence": "CC BY 4.0 (European Union, 1995-2026; Commission reuse policy, Decision 2011/833/EU). Credit the source and indicate changes.",
        "citation": (
            "Schiavina, M., Freire, S., Carioli, A., MacManus, K. (2023): GHS-POP R2023A - GHS population grid multitemporal "
            "(1975-2030). European Commission, Joint Research Centre (JRC). doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE. "
            "Changes: summed to Indian district polygons."
        ),
        "fallback_note": "WorldPop 2020 (first choice, ADR-031) returned empty replies from data.worldpop.org on 2026-12-16; GHSL chosen by the product owner (ADR-032).",
    }
    manifest["sources"] = [s for s in manifest["sources"] if s["id"] not in (entry["id"], "worldpop-2020")] + [entry]
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
