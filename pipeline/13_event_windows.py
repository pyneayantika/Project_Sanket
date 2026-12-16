"""Dated daily district hazard for the backtest and event presets (ROADMAP 1.8, DATA.md §3.6).

Windows (IMD gridded, cached by `01_fetch_imd.py`):
- `heat_2024`: daily Tmax, 1 Mar – 31 Jul 2024 (IMD 1° Tmax)
- `chennai_floods_2023`: daily rainfall, 1 Nov – 31 Dec 2023 (IMD 0.25° rain)

Also monthly hot-day counts (Tmax ≥ HAZARD.hotDayTmaxC) per district for 2023-01 to 2024-12
and the 1991–2020 mean for each calendar month, for the synthetic DPD generator (METHODOLOGY §12.5).

Each day is a record with its `date`, so the backtest loader can drop anything after `as_of`
(METHODOLOGY §12.1). Districts, polygons and inheritance follow the crosswalk (ADR-025).
Thresholds are read from `src/config/thresholds.ts`.

Writes:
    public/data/hazard_daily_events.v0.1.json
    pipeline/qa/events_report.md, pipeline/qa/events_heat_2024.png, pipeline/qa/events_rain_2023.png

    pipeline/.venv/bin/python pipeline/13_event_windows.py
"""

from __future__ import annotations

import json
import logging
import re
import sys
from datetime import date
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

import imdlib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

import events as ev
from hazard_build import IMD_CACHE, KM_PER_DEGREE, PUBLIC, QA, load_districts
from hazard_zonal import INDIA_ALBERS, cell_weights, nearest_cell
from ts_config import event_thresholds, methodology_version

log = logging.getLogger("events")

OUTPUT = PUBLIC / "hazard_daily_events.v0.1.json"
REPORT = QA / "events_report.md"
WINDOWS = (
    {
        "id": "heat_2024",
        "label": "North India heatwave 2024",
        "peril": "heat",
        "variable": "tmax",
        "unit": "degC",
        "start": date(2024, 3, 1),
        "end": date(2024, 7, 31),
        "season_start": "2024-04-01",  # BACKTEST.heatSeasonStart, chronic flag date
    },
    {
        "id": "chennai_floods_2023",
        "label": "Chennai floods Dec 2023",
        "peril": "rain",
        "variable": "rain",
        "unit": "mm/day",
        "start": date(2023, 11, 1),
        "end": date(2023, 12, 31),
        "season_start": "2023-10-01",  # BACKTEST.northeastMonsoonSeasonStart
    },
)
MONTHLY_YEARS = (2023, 2024)
CLIMATOLOGY_YEARS = range(1991, 2021)
# Pre-specified QA checks (district_code: name). Not fitted to the result.
CHENNAI = "568"
SOUTH_TN = {"594": "Thoothukkudi", "592": "Tirunelveli"}
HEAT_STATES = ("Rajasthan", "Uttar Pradesh", "Delhi")
COOL_CONTROL = {"567": "Wayanad"}


def load_year(variable: str, year: int):
    data = imdlib.load(variable, year, year, cache_dir=IMD_CACHE, offline=True, progress=False)
    dataset = data.get_xarray()
    field = np.asarray(dataset[variable].values, dtype=float)
    dates = [date.fromisoformat(str(value)[:10]) for value in dataset.time.values]
    lats = np.asarray(dataset.lat.values, dtype=float)
    lons = np.asarray(dataset.lon.values, dtype=float)
    dataset.close()
    return field, dates, lats, lons


def fill_cells(geometries, weights, field_mean: np.ndarray, lats, lons) -> tuple[list[int | None], dict[int, float]]:
    """Nearest finite cell within one grid step for districts with no finite cell inside (ADR-023)."""
    step_km = float(np.median(np.abs(np.diff(lats)))) * KM_PER_DEGREE
    index_field = np.where(np.isfinite(field_mean), np.arange(field_mean.size).reshape(field_mean.shape), np.nan)
    cells: list[int | None] = []
    distances: dict[int, float] = {}
    for position, (index, area) in enumerate(weights):
        usable = index.size and np.isfinite(field_mean.ravel()[index]).any() and (area > 0).any()
        if usable:
            cells.append(None)
            continue
        found, km = nearest_cell(geometries[position], index_field, lats, lons, max_km=step_km)
        cells.append(int(found) if np.isfinite(found) else None)
        if np.isfinite(found):
            distances[position] = round(km, 1)
    return cells, distances


