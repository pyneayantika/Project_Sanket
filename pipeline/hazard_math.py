"""District hazard deltas and scores. METHODOLOGY.md §3.2–3.3.

No grid I/O. Zeros score 0. A future value above the baseline maximum scores 100
and is flagged. Heat is an additive change in hot days. Rain scales the IMD
very-heavy-rain count by the relative change in days above 50 mm, and uses the
wettest-day ratio when that reference is below 0.1 day.
"""

from __future__ import annotations

import numpy as np

RAIN_RATIO_FLOOR = 0.1

SCENARIOS = {
    "orderly": "ssp126",
    "delayed": "ssp245",
    "hothouse": "ssp370",
}
HORIZONS = {"2030": "2020-2039", "2050": "2040-2059"}
REFERENCE = "1995-2014"


def heat_future(imd_hot_days: float, model_period: float, model_reference: float) -> float:
    if not np.isfinite(imd_hot_days) or not np.isfinite(model_period) or not np.isfinite(model_reference):
        return float("nan")
    return float(max(0.0, imd_hot_days + (model_period - model_reference)))


def rain_future(
    imd_very_heavy_days: float,
    r50_period: float,
    r50_reference: float,
    rx1_period: float,
    rx1_reference: float,
) -> tuple[float, str]:
    """Return (future days, ratio source). Source is r50mm, rx1day, or unavailable."""
    if not np.isfinite(imd_very_heavy_days):
        return float("nan"), "unavailable"
    if np.isfinite(r50_reference) and r50_reference >= RAIN_RATIO_FLOOR and np.isfinite(r50_period):
        ratio = r50_period / r50_reference
        source = "r50mm"
    elif np.isfinite(rx1_reference) and rx1_reference > 0 and np.isfinite(rx1_period):
        ratio = rx1_period / rx1_reference
        source = "rx1day"
    else:
        return float("nan"), "unavailable"
    return float(max(0.0, imd_very_heavy_days * ratio)), source


def _reference(values: np.ndarray, exposed_only: bool) -> np.ndarray:
    """Finite baseline values; with `exposed_only`, only those > 0 (METHODOLOGY §3.2, cyclone, v0.2)."""
    finite = values[np.isfinite(values)]
    return finite[finite > 0] if exposed_only else finite


def baseline_scores(values: np.ndarray, exposed_only: bool = False) -> np.ndarray:
    """Percentile rank within the finite baseline values. Non-positive values score 0.

    `exposed_only` ranks among the districts with a value > 0 (cyclone, v0.2), so a
    district with any exposure is not lifted above every zero district.
    """
    values = np.asarray(values, dtype=float)
    finite = _reference(values, exposed_only)
    scores = np.full(values.shape, np.nan)
    if finite.size == 0:
        return scores
    for index, value in enumerate(values):
        if not np.isfinite(value):
            continue
        if value <= 0:
            scores[index] = 0.0
        else:
            scores[index] = _bounded(100.0 * float(np.mean(finite <= value)))
    return scores


def future_score(value: float, baseline: np.ndarray, exposed_only: bool = False) -> tuple[float, bool]:
    """Score a future raw value on the baseline distribution (exposed districts only with `exposed_only`)."""
    baseline = np.asarray(baseline, dtype=float)
    finite = _reference(baseline, exposed_only)
    if not np.isfinite(value) or finite.size == 0:
        return float("nan"), False
    if value <= 0:
        return 0.0, False
    exceeds = bool(value > float(np.max(finite)))
    if exceeds:
        return 100.0, True
    return _bounded(100.0 * float(np.mean(finite <= value))), False


def _bounded(score: float) -> float:
    """METHODOLOGY §3.2: H = min(100, …), floored at 0."""
    return float(min(100.0, max(0.0, score)))


def confidence_from_cells(cell_count: int) -> str:
    if cell_count >= 3:
        return "high"
    if cell_count >= 1:
        return "medium"
    return "low"
