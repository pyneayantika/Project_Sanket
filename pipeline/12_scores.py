"""Build district hazard scores and the QA report.

Runs the baseline (IMD 1991–2020), the CCKP delta, and the scores. Cyclone is
omitted until IBTrACS is available. Does not commit.

    pipeline/.venv/Scripts/python.exe pipeline/12_scores.py
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from hazard_build import build, write_outputs


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    write_outputs(build())
    return 0


if __name__ == "__main__":
    sys.exit(main())
