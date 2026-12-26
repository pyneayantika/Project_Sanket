"""Complete `public/data/manifest.json` (ROADMAP 1.9, DATA.md §1.1, SECURITY.md).

Run last, after every script that writes `public/data/`. Keeps the source entries the
fetch scripts write and adds:
- `outputs`: every file in `public/data/` with size, SHA-256, methodology version, record
  count, producing script (and that script's last commit) and the sources it uses;
- `toolchain`: Python and package versions (installed, checked against requirements.txt),
  Node, pnpm, Prettier and mapshaper versions;
- `build`: the commit the files were built from and whether the working tree was clean.

Checksums are over the file with CRLF normalised to LF, so a Windows checkout gives the
same value. JSON outputs are formatted with the repository's Prettier first (the commit
hook would otherwise change the bytes after hashing); `.prettierignore` is respected.

    pipeline/.venv/bin/python pipeline/90_manifest.py
"""

from __future__ import annotations

import hashlib
import json
import platform
import re
import subprocess
import sys
from datetime import date
from importlib import metadata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ts_config import data_version, methodology_version

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public" / "data"
MANIFEST = PUBLIC / "manifest.json"
REQUIREMENTS = ROOT / "pipeline" / "requirements.txt"
SKIP = {"manifest.json", ".gitkeep"}

# Every committed output: producing script(s) and the source ids it uses. An unlisted file stops the run.
OUTPUTS = {
    "districts.topo.json": {
        "scripts": ["pipeline/00_boundaries.py", "pipeline/crosswalk.py"],
        "step": "00_boundaries.py, then mapshaper (pipeline/README.md)",
        "sources": ["lgd-district-list", "lgd-district-polygons", "district-crosswalk"],
    },
    "district_sample_points.v0.1.geojson": {
        "scripts": ["pipeline/00_boundaries.py", "pipeline/crosswalk.py"],
        "step": "00_boundaries.py",
        "sources": ["lgd-district-list", "lgd-district-polygons", "district-crosswalk"],
    },
    "hazard_scores.v0.1.json": {
        "scripts": ["pipeline/12_scores.py", "pipeline/hazard_build.py", "pipeline/hazard_math.py", "pipeline/ibtracs.py"],
        "step": "12_scores.py",
        "sources": ["lgd-district-list", "lgd-district-polygons", "district-crosswalk", "imd-gridded",
                    "cckp-era5-x0.25", "cckp-cmip6-x0.25", "ibtracs-ni"],
    },
    "hazard_raw.v0.1.json": {
        "scripts": ["pipeline/12_scores.py", "pipeline/hazard_build.py", "pipeline/hazard_math.py", "pipeline/ibtracs.py"],
        "step": "12_scores.py",
        "sources": ["lgd-district-list", "lgd-district-polygons", "district-crosswalk", "imd-gridded",
                    "cckp-era5-x0.25", "cckp-cmip6-x0.25", "ibtracs-ni"],
    },
    "cyclone_index.v0.1.json": {
        "scripts": ["pipeline/04_fetch_ibtracs.py", "pipeline/ibtracs.py"],
        "step": "04_fetch_ibtracs.py",
        "sources": ["ibtracs-ni", "lgd-district-list", "lgd-district-polygons", "district-crosswalk"],
    },
    "hazard_daily_events.v0.1.json": {
        "scripts": ["pipeline/13_event_windows.py", "pipeline/events.py"],
        "step": "13_event_windows.py",
        "sources": ["imd-gridded", "lgd-district-list", "lgd-district-polygons", "district-crosswalk"],
    },
}

SYNTHETIC_LABEL = "Synthetic, illustrative, not representative of any institution."
PORTFOLIO_SPEC = {
    "scripts": ["pipeline/20_synthetic_portfolio.py", "pipeline/synthetic.py", "src/config/synthetic.ts"],
    "step": "20_synthetic_portfolio.py (seed 42)",
    "sources": ["ghsl-pop-2020", "lgd-district-list", "lgd-district-polygons", "district-crosswalk", "imd-gridded", "ibtracs-ni"],
    "label": SYNTHETIC_LABEL,
}
OUTPUTS.update(
    {
        "synthetic/loans.v0.1.csv": PORTFOLIO_SPEC,
        "synthetic/policies.v0.1.csv": PORTFOLIO_SPEC,
        "synthetic/aggregated.v0.1.csv": PORTFOLIO_SPEC,
        "synthetic/README.md": PORTFOLIO_SPEC,
        "synthetic/dpd_history.v0.1.csv": {
            "scripts": ["pipeline/21_synthetic_dpd.py", "pipeline/synthetic.py", "src/config/synthetic.ts", "src/config/thresholds.ts"],
            "step": "21_synthetic_dpd.py (seed 7), after 20",
            "sources": ["imd-gridded", "ghsl-pop-2020", "lgd-district-list"],
            "label": SYNTHETIC_LABEL + " Planted heat effect (METHODOLOGY §12.5): a backtest on it is a method demo, not evidence.",
            "versioned": True,
        },
    }
)

