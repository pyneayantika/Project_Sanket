"""Calibrate the demo κ (METHODOLOGY §12.5, A-16) to backtest targets (ADR-032, methodology v0.4).

Targets set by the product owner for the 2024 heatwave demo backtest (acute heat
flag, §12.2): recall 65–80%, precision 50–70%, median lead time of a few weeks,
with the ε noise and non-climate shocks kept. One level factor λ scales the v0.3 κ
(MSME 0.12, 2W 0.10, consumer 0.04, home 0.01), so the documented relative
sensitivity of the segments is kept; λ is chosen nearest the middle of both target
bands on seed 7, then checked on 20 other seeds. The script reports; the chosen κ
is written into `src/config/thresholds.ts` by hand (a config change is reviewed).

Run after 20_synthetic_portfolio.py:
    pipeline/.venv/bin/python pipeline/22_calibrate_kappa.py
Writes pipeline/qa/kappa_calibration.md
"""

from __future__ import annotations

import copy
import csv
import json
import sys
from datetime import date
from pathlib import Path
from statistics import median

sys.path.insert(0, str(Path(__file__).resolve().parent))

from backtest_demo import evaluate, heat_flags
from synthetic import excess_hot_days, generate_dpd
from ts_config import event_thresholds, synthetic_config

ROOT = Path(__file__).resolve().parents[1]
EVENTS = ROOT / "public" / "data" / "hazard_daily_events.v0.1.json"
AGGREGATED = ROOT / "public" / "data" / "synthetic" / "aggregated.v0.1.csv"
REPORT = ROOT / "pipeline" / "qa" / "kappa_calibration.md"
V03_KAPPA = {"NBFC_MSME": 0.12, "NBFC_2W": 0.10, "NBFC_CONSUMER": 0.04, "HFC_HOME": 0.01}
RECALL, PRECISION, LEAD_WEEKS = (0.65, 0.80), (0.50, 0.70), (1.0, 8.0)
GRID = [1 + 0.25 * i for i in range(29)]  # λ 1.0 … 8.0
SEEDS = range(101, 121)


def run(config: dict, aggregated: list[dict], excess: dict, flags: dict, kappa: dict, seed: int | None = None) -> dict:
    c = copy.deepcopy(config)
    c["backtest"]["kappaPpPerExcessHotDay"] = kappa
    if seed is not None:
        c["dpd"]["seed"] = seed
    rows = generate_dpd(c, aggregated, excess)
    season = date.fromisoformat("2024-" + c["backtest"]["heatSeasonStart"])
    result = evaluate(rows, flags, season, c["backtest"])
    result["by_segment"] = {s: evaluate([r for r in rows if r["segment"] == s], flags, season, c["backtest"]) for s in kappa}
    return result


def within(m: dict) -> bool:
    return (m["recall"] is not None and RECALL[0] <= m["recall"] <= RECALL[1]
            and m["precision"] is not None and PRECISION[0] <= m["precision"] <= PRECISION[1]
            and m["median_lead_weeks"] is not None and LEAD_WEEKS[0] <= m["median_lead_weeks"] <= LEAD_WEEKS[1])


def distance(m: dict) -> float:
    mid = lambda band: (band[0] + band[1]) / 2  # noqa: E731
    half = lambda band: (band[1] - band[0]) / 2  # noqa: E731
    return abs(m["recall"] - mid(RECALL)) / half(RECALL) + abs(m["precision"] - mid(PRECISION)) / half(PRECISION)


def fmt(v, pct=True) -> str:
    if v is None:
        return "n/a"
    return f"{v:.1%}" if pct else f"{v:.2f}"


