"""Daily ERA5 Tmax and rainfall at district centroids for the months IMD has not published yet.

DATA.md §2.1 · V1-PLAN A2/A3. IMD gridded files exist for complete years only (latest: 2025,
checked 2026-12-26). From 1 January of the first unpublished year to the latest ERA5 day,
this script fetches ERA5 (0.25°) from the Open-Meteo historical API for each district
centroid. Every value is labelled "reanalysis, provisional": ERA5's last days are the
preliminary ERA5T stream, and a centroid value is not an area mean like the IMD districts.

Not used for any score. The chronic baseline stays IMD 1991–2020 (METHODOLOGY.md §2); these
days are inputs for the acute method and event presets once METHODOLOGY.md defines them.

Free tier (non-commercial, CC BY 4.0, "Weather data by Open-Meteo.com"): 10,000 call-units a
day, 5,000 an hour, 600 a minute. One unit is one location for up to 14 days and up to 10
variables. The run keeps under a daily budget, paces itself under the hour and minute caps,
writes one cache file per district and resumes where it stopped, so a full year
(~773 districts × 26 units ≈ 20,000) takes two days of quota.

    pipeline/.venv/bin/python pipeline/06_fetch_era5_recent.py --dry-run
    pipeline/.venv/bin/python pipeline/06_fetch_era5_recent.py          # run again the next day

Writes (gitignored cache):
    pipeline/cache/era5_recent/<district_code>.json, ledger.json
    pipeline/cache/era5_recent/era5_district_daily.csv.gz (when every district is cached)
    pipeline/qa/era5_recent_report.md
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import logging
import math
import sys
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

import requests

ROOT = Path(__file__).resolve().parents[1]
SCORES = ROOT / "public" / "data" / "hazard_scores.v0.1.json"
CACHE = ROOT / "pipeline" / "cache" / "era5_recent"
LEDGER = CACHE / "ledger.json"
OUTPUT = CACHE / "era5_district_daily.csv.gz"
REPORT = ROOT / "pipeline" / "qa" / "era5_recent_report.md"

URL = "https://archive-api.open-meteo.com/v1/archive"
MODEL = "era5"
VARIABLES = ("temperature_2m_max", "precipitation_sum")
TIMEZONE = "Asia/Kolkata"
SOURCE = "ERA5 reanalysis (Copernicus) via Open-Meteo historical API"
STATUS = "reanalysis, provisional"
ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0); ERA5: Copernicus Climate Change Service"

# First day IMD has not published (the cache holds complete IMD years through 2025).
FIRST_UNPUBLISHED_DAY = date(2026, 1, 1)
# ERA5 reaches about 5 days behind today; one more day of margin.
ERA5_LAG_DAYS = 6

# Free-tier caps, and the share of them this run will use.
DAY_CAP, HOUR_CAP, MINUTE_CAP = 10_000, 5_000, 600
DAY_BUDGET = 9_000  # leave room for the app's own forecast calls and retries
BATCH = 20  # locations per request
MAX_FAILURES = 3

log = logging.getLogger("era5_recent")


@dataclass(frozen=True)
class District:
    code: str
    lat: float
    lon: float


def units_for(locations: int, days: int, variables: int = len(VARIABLES)) -> float:
    """Open-Meteo call-units: per location, ×1 per 14 days and ×1 per 10 variables (at least 1 each)."""
    if locations < 1 or days < 1:
        raise ValueError("A request needs at least one location and one day")
    return locations * max(1.0, days / 14) * max(1.0, variables / 10)


def default_end(today: date) -> date:
    return today - timedelta(days=ERA5_LAG_DAYS)


def load_districts(path: Path = SCORES) -> list[District]:
    rows = json.loads(path.read_text(encoding="utf-8"))["districts"]
    out = []
    for row in rows:
        centroid = row.get("centroid")
        if centroid:
            lon, lat = centroid  # stored [lon, lat], as the app uses it
            out.append(District(str(row["district_code"]), round(float(lat), 4), round(float(lon), 4)))
    return sorted(out, key=lambda d: d.code)


def cache_path(cache: Path, code: str) -> Path:
    return cache / f"{code}.json"


def is_cached(cache: Path, code: str, start: date, end: date) -> bool:
    path = cache_path(cache, code)
    if not path.exists():
        return False
    meta = json.loads(path.read_text(encoding="utf-8"))
    return meta.get("start") == start.isoformat() and meta.get("end") == end.isoformat()


def batches(items: list[District], size: int) -> list[list[District]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


def request_params(group: list[District], start: date, end: date) -> dict[str, str]:
    return {
        "latitude": ",".join(f"{d.lat:.4f}" for d in group),
        "longitude": ",".join(f"{d.lon:.4f}" for d in group),
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "daily": ",".join(VARIABLES),
        "models": MODEL,
        "timezone": TIMEZONE,
    }


def parse_response(payload: object, group: list[District], start: date, end: date) -> dict[str, dict]:
    """One record per district. A single location comes back as an object, several as a list."""
    items = payload if isinstance(payload, list) else [payload]
    if len(items) != len(group):
        raise ValueError(f"Expected {len(group)} locations, got {len(items)}")
    want = (end - start).days + 1
    out = {}
    for district, item in zip(group, items):
        daily = item["daily"]
        days, tmax, rain = daily["time"], daily["temperature_2m_max"], daily["precipitation_sum"]
        if not (len(days) == len(tmax) == len(rain) == want):
            raise ValueError(f"District {district.code}: {len(days)} days, expected {want}")
        if days[0] != start.isoformat() or days[-1] != end.isoformat():
            raise ValueError(f"District {district.code}: days {days[0]}–{days[-1]}, expected {start}–{end}")
        out[district.code] = {
            "district_code": district.code,
            "lat": district.lat,
            "lon": district.lon,
            "grid_lat": item.get("latitude"),
            "grid_lon": item.get("longitude"),
            "start": start.isoformat(),
            "end": end.isoformat(),
            "model": MODEL,
            "source": SOURCE,
            "status": STATUS,
            "time": days,
            "tmax_c": tmax,
            "precip_mm": rain,
        }
    return out


class Ledger:
    """Call-units used per UTC day, kept on disk so a second run the same day knows what is left."""

    def __init__(self, path: Path, now: Callable[[], datetime]):
        self.path, self.now = path, now
        self.data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        self.recent: list[tuple[float, float]] = []  # (timestamp, units) for the hour and minute caps

    def _today(self) -> str:
        return self.now().date().isoformat()

    def used_today(self) -> float:
        return float(self.data.get(self._today(), 0.0))

    def used_within(self, seconds: float) -> float:
        cutoff = self.now().timestamp() - seconds
        return sum(u for t, u in self.recent if t >= cutoff)

    def wait_for(self, units: float) -> float:
        """Seconds to wait before spending `units` without passing the hour or minute cap."""
        for window, cap in ((60, MINUTE_CAP), (3600, HOUR_CAP)):
            if self.used_within(window) + units > cap * 0.9:
                oldest = min((t for t, _ in self.recent if t >= self.now().timestamp() - window), default=None)
                if oldest is not None:
                    return max(0.0, oldest + window - self.now().timestamp() + 1)
        return 0.0

    def spend(self, units: float) -> None:
        self.recent.append((self.now().timestamp(), units))
        self.data[self._today()] = round(self.used_today() + units, 2)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.data, indent=1), encoding="utf-8")


def fetch(
    districts: list[District],
    start: date,
    end: date,
    cache: Path,
    *,
    budget: float = DAY_BUDGET,
    batch: int = BATCH,
    get: Callable[[dict[str, str]], object] | None = None,
    sleep: Callable[[float], None] = time.sleep,
    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> dict[str, int | float | bool]:
    """Fetch every district not cached for start–end, within today's budget. Returns a summary."""
    if get is None:
        get = _http_get
    cache.mkdir(parents=True, exist_ok=True)
    ledger = Ledger(cache / LEDGER.name, now)
    todo = [d for d in districts if not is_cached(cache, d.code, start, end)]
    days = (end - start).days + 1
    fetched, failures, stopped_for_budget = 0, 0, False
    for group in batches(todo, batch):
        units = units_for(len(group), days)
        if ledger.used_today() + units > budget:
            stopped_for_budget = True
            log.info("daily budget reached (%.0f of %.0f units); run again tomorrow", ledger.used_today(), budget)
            break
        pause = ledger.wait_for(units)
        if pause:
            log.info("pausing %.0f s for the hour/minute cap", pause)
            sleep(pause)
        try:
            records = parse_response(get(request_params(group, start, end)), group, start, end)
        except (requests.RequestException, ValueError, KeyError) as exc:
            failures += 1
            log.error("batch from %s failed (%s/%s): %s", group[0].code, failures, MAX_FAILURES, exc)
            if failures >= MAX_FAILURES:
                raise RuntimeError(f"Stopped after {failures} failed batches. Last error: {exc}") from exc
            continue
        ledger.spend(units)
        failures = 0
        for code, record in records.items():
            cache_path(cache, code).write_text(json.dumps(record), encoding="utf-8")
        fetched += len(group)
        log.info("cached %s districts (%.0f units today)", fetched, ledger.used_today())
    remaining = sum(1 for d in districts if not is_cached(cache, d.code, start, end))
    return {
        "fetched": fetched,
        "remaining": remaining,
        "units_today": ledger.used_today(),
        "stopped_for_budget": stopped_for_budget,
    }