def build() -> dict:
    reconciled = load_districts()
    analysis = reconciled.analysis
    geometries = list(analysis.to_crs(INDIA_ALBERS).geometry)
    codes = [str(code) for code in analysis["district_code"]]
    names = dict(zip(codes, analysis["district_name"]))
    states = dict(zip(codes, analysis["state_name"]))
    for item in reconciled.inherited:
        names[item["district_code"]] = item["district_name"]
        states[item["district_code"]] = item["state_name"]
    thresholds = event_thresholds()
    weight_cache: dict = {}

    def grid_weights(lats, lons):
        key = (len(lats), len(lons), round(float(lats[0]), 4), round(float(lons[0]), 4))
        if key not in weight_cache:
            weight_cache[key] = cell_weights(geometries, lats, lons)
        return weight_cache[key]

    def with_inherited(matrix: np.ndarray) -> dict[str, np.ndarray]:
        columns = {code: matrix[:, position] for position, code in enumerate(codes)}
        for item in reconciled.inherited:
            columns[item["district_code"]] = ev.inherit_series(columns, item["parents"])
        return columns

    windows = []
    fills: dict[str, dict] = {}
    for spec in WINDOWS:
        field, dates, lats, lons = load_year(spec["variable"], spec["start"].year)
        keep = [i for i, day in enumerate(dates) if spec["start"] <= day <= spec["end"]]
        field, dates = field[keep], [dates[i] for i in keep]
        weights = grid_weights(lats, lons)
        cells, distances = fill_cells(geometries, weights, np.nanmean(field, axis=0), lats, lons)
        matrix = ev.district_series(field, weights, cells)
        fills[spec["id"]] = {codes[position]: km for position, km in distances.items()}
        columns = with_inherited(matrix)
        log.info("%s: %d days, %d districts", spec["id"], len(dates), len(columns))
        windows.append({**spec, "dates": dates, "columns": columns})

    monthly: dict[str, dict[str, np.ndarray]] = {}
    for year in MONTHLY_YEARS:
        field, dates, lats, lons = load_year("tmax", year)
        weights = grid_weights(lats, lons)
        counts = ev.monthly_exceedance(field, dates, thresholds.hot_day_c)
        stack = np.stack([counts[month] for month in range(1, 13)])
        cells, _ = fill_cells(geometries, weights, np.nanmean(field, axis=0), lats, lons)
        columns = with_inherited(ev.district_series(stack, weights, cells))
        for month in range(12):
            monthly[f"{year}-{month + 1:02d}"] = {code: series[month] for code, series in columns.items()}

    totals = None
    for year in CLIMATOLOGY_YEARS:
        log.info("climatology tmax %s", year)
        field, dates, lats, lons = load_year("tmax", year)
        counts = ev.monthly_exceedance(field, dates, thresholds.hot_day_c)
        stack = np.stack([counts[month] for month in range(1, 13)])
        totals = stack if totals is None else totals + stack
    climatology_grid = totals / len(CLIMATOLOGY_YEARS)
    weights = grid_weights(lats, lons)
    cells, _ = fill_cells(geometries, weights, np.nanmean(climatology_grid, axis=0), lats, lons)
    climatology = with_inherited(ev.district_series(climatology_grid, weights, cells))

    order = sorted(climatology)
    return {
        "codes": order,
        "names": names,
        "states": states,
        "inherited": {item["district_code"]: item["parents"] for item in reconciled.inherited},
        "windows": windows,
        "monthly": monthly,
        "climatology": climatology,
        "fills": fills,
        "thresholds": thresholds,
    }


