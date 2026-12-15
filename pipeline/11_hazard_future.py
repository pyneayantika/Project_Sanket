"""Future-delta stage of the district hazard build.

See pipeline/10_hazard_baseline.py. This script runs the same calculation.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from importlib import import_module

if __name__ == "__main__":
    sys.exit(import_module("12_scores").main())