def main() -> int:
    config = synthetic_config()
    thresholds = event_thresholds()
    events = json.loads(EVENTS.read_text(encoding="utf-8"))
    excess = excess_hot_days(events["monthly_hot_days"], events["district_codes"])
    aggregated = [{**r, "exposure_inr": int(r["exposure_inr"])} for r in csv.DictReader(AGGREGATED.open(encoding="utf-8"))]
    window = next(w for w in events["windows"] if w["id"] == "heat_2024")
    flags = heat_flags(window, events["district_codes"], thresholds.heat_amber_c,
                       thresholds.acute_min_days["heat"], thresholds.acute_window_days)

    grid = []
    for lam in GRID:
        kappa = {s: round(v * lam, 4) for s, v in V03_KAPPA.items()}
        grid.append((lam, kappa, run(config, aggregated, excess, flags, kappa)))
    ok = [g for g in grid if within(g[2])]
    if not ok:
        raise SystemExit("No λ meets the targets")
    lam, kappa, best = min(ok, key=lambda g: distance(g[2]))
    current = config["backtest"]["kappaPpPerExcessHotDay"]
    seeds = [run(config, aggregated, excess, flags, current, seed) for seed in SEEDS]
    in_band = sum(within(m) for m in seeds)
    chosen = run(config, aggregated, excess, flags, current)

    lines = ["# κ calibration (methodology v0.4, ADR-032)", "",
             f"Backtest: 2024 heatwave, acute heat flag (≥ {thresholds.acute_min_days['heat']} days ≥ {thresholds.heat_amber_c} °C "
             f"in {thresholds.acute_window_days} days), {len(flags)} districts flagged. Stress: ΔDPD vs same month 2023 ≥ "
             f"{config['backtest']['stressThresholdPp']} pp in months 1–3 after the flag (unflagged: after 1 April). "
             "Districts with lending exposure; stressed if any segment with ≥ 5% of the district's lending is stressed.", "",
             f"Targets: recall {RECALL[0]:.0%}–{RECALL[1]:.0%}, precision {PRECISION[0]:.0%}–{PRECISION[1]:.0%}, "
             f"median lead {LEAD_WEEKS[0]:.0f}–{LEAD_WEEKS[1]:.0f} weeks. Noise ε and shocks unchanged.", "",
             "## Grid (seed 7): κ = λ × v0.3 κ", "",
             "| λ | κ MSME | κ 2W | κ consumer | κ home | Recall | Precision | Lift | Median lead (weeks) | TP | FP | FN | TN | In target |",
             "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|"]
    for g_lam, g_kappa, m in grid:
        lines.append(f"| {g_lam:.2f} | {g_kappa['NBFC_MSME']} | {g_kappa['NBFC_2W']} | {g_kappa['NBFC_CONSUMER']} | {g_kappa['HFC_HOME']} | "
                     f"{fmt(m['recall'])} | {fmt(m['precision'])} | {fmt(m['lift'], False)} | {fmt(m['median_lead_weeks'], False)} | "
                     f"{m['tp']} | {m['fp']} | {m['fn']} | {m['tn']} | {'yes' if within(m) else ''} |")
    lines += ["", f"Nearest the middle of both bands: **λ = {lam:.2f}** → κ {kappa}.", "",
              "## κ in config (v0.4) and resulting metrics", "",
              f"`BACKTEST.kappaPpPerExcessHotDay` = {current}", "",
              f"- Recall {fmt(chosen['recall'])}, precision {fmt(chosen['precision'])}, lift {fmt(chosen['lift'], False)}, "
              f"median lead {fmt(chosen['median_lead_weeks'], False)} weeks, exposure-weighted recall {fmt(chosen['exposure_weighted_recall'])}",
              f"- Confusion: TP {chosen['tp']}, FP {chosen['fp']} (false alarms), FN {chosen['fn']} (misses), TN {chosen['tn']}",
              f"- In target on seed 7: {'yes' if within(chosen) else 'NO'}", "",
              "Per segment (district-level backtest on that segment alone):", "",
              "| Segment | κ | Recall | Precision | Lift | Median lead (weeks) |", "|---|---:|---:|---:|---:|---:|"]
    for segment, m in chosen["by_segment"].items():
        lines.append(f"| {segment} | {current[segment]} | {fmt(m['recall'])} | {fmt(m['precision'])} | {fmt(m['lift'], False)} | {fmt(m['median_lead_weeks'], False)} |")
    lines += ["", f"## Robustness: same κ, DPD seeds {SEEDS.start}–{SEEDS.stop - 1}", "",
              f"- In target: {in_band} of {len(seeds)} seeds",
              f"- Recall median {fmt(median(m['recall'] for m in seeds))} (range {fmt(min(m['recall'] for m in seeds))}–{fmt(max(m['recall'] for m in seeds))})",
              f"- Precision median {fmt(median(m['precision'] for m in seeds))} (range {fmt(min(m['precision'] for m in seeds))}–{fmt(max(m['precision'] for m in seeds))})",
              f"- Median lead median {fmt(median(m['median_lead_weeks'] for m in seeds), False)} weeks"]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"λ = {lam:.2f}, κ = {kappa}; config κ {current}: recall {fmt(chosen['recall'])}, precision {fmt(chosen['precision'])}, "
          f"lead {fmt(chosen['median_lead_weeks'], False)} wk; seeds in target {in_band}/{len(seeds)}")
    return 0 if within(chosen) else 1


if __name__ == "__main__":
    sys.exit(main())