def _http_get(params: dict[str, str]) -> object:
    response = requests.get(URL, params=params, timeout=120)
    if response.status_code == 429:
        raise requests.RequestException("429: Open-Meteo rate limit reached")
    response.raise_for_status()
    return response.json()


def write_table(districts: list[District], start: date, end: date, cache: Path, out: Path) -> int:
    """District × day table, one row per day, every row labelled provisional. Returns the row count."""
    rows = 0
    with gzip.open(out, "wt", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["district_code", "date", "tmax_c", "precip_mm", "source", "status"])
        for d in districts:
            record = json.loads(cache_path(cache, d.code).read_text(encoding="utf-8"))
            for day, tmax, rain in zip(record["time"], record["tmax_c"], record["precip_mm"]):
                writer.writerow([d.code, day, "" if tmax is None else tmax, "" if rain is None else rain, "ERA5", STATUS])
                rows += 1
    return rows


def summarise(districts: list[District], cache: Path) -> dict[str, float | int]:
    tmax, rain, missing, cached = [], [], 0, 0
    for d in districts:
        path = cache_path(cache, d.code)
        if not path.exists():
            continue
        cached += 1
        record = json.loads(path.read_text(encoding="utf-8"))
        for t, r in zip(record["tmax_c"], record["precip_mm"]):
            if t is None or r is None:
                missing += 1
            if t is not None:
                tmax.append(t)
            if r is not None:
                rain.append(r)
    return {
        "cached": cached,
        "values": len(tmax) + len(rain),
        "missing_days": missing,
        "tmax_min": min(tmax) if tmax else math.nan,
        "tmax_max": max(tmax) if tmax else math.nan,
        "rain_max": max(rain) if rain else math.nan,
    }