TEMPLATE_SPEC = {
    "scripts": ["pipeline/25_templates.py", "src/data/templates.ts", "src/config/segments.ts"],
    "step": "25_templates.py, after 20 and 21",
    "sources": ["lgd-district-list", "lgd-district-polygons", "district-crosswalk"],
}
OUTPUTS.update(
    {
        f"templates/{name}": TEMPLATE_SPEC
        for name in ("loans_template.csv", "policies_template.csv", "aggregated_template.csv",
                     "dpd_history_template.csv", "district_codes.csv", "data_dictionary.md")
    }
)

IMD_SOURCE = {
    "id": "imd-gridded",
    "role": "observed baseline (1991-2020 hot days and very heavy rain days) and dated event windows (2023-2024)",
    "source": "India Meteorological Department, Pune: gridded daily rainfall and maximum temperature",
    "url": {
        "rain": "https://imdpune.gov.in/cmpg/Griddata/rainfall.php",
        "tmax": "https://imdpune.gov.in/cmpg/Griddata/maxtemp.php",
    },
    "client": "imdlib 0.4.0 (pipeline/01_fetch_imd.py)",
    "resolution": {"rain": "0.25 degree", "tmax": "1 degree"},
    "years": {
        "baseline": "1991-2020 (rain and tmax)",
        "event_windows": "2023 rain (1 Nov - 31 Dec), 2024 tmax (1 Mar - 31 Jul)",
        "monthly_hot_days": "tmax 2023-2024",
        "cached_on_pipeline_machine": "1991-2025 (1991-2024 task 1.2; 2025 added 2026-12-26, data v0.1.1)",
        "not_published": "2026: IMD returned an empty file on 2026-12-26 (the archive holds complete years only); "
        "2026 days will come from ERA5, provisional (DATA.md §2.1)",
    },
    "provisional": "None. IMD publishes a year only when complete, so no cached IMD year is partial.",
    "added_2025": {
        "download_date": "2026-12-26",
        "rain_2025_grd_sha256": "b4fa5ffb389496c0fa7d5a468d1cb47e4db0bcabcd11be4f273c0e6cfa7d611d",
        "tmax_2025_grd_sha256": "673775eafe685d180c5d7a19018287599697a3f6800332470ab27ca512bd4b88",
        "checks": "365 days each; land-cell share and value ranges match 2024 (pipeline/qa/data_refresh_v0.1.1.md)",
    },
    "download_date": "2026-12-16",
    "cached_files": "pipeline/cache/archive/{rain,tmax}/YYYY.grd (gitignored)",
    "citation": (
        "Pai, D. S., et al. (2014): Development of a new high spatial resolution (0.25 x 0.25 degree) long period "
        "(1901-2010) daily gridded rainfall data set over India. Mausam 65(1), 1-18. Srivastava, A. K., et al. (2009): "
        "Development of a high resolution daily gridded temperature data set (1969-2005) for the Indian region. "
        "Atmos. Sci. Lett. 10, 249-254. India Meteorological Department, Pune."
    ),
    "licence": (
        "Not stated on the download pages. Free download from IMD Pune for the gridded products; cite as above and "
        "attribute IMD. Open item: confirm IMD's terms before any commercial or pilot use."
    ),
}

ERA5_SOURCE = {
    "id": "era5-open-meteo",
    "role": "provisional daily Tmax and rainfall at district centroids for the days after the last complete IMD year "
    "(inputs for the acute method and event presets; not used for any score)",
    "source": "ERA5 reanalysis (Copernicus Climate Change Service) via the Open-Meteo historical weather API",
    "url": "https://archive-api.open-meteo.com/v1/archive",
    "client": "pipeline/06_fetch_era5_recent.py (model era5, daily temperature_2m_max and precipitation_sum, Asia/Kolkata)",
    "status_label": "reanalysis, provisional",
    "window": "2026-01-01 to about 6 days before the fetch date",
    "plan": "773 district centroids x 2026-01-01 to the latest ERA5 day, about 19,500 call-units, three days of the free quota",
    "cached_files": "pipeline/cache/era5_recent/ (gitignored); report pipeline/qa/era5_recent_report.md",
    "licence": "Open-Meteo free tier: non-commercial use, data CC BY 4.0, attribute 'Weather data by Open-Meteo.com'. "
    "ERA5: Copernicus licence, attribute C3S.",
    "caveats": "Centroid cell, not a district area mean; ERA5 differs in level from IMD, so anomalies need an ERA5 "
    "normal or a bias correction; the last days are ERA5T and can be revised. Replace with IMD 2026 when published.",
}