def _values(columns: dict[str, np.ndarray], codes: list[str], index: int, digits: int) -> list[float | None]:
    out = []
    for code in codes:
        value = columns[code][index]
        out.append(None if not np.isfinite(value) else round(float(value), digits))
    return out


def write_json(result: dict) -> None:
    codes = result["codes"]
    payload = {
        "methodology_version": methodology_version(),
        "source": "IMD gridded daily rainfall (0.25°) and maximum temperature (1°) via imdlib; area-weighted district means",
        "point_in_time_rule": "Each record carries its date. A backtest with as_of = D may use only records with date <= D (METHODOLOGY §12.1).",
        "district_codes": codes,
        "inherited_from": result["inherited"],
        "windows": [
            {
                "id": window["id"],
                "label": window["label"],
                "peril": window["peril"],
                "variable": window["variable"],
                "unit": window["unit"],
                "start": window["start"].isoformat(),
                "end": window["end"].isoformat(),
                "chronic_flag_date": window["season_start"],
                "nearest_cell_fills": result["fills"][window["id"]],
                "days": [
                    {"date": day.isoformat(), "values": _values(window["columns"], codes, index, 1)}
                    for index, day in enumerate(window["dates"])
                ],
            }
            for window in result["windows"]
        ],
        "monthly_hot_days": {
            "threshold_c": result["thresholds"].hot_day_c,
            "unit": "days",
            "definition": "Days with Tmax >= threshold per grid cell, area-weighted district mean (as the baseline, METHODOLOGY §3.1)",
            "months": [
                {"month": month, "values": [None if not np.isfinite(columns[code]) else round(float(columns[code]), 3) for code in codes]}
                for month, columns in sorted(result["monthly"].items())
            ],
            "climatology_1991_2020": [
                {"month": f"{month:02d}", "values": _values(result["climatology"], codes, month - 1, 3)}
                for month in range(1, 13)
            ],
        },
    }
    OUTPUT.write_text(compact_lists(json.dumps(payload, indent=2, ensure_ascii=False)) + "\n", encoding="utf-8")


def compact_lists(text: str) -> str:
    """Put every list of scalars on one line (one line per day record). The file is excluded
    from Prettier (`.prettierignore`), which would otherwise put each value on its own line (3.5 MB)."""
    return re.sub(r"\[\s*([^\[\]{}]*?)\s*\]", lambda match: "[" + ", ".join(part.strip() for part in match.group(1).split(",")) + "]", text)


def checks(result: dict) -> list[tuple[str, str, bool]]:
    t = result["thresholds"]
    heat = next(window for window in result["windows"] if window["id"] == "heat_2024")
    rain = next(window for window in result["windows"] if window["id"] == "chennai_floods_2023")

    def peak(window, code, first, last):
        days = [i for i, day in enumerate(window["dates"]) if first <= day <= last]
        values = window["columns"][code][days]
        return float(np.nanmax(values)) if np.isfinite(values).any() else float("nan")

    out = []
    chennai = peak(rain, CHENNAI, date(2023, 12, 3), date(2023, 12, 5))
    out.append(("Chennai max daily rain 3–5 Dec 2023 ≥ Amber", f"{chennai:.1f} mm vs {t.rain_amber_mm:g}", chennai >= t.rain_amber_mm))
    south = {name: peak(rain, code, date(2023, 12, 17), date(2023, 12, 18)) for code, name in SOUTH_TN.items()}
    out.append((
        "Thoothukkudi or Tirunelveli max daily rain 17–18 Dec 2023 ≥ Red",
        ", ".join(f"{name} {value:.1f} mm" for name, value in south.items()) + f" vs {t.rain_red_mm:g}",
        max(south.values()) >= t.rain_red_mm,
    ))
    for state in HEAT_STATES:
        state_codes = [code for code in result["codes"] if result["states"].get(code) == state and code not in result["inherited"]]
        peaks = {code: peak(heat, code, date(2024, 5, 15), date(2024, 6, 20)) for code in state_codes}
        best = max(peaks, key=lambda code: peaks[code])
        out.append((
            f"{state}: a district with Tmax ≥ Red, 15 May – 20 Jun 2024",
            f"highest {result['names'][best]} {peaks[best]:.1f} °C vs {t.heat_red_c:g}",
            peaks[best] >= t.heat_red_c,
        ))
    # v0.3 acute rule (ADR-029): rain needs 1 day ≥ Amber, so Chennai flags on the day of the peak.
    flag = ev.acute_flag_dates(
        rain["columns"][CHENNAI][:, None], rain["dates"], t.rain_amber_mm, t.acute_min_days["rain"], t.acute_window_days
    )[0]
    out.append((
        "Chennai acute rain flag (v0.3 rule) by 4 Dec 2023",
        f"flag date {flag.isoformat() if flag else 'none'}",
        flag is not None and flag <= date(2023, 12, 4),
    ))
    for code, name in COOL_CONTROL.items():
        value = peak(heat, code, heat["start"], heat["end"])
        out.append((f"{name} (cool control): no day ≥ Amber in the heat window", f"max {value:.1f} °C vs {t.heat_amber_c:g}", value < t.heat_amber_c))
    return out


