"""Fetch Open-Meteo historical daily temperature and precipitation.

Default window: 1991-01-01 through 2024-12-31, at the district sample points.
A trial is `--limit 5 --end 1991-03-11`. The full window is many days of quota;
the script stops at 8,000 weighted calls in a UTC day and can be run again.

    pipeline/.venv/Scripts/python.exe pipeline/02_fetch_openmeteo_hist.py --limit 5 --end 1991-03-11
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from openmeteo_fetch import (
    CACHE_DIR,
    DAILY_VARIABLES,
    HISTORICAL_URL,
    SAMPLE_POINTS,
    QuotaStop,
    batches,
    date_chunks,
    fetch_batch,
    load_points,
    make_session,
    max_days_at_unit_weight,
    response_shape,
)

ROOT = Path(__file__).resolve().parents[1]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, help="First N districts only")
    parser.add_argument("--start", default="1991-01-01")
    parser.add_argument("--end", default="2024-12-31")
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--shape", type=Path, help="Write a JSON summary of the last response")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)
    start = date.fromisoformat(args.start)
    end = date.fromisoformat(args.end)
    points = load_points(SAMPLE_POINTS, args.limit)
    window = max_days_at_unit_weight(len(DAILY_VARIABLES), 1)
    session = make_session(CACHE_DIR)
    shape = None
    failures = 0
    try:
        for chunk_start, chunk_end in date_chunks(start, end, window):
            for group in batches(points, args.batch_size):
                try:
                    payload = fetch_batch(
                        session,
                        HISTORICAL_URL,
                        group,
                        chunk_start,
                        chunk_end,
                        cache_dir=CACHE_DIR,
                    )
                except QuotaStop:
                    raise
                except Exception:
                    failures += 1
                    logging.getLogger("openmeteo").exception("historical request failed")
                    if failures >= 3:
                        raise
                    continue
                failures = 0
                shape = response_shape(payload)
    except QuotaStop as exc:
        logging.getLogger("openmeteo").error("%s", exc)
        return 0
    if shape is not None:
        print(json.dumps(shape, indent=2))
        if args.shape:
            args.shape.parent.mkdir(parents=True, exist_ok=True)
            args.shape.write_text(json.dumps(shape, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
