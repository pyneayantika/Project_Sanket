"""Backtest metrics for the demo DPD history (METHODOLOGY §12.2–12.4), used to calibrate κ (ADR-032).

A reference implementation for the pipeline only; the app's engine implements the
same rules in TypeScript (Phase 2+). Point in time: acute flags use only daily
values dated on or before the flag date (events.acute_flag_dates).
"""

from __future__ import annotations

from datetime import date
from statistics import median

import numpy as np

from events import acute_flag_dates


def heat_flags(window: dict, codes: list[str], threshold: float, min_days: int, span: int) -> dict[str, date]:
    """Acute heat flag date per district code (only flagged districts)."""
    dates = [date.fromisoformat(day["date"]) for day in window["days"]]
    series = np.array([[np.nan if v is None else v for v in day["values"]] for day in window["days"]], dtype=float)
    flags = acute_flag_dates(series, dates, threshold, min_days, span)
    return {code: flag for code, flag in zip(codes, flags) if flag is not None}


def add_months(month: str, n: int) -> str:
    y, m = map(int, month.split("-"))
    index = y * 12 + (m - 1) + n
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def observation_months(start: date, first: int, last: int) -> list[str]:
    """Calendar months `first`..`last` after the month of `start` (§12.3)."""
    base = f"{start.year:04d}-{start.month:02d}"
    return [add_months(base, n) for n in range(first, last + 1)]


def evaluate(rows: list[dict], flags: dict[str, date], season_start: date, backtest: dict) -> dict:
    """District-level confusion, recall, precision, lift and median lead time (§12.3–12.4).

    `rows`: DPD history (segment, district_code, month, exposure_inr, dpd30_rate).
    Window: months 1–3 after the flag date; for an unflagged district, after the season start (v0.4).
    A district is stressed if any segment holding ≥ 5% of its lending exposure is stressed.
    """
    tau = backtest["stressThresholdPp"]
    rate: dict[tuple, float] = {}
    exposure: dict[tuple, int] = {}
    last_month = max(r["month"] for r in rows)
    for r in rows:
        rate[(r["segment"], r["district_code"], r["month"])] = float(r["dpd30_rate"])
        if r["month"] == last_month:
            exposure[(r["segment"], r["district_code"])] = int(r["exposure_inr"])
    by_district: dict[str, list[str]] = {}
    total: dict[str, int] = {}
    for (segment, code), value in exposure.items():
        total[code] = total.get(code, 0) + value
    for (segment, code), value in exposure.items():
        if value >= backtest["districtSegmentExposureShare"] * total[code]:
            by_district.setdefault(code, []).append(segment)

    tp = fp = fn = tn = 0
    leads: list[float] = []
    tp_exposure = stressed_exposure = 0
    outcome: dict[str, str] = {}
    for code, segments in sorted(by_district.items(), key=lambda kv: int(kv[0])):
        start = flags.get(code, season_start)
        months = observation_months(start, backtest["observationWindowStartMonth"], backtest["observationWindowEndMonth"])
        first_stressed = None
        for month in months:
            for segment in segments:
                now = rate.get((segment, code, month))
                before = rate.get((segment, code, add_months(month, -12)))
                if now is not None and before is not None and (now - before) * 100 >= tau:
                    first_stressed = first_stressed or month
        stressed, flagged = first_stressed is not None, code in flags
        if stressed:
            stressed_exposure += total[code]
        if flagged and stressed:
            tp += 1
            tp_exposure += total[code]
            y, m = map(int, first_stressed.split("-"))
            leads.append(max(0.0, (date(y, m, 1) - flags[code]).days / 7))
            outcome[code] = "TP"
        elif flagged:
            fp += 1
            outcome[code] = "FP"
        elif stressed:
            fn += 1
            outcome[code] = "FN"
        else:
            tn += 1
            outcome[code] = "TN"
    precision = tp / (tp + fp) if tp + fp else None
    unflagged_rate = fn / (fn + tn) if fn + tn else 0
    return {
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "recall": tp / (tp + fn) if tp + fn else None,
        "precision": precision,
        "lift": precision / unflagged_rate if precision is not None and unflagged_rate else None,
        "median_lead_weeks": median(leads) if leads else None,
        "exposure_weighted_recall": tp_exposure / stressed_exposure if stressed_exposure else None,
        "outcome": outcome,
    }
