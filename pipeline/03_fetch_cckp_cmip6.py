"""Download the CCKP CMIP6 climatologies and crop each one to India.

    pipeline/.venv/Scripts/python.exe pipeline/03_fetch_cckp_cmip6.py
"""

from __future__ import annotations

import logging
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from cckp_fetch import (
    CACHE_DIR,
    MANIFEST,
    QA_DIR,
    FetchStopped,
    catalog,
    fetch_all,
    record_manifest,
    save_hd40_compare,
)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    specs = [item for item in catalog() if item.collection == "cmip6-x0.25"]
    results: list[dict] = []
    stopped = None
    try:
        results = fetch_all(specs, CACHE_DIR)
    except FetchStopped as exc:
        stopped = exc
        results = exc.done
        logging.getLogger("cckp").error("%s", exc)
    if results:
        record_manifest(results, MANIFEST, date.today())
    if stopped is None and all(item["status"] != "crop_failed" for item in results):
        plot = save_hd40_compare(CACHE_DIR, QA_DIR)
        logging.getLogger("cckp").info("plot %s", plot)
    return 1 if stopped else 0


if __name__ == "__main__":
    sys.exit(main())
