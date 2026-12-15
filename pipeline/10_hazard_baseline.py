"""Baseline stage of the district hazard build.

The baseline, the future delta, and the scores are one calculation because the
future score is the future raw value placed on the baseline distribution.
Running this script runs that whole calculation, same as pipeline/12_scores.py.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from importlib import import_module

if __name__ == "__main__":
    sys.exit(import_module("12_scores").main())
