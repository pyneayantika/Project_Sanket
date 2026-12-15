"""Shared Open-Meteo client: batching, quota weight, cache, and resume.

Free non-commercial quotas are 600 weighted calls per minute, 5,000 per hour,
and 10,000 per day. Batching locations does not reduce the weight. This client
keeps each location at weight 1 by limiting the date window, spends at most
8,000 weighted calls per UTC day, and spaces live calls so a minute stays near
60. Responses are stored with requests-cache and are not charged again.
"""

from __future__ import annotations

import json
import logging
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests
import requests_cache

log = logging.getLogger("openmeteo")

HISTORICAL_URL = "https://archive-api.open-meteo.com/v1/archive"
CLIMATE_URL = "https://climate-api.open-meteo.com/v1/climate"
DAILY_VARIABLES = ("temperature_2m_max", "precipitation_sum")
CLIMATE_MODELS = (
    "CMCC_CM2_VHR4",
    "FGOALS_f3_H",
    "HiRAM_SIT_HR",
    "MRI_AGCM3_2_S",
    "EC_Earth3P_HR",
    "MPI_ESM1_2_XR",
    "NICAM16_8S",
)
DAILY_BUDGET = 8000
MINUTE_BUDGET = 60
ROOT = Path(__file__).resolve().parents[1]
SAMPLE_POINTS = ROOT / "public" / "data" / "district_sample_points.v0.1.geojson"
CACHE_DIR = ROOT / "pipeline" / "cache" / "openmeteo"


def location_weight(variables: int, models: int, days: int) -> float:
    """Open-Meteo weight for one location. Models multiply the variable count."""
    effective = variables * max(models, 1)
    return max(1.0, (effective / 10) * max(1.0, days / 14))


def max_days_at_unit_weight(variables: int, models: int) -> int:
    """Longest window that still pays only the minimum weight for one location.

    Below 14 days the formula floors the day term at 1, so a shorter window
    costs the same as 14 days. Above 14 days the cost grows with the day count.
    When the variable count is under 10, that growth stays at 1 until day 140/V.
    """
    effective = variables * max(models, 1)
    if effective >= 10:
        return 14
    return max(1, 140 // effective)


def date_chunks(start: date, end: date, window: int) -> list[tuple[date, date]]:
    if end < start:
        raise ValueError(f"{start} is after {end}")
    chunks = []
    cursor = start
    while cursor <= end:
        stop = min(end, cursor + timedelta(days=window - 1))
        chunks.append((cursor, stop))
        cursor = stop + timedelta(days=1)
    return chunks


def load_points(path: Path, limit_districts: int | None = None) -> list[dict]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    order: list[str] = []
    seen: set[str] = set()
    for feature in payload["features"]:
        code = str(feature["properties"]["district_code"])
        if code not in seen:
            seen.add(code)
            order.append(code)
    chosen = set(order if limit_districts is None else order[:limit_districts])
    points = []
    for feature in payload["features"]:
        props = feature["properties"]
        code = str(props["district_code"])
        if code not in chosen:
            continue
        points.append(
            {
                "district_code": code,
                "kind": props["kind"],
                "lat": float(props["lat"]),
                "lon": float(props["lon"]),
            }
        )
    return points


def batches(points: list[dict], size: int) -> list[list[dict]]:
    if size < 1:
        raise ValueError("batch size must be at least 1")
    return [points[index : index + size] for index in range(0, len(points), size)]


def response_shape(payload: object) -> dict:
    rows = payload if isinstance(payload, list) else [payload]
    first = rows[0] if rows else {}
    daily = first.get("daily", {}) if isinstance(first, dict) else {}
    time_axis = daily.get("time", [])
    return {
        "locations": len(rows),
        "days": len(time_axis),
        "first_day": time_axis[0] if time_axis else None,
        "last_day": time_axis[-1] if time_axis else None,
        "daily_keys": sorted(daily),
    }


class QuotaStop(RuntimeError):
    """The daily budget would be exceeded. Resume on a later UTC day."""


def _call_log(cache_dir: Path) -> Path:
    return cache_dir / "calls.jsonl"


def spent_today(cache_dir: Path, today: date | None = None) -> float:
    today = today or datetime.now(timezone.utc).date()
    path = _call_log(cache_dir)
    if not path.exists():
        return 0.0
    total = 0.0
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        if row.get("utc_day") == today.isoformat() and not row.get("cached"):
            total += float(row.get("cost") or 0)
    return total


def _append_log(cache_dir: Path, row: dict) -> None:
    path = _call_log(cache_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(row) + "\n")


def make_session(cache_dir: Path) -> requests_cache.CachedSession:
    cache_dir.mkdir(parents=True, exist_ok=True)
    return requests_cache.CachedSession(
        cache_name=str(cache_dir / "http"),
        backend="sqlite",
        expire_after=None,
        allowable_codes=(200,),
    )


def fetch_batch(
    session: requests_cache.CachedSession,
    url: str,
    points: list[dict],
    start: date,
    end: date,
    *,
    models: tuple[str, ...] = (),
    cache_dir: Path = CACHE_DIR,
    daily_budget: float = DAILY_BUDGET,
    sleep: bool = True,
) -> dict:
    days = (end - start).days + 1
    estimate = location_weight(len(DAILY_VARIABLES), len(models), days) * len(points)
    params = {
        "latitude": ",".join(f"{point['lat']:.5f}" for point in points),
        "longitude": ",".join(f"{point['lon']:.5f}" for point in points),
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "daily": ",".join(DAILY_VARIABLES),
        "timezone": "UTC",
    }
    if models:
        params["models"] = ",".join(models)
    prepared = session.prepare_request(requests.Request("GET", url, params=params))
    cache_key = session.cache.create_key(prepared)
    already_cached = session.cache.contains(key=cache_key)
    if not already_cached and spent_today(cache_dir) + estimate > daily_budget:
        raise QuotaStop(
            f"Daily budget of {daily_budget:.0f} weighted calls would be exceeded "
            f"(estimate {estimate:.1f}). Resume on the next UTC day."
        )
    response = session.get(url, params=params, timeout=120)
    cached = bool(getattr(response, "from_cache", False))
    cost = float(response.headers.get("X-RateLimit-Cost") or (0 if cached else estimate))
    if not cached and spent_today(cache_dir) + cost > daily_budget:
        # The request already ran. Record it, then stop before another one.
        _append_log(
            cache_dir,
            {
                "utc_day": datetime.now(timezone.utc).date().isoformat(),
                "url": url,
                "start": start.isoformat(),
                "end": end.isoformat(),
                "locations": len(points),
                "cost": cost,
                "cached": False,
                "status": response.status_code,
            },
        )
        raise QuotaStop(
            f"Daily budget of {daily_budget:.0f} weighted calls reached "
            f"(this response cost {cost})."
        )
    if response.status_code == 429:
        raise QuotaStop(response.text[:300])
    response.raise_for_status()
    _append_log(
        cache_dir,
        {
            "utc_day": datetime.now(timezone.utc).date().isoformat(),
            "url": url,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "locations": len(points),
            "models": len(models),
            "cost": 0 if cached else cost,
            "cached": cached,
            "status": response.status_code,
        },
    )
    log.info(
        "%s %s %s..%s locations=%s cost=%s cached=%s",
        "hit" if cached else "live",
        url.rsplit("/", 1)[-1],
        start,
        end,
        len(points),
        cost,
        cached,
    )
    if sleep and not cached and cost:
        time.sleep(cost * 60 / MINUTE_BUDGET)
    return response.json()
