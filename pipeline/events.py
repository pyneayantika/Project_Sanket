"""Dated daily district hazard for the event windows (ROADMAP 1.8, DATA.md §3.6).

Pure array functions; `13_event_windows.py` does the I/O. District values use the
same area-weighted cell means as the baseline (METHODOLOGY §3.1). A district with
no finite cell inside its polygon takes the nearest finite cell within one grid
step (ADR-023); otherwise its series is null. Inherited districts (ADR-025) take
the mean of their parents, null if any parent is null.
"""

from __future__ import annotations

from datetime import date

import numpy as np


def district_series(
    daily: np.ndarray, weights: list[tuple[np.ndarray, np.ndarray]], fill_cells: list[int | None]
) -> np.ndarray:
    """(days, lat, lon) → (days, districts). Area-weighted mean of finite cells per day.

    `fill_cells[d]` is a flat cell index used when district d has no usable cell, or None.
    """
    days = daily.shape[0]
    flat = daily.reshape(days, -1)
    out = np.full((days, len(weights)), np.nan)
    for d, (index, area) in enumerate(weights):
        if index.size:
            values = flat[:, index]
            ok = np.isfinite(values) & np.isfinite(area) & (area > 0)
            total = (ok * area).sum(axis=1)
            with np.errstate(invalid="ignore", divide="ignore"):
                out[:, d] = np.where(total > 0, np.nansum(np.where(ok, values, 0.0) * area, axis=1) / total, np.nan)
        if np.all(np.isnan(out[:, d])) and fill_cells[d] is not None:
            out[:, d] = flat[:, fill_cells[d]]
    return out


def inherit_series(columns: dict[str, np.ndarray], parents: list[str]) -> np.ndarray:
    """Mean of the parents' series; NaN wherever any parent is NaN."""
    return np.mean(np.stack([columns[code] for code in parents]), axis=0)


def monthly_exceedance(daily: np.ndarray, dates: list[date], threshold: float) -> dict[int, np.ndarray]:
    """Per calendar month: per-cell count of days ≥ threshold, NaN where the cell has no data that month."""
    months = np.array([day.month for day in dates])
    result = {}
    for month in range(1, 13):
        chunk = daily[months == month]
        if chunk.shape[0] == 0:
            continue
        valid = np.isfinite(chunk).any(axis=0)
        count = (np.nan_to_num(chunk, nan=-np.inf) >= threshold).sum(axis=0).astype(float)
        result[month] = np.where(valid, count, np.nan)
    return result


def acute_flag_dates(series: np.ndarray, dates: list[date], threshold: float, min_days: int, window: int) -> list[date | None]:
    """METHODOLOGY §12.2 acute rule per district: first date with ≥ `min_days` days ≥ threshold in a
    rolling `window`-day window ending that day. Uses only days up to and including that date."""
    hits = np.nan_to_num(series, nan=-np.inf) >= threshold
    flags: list[date | None] = []
    for d in range(series.shape[1]):
        flagged = None
        for t in range(len(dates)):
            if hits[max(0, t - window + 1) : t + 1, d].sum() >= min_days:
                flagged = dates[t]
                break
        flags.append(flagged)
    return flags
