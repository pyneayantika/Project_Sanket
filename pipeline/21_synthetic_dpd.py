"""Synthetic DPD history for the Backtest Lab demo (ROADMAP 1.10, METHODOLOGY §12.5).

Monthly panel Jan 2023 – Dec 2024, district × lending segment, from the aggregated
synthetic portfolio and the real IMD monthly hot days in
`public/data/hazard_daily_events.v0.1.json`. The heat effect is planted (κ per
segment, 1-month lag), so a backtest on this file only shows the method recovers
a known signal (PRD M12 banner). Run after `20_synthetic_portfolio.py`.

Writes:
    public/data/synthetic/dpd_history.v0.1.csv
    pipeline/qa/synthetic_dpd_report.md

    pipeline/.venv/bin/python pipeline/21_synthetic_dpd.py
"""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from statistics import mean, median

sys.path.insert(0, str(Path(__file__).resolve().parent))

from synthetic import excess_hot_days, generate_dpd, previous_month
from ts_config import synthetic_config

ROOT = Path(__file__).resolve().parents[1]
EVENTS = ROOT / "public" / "data" / "hazard_daily_events.v0.1.json"
AGGREGATED = ROOT / "public" / "data" / "synthetic" / "aggregated.v0.1.csv"
OUT = ROOT / "public" / "data" / "synthetic" / "dpd_history.v0.1.csv"
REPORT = ROOT / "pipeline" / "qa" / "synthetic_dpd_report.md"
COLUMNS = ["entity", "segment", "district_code", "month", "exposure_inr", "dpd30_rate"]


def load_aggregated() -> list[dict]:
    rows = []
    for row in csv.DictReader(AGGREGATED.open(encoding="utf-8")):
        rows.append({**row, "exposure_inr": int(row["exposure_inr"])})
    return rows


def yoy(rows: list[dict]) -> dict[tuple, float]:
    """ΔDPD in pp versus the same month last year (METHODOLOGY §12.3), for 2024 months."""
    rate = {(r["segment"], r["district_code"], r["month"]): r["dpd30_rate"] for r in rows}
    out = {}
    for (segment, code, month), value in rate.items():
        before = rate.get((segment, code, f"{int(month[:4]) - 1}-{month[5:]}"))
        if before is not None:
            out[(segment, code, month)] = (value - before) * 100
    return out


def write_report(config, rows, excess) -> list[str]:
    backtest = config["backtest"]
    delta = yoy(rows)
    tau = backtest["stressThresholdPp"]
    lines = ["# Synthetic DPD history QA report", "", f"**{config['label']}**", "",
             f"Seed {config['dpd']['seed']}; {len(rows):,} rows; {config['dpd']['firstMonth']} to {config['dpd']['lastMonth']}. "
             "Planted heat effect per METHODOLOGY §12.5; values in `src/config/synthetic.ts` and `BACKTEST`.", "",
             "## Planted signal check (2024, ΔDPD vs same month 2023)", "",
             f"Districts split by lagged excess hot days (month − {backtest['dpdLagMonths']}). Stressed = ΔDPD ≥ {tau} pp.", "",
             "| Segment | Month | Hot districts (lagged excess ≥ 5 days above 2023) | Mean ΔDPD hot (pp) | Stressed hot | Mean ΔDPD others (pp) | Stressed others |",
             "|---|---|---:|---:|---:|---:|---:|"]
    checks = []
    for segment in backtest["kappaPpPerExcessHotDay"]:
        for month in ("2024-05", "2024-06", "2024-07"):
            hot, other = [], []
            for (s, code, m), value in delta.items():
                if s == segment and m == month:
                    lag_now = excess.get((code, previous_month(month, backtest["dpdLagMonths"])), 0.0)
                    lag_then = excess.get((code, previous_month(f"2023-{month[5:]}", backtest["dpdLagMonths"])), 0.0)
                    (hot if lag_now - lag_then >= 5 else other).append(value)
            if not hot:
                continue
            lines.append(f"| {segment} | {month} | {len(hot)} | {mean(hot):.2f} | {sum(v >= tau for v in hot)} | "
                         f"{mean(other):.2f} | {sum(v >= tau for v in other)} |")
            if segment == "NBFC_MSME" and month == "2024-06":
                checks.append(("MSME June 2024: hot districts' mean ΔDPD above others", mean(hot) > mean(other) + 0.5))
    rates = [r["dpd30_rate"] for r in rows]
    checks.append(("Every dpd30_rate in [0, 1]", min(rates) >= 0 and max(rates) <= 1))
    by_cell = {}
    for r in rows:
        by_cell.setdefault((r["segment"], r["district_code"]), []).append(r["month"])
    checks.append(("24 consecutive months per district × segment", all(len(v) == 24 for v in by_cell.values())))
    lines += ["", f"Median dpd30_rate by segment: " + "; ".join(
        f"{s} {median(r['dpd30_rate'] for r in rows if r['segment'] == s):.4f}" for s in backtest["kappaPpPerExcessHotDay"]), "",
              "## Checks", ""]
    lines += [f"- {name}: {'pass' if ok else 'FAIL'}" for name, ok in checks]
    lines += ["", "Lag note: January 2023 uses December 2022, which is not in the event file; its excess is taken as 0 "
              "(the 1991–2020 December mean is near 0 everywhere)."]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return [name for name, ok in checks if not ok]


def main() -> int:
    config = synthetic_config()
    events = json.loads(EVENTS.read_text(encoding="utf-8"))
    excess = excess_hot_days(events["monthly_hot_days"], events["district_codes"])
    rows = generate_dpd(config, load_aggregated(), excess)
    with OUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(COLUMNS)
        for row in rows:
            writer.writerow([row[c] for c in COLUMNS])
    failed = write_report(config, rows, excess)
    print(f"{len(rows):,} DPD rows; failed checks: {failed or 'none'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