def era5_source(ledger: Path = ROOT / "pipeline" / "cache" / "era5_recent" / "ledger.json") -> dict | None:
    """The ERA5 entry, only once something was fetched: its dates and units come from the fetch ledger."""
    if not ledger.exists():
        return None
    used = json.loads(ledger.read_text(encoding="utf-8"))
    if not used:
        return None
    cache = ledger.parent
    cached = sum(1 for path in cache.glob("*.json") if path.name != ledger.name)
    return {
        **ERA5_SOURCE,
        "download_date": min(used),
        "last_download_date": max(used),
        "call_units_by_day": used,
        "districts_cached": cached,
        "table": "pipeline/cache/era5_recent/era5_district_daily.csv.gz" if (cache / "era5_district_daily.csv.gz").exists() else None,
    }


IBTRACS_RECHECK = {
    "checked_on": "2026-12-26",
    "server_last_modified_on_check": "Thu, 24 Dec 2026 10:02:58 GMT",
    "recheck_result": "Byte-identical to the 2026-12-16 download (same SHA-256); the cyclone index recomputes with "
    "0 differences over 773 districts.",
    "last_fix": "2026-12-11 06:00 UTC",
    "recent_storms": {
        "file": "pipeline/reference/ibtracs_storms_2025_2026.json",
        "storms": "22: 17 in 2025 (best track), 5 in 2026 (PROVISIONAL tracks, JTWC wind only)",
        "use": "Candidates for replay and backtest presets once the acute method is in METHODOLOGY.md; "
        "not in the chronic index (1980-2024)",
    },
}

LICENCE_FILL = {
    "lgd-crosscheck": "Not recorded. Used only to cross-check codes and names; nothing from it is redistributed.",
    "district-crosswalk": (
        "Project reference file compiled by the product owner from public government notifications and news reports; "
        "no third-party data copied."
    ),
}


def rel(path: Path) -> str:
    return path.relative_to(PUBLIC).as_posix()


def public_files() -> list[Path]:
    """Every file under public/data (sub-folders included) except the manifest itself."""
    return sorted(path for path in PUBLIC.rglob("*") if path.is_file() and path.name not in SKIP)


def lf_bytes(path: Path) -> bytes:
    return path.read_bytes().replace(b"\r\n", b"\n")