def write_report(path: Path, districts: list[District], start: date, end: date, summary: dict, stats: dict, table_rows: int | None) -> None:
    lines = [
        "# ERA5 provisional days (district centroids)",
        "",
        f"- Window: {start} to {end} ({(end - start).days + 1} days): the months after the last complete IMD year (2025).",
        f"- Source: {SOURCE}, model `{MODEL}`, daily `{', '.join(VARIABLES)}`, time zone {TIMEZONE}.",
        f"- Status of every value: **{STATUS}**. Not used for any score; the chronic baseline stays IMD 1991–2020.",
        f"- Attribution: {ATTRIBUTION}.",
        f"- Districts with a centroid: {len(districts)}; cached: {stats['cached']}; remaining: {summary['remaining']}.",
        f"- Call-units used today: {summary['units_today']:.0f} of the {DAY_BUDGET:,} budget (free cap {DAY_CAP:,}).",
        "",
        "## Checks",
        "",
        "| Check | Result |",
        "|---|---|",
        f"| Tmax range (°C) | {stats['tmax_min']:.1f} to {stats['tmax_max']:.1f} |",
        f"| Largest daily rain (mm) | {stats['rain_max']:.1f} |",
        f"| District-days with a missing value | {stats['missing_days']} |",
        f"| Table rows (district × day) | {table_rows if table_rows is not None else 'not written: districts remain'} |",
        "",
        "## Caveats",
        "",
        "- A centroid value is one ERA5 cell (about 25 km), not an area mean like the IMD district series.",
        "- ERA5 and IMD differ in level, so an anomaly must use an ERA5 normal or a bias correction, not the IMD 1991–2020 normal directly. The acute method in METHODOLOGY.md has to choose.",
        "- The last days are ERA5T (preliminary) and can be revised; replace them with IMD 2026 when IMD publishes the year.",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start", type=date.fromisoformat, default=FIRST_UNPUBLISHED_DAY)
    parser.add_argument("--end", type=date.fromisoformat, help=f"Default: today − {ERA5_LAG_DAYS} days")
    parser.add_argument("--budget", type=float, default=DAY_BUDGET, help="Call-units to use today")
    parser.add_argument("--limit", type=int, help="Only the first N districts (a trial run)")
    parser.add_argument("--dry-run", action="store_true", help="Print the plan and its call-units; fetch nothing")
    args = parser.parse_args(argv)
    if args.budget > DAY_CAP:
        parser.error(f"--budget cannot exceed the free daily cap ({DAY_CAP})")
    return args


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)
    end = args.end or default_end(date.today())
    if end < args.start:
        log.error("End %s is before start %s", end, args.start)
        return 1
    districts = load_districts()
    if args.limit:
        districts = districts[: args.limit]
    days = (end - args.start).days + 1
    todo = [d for d in districts if not is_cached(CACHE, d.code, args.start, end)]
    total = units_for(len(todo), days) if todo else 0
    log.info("%s–%s (%s days); %s of %s districts to fetch ≈ %.0f units (%.1f days of budget)",
             args.start, end, days, len(todo), len(districts), total, total / args.budget if total else 0)
    if args.dry_run:
        return 0
    summary = fetch(districts, args.start, end, CACHE, budget=args.budget)
    table_rows = write_table(districts, args.start, end, CACHE, OUTPUT) if summary["remaining"] == 0 else None
    write_report(REPORT, districts, args.start, end, summary, summarise(districts, CACHE), table_rows)
    log.info("done: %s", summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
