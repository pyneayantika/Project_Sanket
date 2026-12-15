"""Download the CCKP ERA5 hd40 climatology for 1991–2020 and crop it to India.

    pipeline/.venv/Scripts/python.exe pipeline/02_fetch_cckp_era5.py
"""

from __future__ import annotations

import logging
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from cckp_fetch import CACHE_DIR, MANIFEST, FetchStopped, catalog, fetch_all, record_manifest


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    specs = [item for item in catalog() if item.collection == "era5-x0.25"]
    try:
        results = fetch_all(specs, CACHE_DIR)
    except FetchStopped as exc:
        logging.getLogger("cckp").error("%s", exc)
        return 1
    record_manifest(results, MANIFEST, date.today())
    for result in results:
        logging.getLogger("cckp").info(
            "%s %s problems=%s",
            result["status"],
            result["file"].name,
            result["problems"],
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