def run(command: list[str]) -> str:
    try:
        return subprocess.run(command, cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "unavailable"


def last_commit(paths: list[str]) -> str:
    return run(["git", "log", "-1", "--format=%h", "--", *paths])


def records(path: Path, payload) -> dict:
    if not isinstance(payload, dict):
        return {}
    if "districts" in payload:
        rows = payload["districts"]
        out = {"records": len(rows)}
        if rows and "on_lgd_master" in rows[0]:
            out["lgd_master_districts"] = sum(1 for row in rows if row["on_lgd_master"])
        return out
    if "features" in payload:
        return {"records": len(payload["features"])}
    if payload.get("type") == "Topology":
        return {"records": sum(len(obj.get("geometries", [])) for obj in payload["objects"].values())}
    if "district_codes" in payload:
        return {"records": len(payload["district_codes"]), "days": sum(len(w["days"]) for w in payload["windows"])}
    return {}


def toolchain() -> dict:
    packages = {}
    mismatches = []
    for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines():
        match = re.match(r"^([A-Za-z0-9_.-]+)==([^\s#]+)", line.strip())
        if not match:
            continue
        name, pinned = match.groups()
        try:
            installed = metadata.version(name)
        except metadata.PackageNotFoundError:
            installed = "not installed"
        packages[name] = installed
        if installed != pinned:
            mismatches.append(f"{name} pinned {pinned}, installed {installed}")
    return {
        "python": platform.python_version(),
        "packages": packages,
        "requirements_mismatches": mismatches,
        "node": run(["node", "--version"]),
        "pnpm": run(["pnpm", "--version"]),
        "prettier": run(["pnpm", "exec", "prettier", "--version"]),
        "mapshaper": run(["npx", "--yes", "mapshaper", "-v"]).splitlines()[-1],
    }


def build_manifest() -> dict:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    version = methodology_version()
    sources = [source for source in manifest["sources"] if source["id"] not in ("imd-event-windows", IMD_SOURCE["id"])]
    sources = [source for source in sources if source["id"] != ERA5_SOURCE["id"]]
    sources.insert(next(i for i, s in enumerate(sources) if s["id"].startswith("cckp")), IMD_SOURCE)
    era5 = era5_source()
    if era5:
        sources.insert(next(i for i, s in enumerate(sources) if s["id"].startswith("cckp")), era5)
    for source in sources:
        if source["id"] in LICENCE_FILL and "licence" not in source and "licence_note" not in source:
            source["licence"] = LICENCE_FILL[source["id"]]
        if source["id"] == "district-crosswalk":
            source.setdefault("compiled_on", "2026-12-16")
        if source["id"] == "ibtracs-ni":
            source.update(IBTRACS_RECHECK)
    source_ids = {source["id"] for source in sources}

    files = public_files()
    unknown = [rel(path) for path in files if rel(path) not in OUTPUTS]
    missing = [name for name in OUTPUTS if not (PUBLIC / name).exists()]
    if unknown or missing:
        raise SystemExit(f"Register every public/data file in OUTPUTS. Unknown: {unknown}; missing: {missing}")
    outputs = []
    for path in files:
        spec = OUTPUTS[rel(path)]
        bad = [sid for sid in spec["sources"] if sid not in source_ids]
        if bad:
            raise SystemExit(f"{path.name} names unknown sources {bad}")
        data = lf_bytes(path)
        if path.suffix in (".json", ".geojson"):
            payload = json.loads(data)
            counts = records(path, payload)
            file_version = payload.get("methodology_version") if isinstance(payload, dict) else None
        else:
            counts = {"records": data.count(b"\n") - 1} if path.suffix == ".csv" else {}
            # CSVs carry no stamp: record the version they were generated under (the DPD depends on κ, §12.5).
            file_version = version if spec.get("versioned") else None
        if file_version is not None and file_version != version:
            raise SystemExit(f"{path.name} is methodology {file_version}, config is {version}: rebuild it first")
        outputs.append(
            {
                "file": f"public/data/{rel(path)}",
                "bytes_lf": len(data),
                "sha256_lf": hashlib.sha256(data).hexdigest(),
                "methodology_version": file_version,
                **counts,
                **({"label": spec["label"]} if "label" in spec else {}),
                "produced_by": spec["step"],
                "script_commit": last_commit(spec["scripts"]),
                "sources": spec["sources"],
            }
        )
    status = run(["git", "status", "--porcelain", "--", "pipeline", "src/config"])
    return {
        "methodology_version": version,
        "data_version": data_version(),
        "generated_on": date.today().isoformat(),
        "data_mode": "demo",
        "mock": False,
        "build": {
            "built_from_commit": run(["git", "rev-parse", "HEAD"]),
            "pipeline_and_config_clean": status == "",
            "note": "built_from_commit is the commit checked out when the files were generated; the files are committed on top of it.",
        },
        "lgd_master_as_of": "2026-12-16",
        "boundary_depiction": (
            "District polygons from LGD / Bharatmaps (Government of India); the outer boundary includes the areas the "
            "polygon file codes 0 (Muzaffarabad, Mirpur), kept as map outline only (ADR-025). RULES.md §9."
        ),
        "sources": sources,
        "outputs": outputs,
        "toolchain": toolchain(),
    }


def main() -> int:
    # Format what the commit hook formats (lint-staged "*.json") so the hash matches the committed bytes.
    targets = [str(path) for path in PUBLIC.iterdir() if path.suffix == ".json" and path.name not in SKIP]  # lint-staged "*.{css,json}"
    subprocess.run(["pnpm", "exec", "prettier", "--write", *targets], cwd=ROOT, check=True, capture_output=True)
    manifest = build_manifest()
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    subprocess.run(["pnpm", "exec", "prettier", "--write", str(MANIFEST)], cwd=ROOT, check=True, capture_output=True)
    for output in manifest["outputs"]:
        print(f"{output['file']:<48} {output['bytes_lf']:>10,} {output['sha256_lf'][:12]} {output.get('records', '')}")
    if manifest["toolchain"]["requirements_mismatches"]:
        print("requirements mismatches:", manifest["toolchain"]["requirements_mismatches"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