def write_report(result: dict, results: list[tuple[str, str, bool]]) -> None:
    t = result["thresholds"]
    codes = result["codes"]
    lines = [
        "# Event windows QA report (ROADMAP 1.8)",
        "",
        "Source: IMD gridded daily data (imdlib cache), area-weighted district means over the crosswalk-reconciled polygons"
        " (ADR-025); inherited districts take the parent mean. Output: `public/data/hazard_daily_events.v0.1.json`.",
        "",
        "## Contents",
        "",
    ]
    for window in result["windows"]:
        matrix = np.stack([window["columns"][code] for code in codes], axis=1)
        missing = [code for code in codes if not np.isfinite(window["columns"][code]).any()]
        lines.append(
            f"- `{window['id']}` ({window['label']}): {window['variable']} {window['start']} to {window['end']},"
            f" {len(window['dates'])} days × {len(codes)} districts; all-null districts: {len(missing)}"
            + (f" ({', '.join(result['names'][code] for code in missing)})" if missing else "")
            + f"; filled from the nearest cell within one grid step: {len(result['fills'][window['id']])}"
            + (" (" + ", ".join(f"{result['names'][code]} {km} km" for code, km in result['fills'][window['id']].items()) + ")" if result['fills'][window['id']] else "")
            + f". Range {np.nanmin(matrix):.1f} to {np.nanmax(matrix):.1f} {window['unit']}."
        )
    lines.append(
        f"- Monthly hot days (Tmax ≥ {t.hot_day_c:g} °C): {len(result['monthly'])} months (2023-01 to 2024-12) and the"
        " 1991–2020 mean per calendar month, same districts."
    )
    lines += ["", "## Checks (pre-specified, thresholds from `src/config/thresholds.ts`)", "", "| Check | Value | Result |", "|---|---|---|"]
    for name, value, ok in results:
        lines.append(f"| {name} | {value} | {'pass' if ok else 'FAIL'} |")

    # Consistency with the published baseline: Σ monthly climatology = annual IMD hot days.
    raw = {row["district_code"]: row for row in json.loads((PUBLIC / "hazard_raw.v0.1.json").read_text(encoding="utf-8"))["districts"]}
    diffs = []
    for code in codes:
        annual = raw.get(code, {}).get("heat", {}).get("imd_1991_2020")
        total = float(np.sum(result["climatology"][code]))
        if annual is not None and np.isfinite(total) and not raw[code].get("fills", {}).get("heat"):
            diffs.append(abs(total - annual))
    lines.append(
        f"| Σ monthly 1991–2020 hot days = published annual baseline | max |difference| {max(diffs):.4f} days over {len(diffs)} districts | {'pass' if max(diffs) < 0.01 else 'FAIL'} |"
    )

    lines += ["", "## Acute flags (METHODOLOGY §12.2, information)", ""]
    for window in result["windows"]:
        threshold = t.heat_amber_c if window["peril"] == "heat" else t.rain_amber_mm
        matrix = np.stack([window["columns"][code] for code in codes], axis=1)
        min_days = t.acute_min_days[window["peril"]]
        flags = ev.acute_flag_dates(matrix, window["dates"], threshold, min_days, t.acute_window_days)
        flagged = [(code, flag) for code, flag in zip(codes, flags) if flag is not None]
        by_state: dict[str, int] = {}
        for code, _flag in flagged:
            by_state[result["states"][code]] = by_state.get(result["states"][code], 0) + 1
        first = sorted(flagged, key=lambda item: item[1])[:5]
        lines.append(
            f"- `{window['id']}`: {len(flagged)} of {len(codes)} districts meet ≥ {min_days} day(s) ≥ {threshold:g} in"
            f" {t.acute_window_days} days. By state: "
            + ", ".join(f"{state} {count}" for state, count in sorted(by_state.items(), key=lambda item: -item[1])[:10])
            + ". Earliest: "
            + ", ".join(f"{result['names'][code]} {flag.isoformat()}" for code, flag in first)
            + "."
        )
    lines += [
        "",
        "## Notes",
        "",
        "- IMD Tmax is a 1° grid: daily district Tmax is smoothed, so station extremes (for example 2024 reports of 49–50 °C)"
        " read lower here. The Amber/Red thresholds are applied to these gridded means.",
        "- Each window carries one variable: Tmax for the heat window, rainfall for the flood window (the acute rule's peril).",
        "- Islands with no IMD cell within one grid step stay null; they are never set to 0 (ADR-023).",
        "",
        "![Heat 2024](events_heat_2024.png)",
        "",
        "![Rain 2023](events_rain_2023.png)",
        "",
    ]
    REPORT.write_text("\n".join(lines), encoding="utf-8")


def write_figures(result: dict) -> None:
    import geopandas as gpd

    shapes = gpd.read_file(PUBLIC / "districts.topo.json")
    t = result["thresholds"]
    for window, filename, cmap, focus in (
        (result["windows"][0], "events_heat_2024.png", "YlOrRd", ("Banda", "Uttar Pradesh")),
        (result["windows"][1], "events_rain_2023.png", "Blues", ("Chennai", "Tamil Nadu")),
    ):
        threshold = t.heat_amber_c if window["peril"] == "heat" else t.rain_amber_mm
        columns = window["columns"]
        days_over = {code: int(np.sum(np.nan_to_num(series, nan=-np.inf) >= threshold)) for code, series in columns.items()}
        shapes["days"] = shapes["district_code"].map(days_over)
        figure, (axis, series_axis) = plt.subplots(1, 2, figsize=(14, 7), gridspec_kw={"width_ratios": [1.1, 1]})
        shapes.plot(ax=axis, color="#eeeeee", linewidth=0)
        shapes.plot(ax=axis, column="days", cmap=cmap, linewidth=0, legend=True, legend_kwds={"shrink": 0.6, "label": f"days ≥ {threshold:g}"})
        axis.set_title(f"{window['label']}: days ≥ Amber ({window['start']} to {window['end']})")
        axis.set_axis_off()
        code = next(code for code, name in result["names"].items() if name == focus[0] and result["states"].get(code) == focus[1])
        series_axis.plot(window["dates"], columns[code], color="#1f4b6e")
        series_axis.axhline(threshold, color="#e69f00", linestyle="--", label="Amber")
        series_axis.axhline(t.heat_red_c if window["peril"] == "heat" else t.rain_red_mm, color="#c0392b", linestyle="--", label="Red")
        series_axis.set_title(f"{focus[0]} daily {window['variable']} ({window['unit']})")
        series_axis.legend()
        figure.autofmt_xdate()
        figure.tight_layout()
        figure.savefig(QA / filename, dpi=110)
        plt.close(figure)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    result = build()
    write_json(result)
    results = checks(result)
    write_figures(result)
    write_report(result, results)
    for name, value, ok in results:
        log.info("%-60s %s %s", name, value, "pass" if ok else "FAIL")
    return 0 if all(ok for *_rest, ok in results) else 1


if __name__ == "__main__":
    sys.exit(main())
