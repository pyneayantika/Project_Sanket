"""QA run over the committed data (ROADMAP 1.12, TESTING.md §6, DATA.md §6).

Reads only committed files (public/data, pipeline/reference, src/config), so it runs
on any clone without the IMD, CCKP or GHSL caches. It:

1. runs every blocking check in `qa_checks.py` and exits non-zero if one fails;
2. draws the review plots into pipeline/qa/review/;
3. writes pipeline/qa/qa_summary.md: the check table and a review checklist
   for the product owner (what each plot should show).

Run after 90_manifest.py (it checks the manifest checksums):
    pipeline/.venv/bin/python pipeline/30_qa.py
"""

from __future__ import annotations

import csv
import hashlib
import importlib.util
import json
import sys
import tempfile
from collections import defaultdict
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import geopandas as gpd  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import BoundaryNorm, ListedColormap, LogNorm  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ibtracs as ib  # noqa: E402
import qa_checks as qa  # noqa: E402
from backtest_demo import add_months, heat_flags  # noqa: E402
from synthetic import months_between  # noqa: E402
from ts_config import event_thresholds, methodology_version, rag_bounds, score_bounds, synthetic_config, ts_object  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public" / "data"
REFERENCE = ROOT / "pipeline" / "reference"
QA_DIR = ROOT / "pipeline" / "qa"
REVIEW = QA_DIR / "review"
SUMMARY = QA_DIR / "qa_summary.md"
TEMPLATES_TS = ROOT / "src" / "data" / "templates.ts"

# QA tolerances from the docs (not methodology coefficients).
COUNT_TOLERANCE = 0.02  # TESTING.md §6, DATA.md §6: ±2% of the master list
MAP_MAX_BYTES = 3_000_000  # DATA.md §2: districts.topo.json < 3 MB
MAX_INTERIOR_POINTS = 4  # DATA.md §1.3: centroid plus up to 4 interior points
DEMO_BANNER = "Method demo: synthetic DPD history with a planted climate effect. Not evidence of real-world performance."  # PRD M9
RAG_COLOURS = ["#2e7d32", "#f9a825", "#c62828"]
NULL_COLOUR = "#bdbdbd"
PERIL_LABEL = {"heat": "Heat", "rain": "Extreme rain", "cyclone": "Cyclone"}


def load_json(name: str):
    return json.loads((PUBLIC / name).read_text(encoding="utf-8"))


def read_csv(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def load_script(name: str):
    spec = importlib.util.spec_from_file_location(name[:-3].replace(".", "_"), ROOT / "pipeline" / name)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def regenerate_synthetic() -> dict[str, tuple[str, str]]:
    """Re-run the seeded generators into a temp folder and compare checksums (TESTING.md §6)."""
    committed = PUBLIC / "synthetic"
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        portfolio = load_script("20_synthetic_portfolio.py")
        portfolio.OUT, portfolio.REPORT = out, out / "portfolio.md"
        portfolio.main()
        dpd = load_script("21_synthetic_dpd.py")
        dpd.AGGREGATED, dpd.OUT, dpd.REPORT = out / "aggregated.v0.1.csv", out / "dpd_history.v0.1.csv", out / "dpd.md"
        dpd.main()
        names = sorted(p.name for p in committed.iterdir() if p.is_file())
        return {name: (digest(committed / name), digest(out / name) if (out / name).exists() else "missing") for name in names}


def run_checks() -> tuple[list[qa.Check], dict]:
    version = methodology_version()
    scores = load_json("hazard_scores.v0.1.json")
    raw = load_json("hazard_raw.v0.1.json")
    events = load_json("hazard_daily_events.v0.1.json")
    cyclone = load_json("cyclone_index.v0.1.json")
    manifest = load_json("manifest.json")
    topo_path = PUBLIC / "districts.topo.json"
    topology = json.loads(topo_path.read_text(encoding="utf-8"))
    points = load_json("district_sample_points.v0.1.geojson")
    master_count = len(read_csv(REFERENCE / "lgd_districts_2026-12-16.csv"))
    excluded: dict[str, set[str]] = defaultdict(set)
    for row in read_csv(REFERENCE / "excluded_perils.csv"):
        excluded[row["district_code"]].add(row["peril"])
    outputs = {o["file"]: o for o in manifest["outputs"]}
    cyclone_index = {d["district_code"]: d["cyclone_index"] for d in cyclone["districts"]}

    synthetic = PUBLIC / "synthetic"
    loans, policies = read_csv(synthetic / "loans.v0.1.csv"), read_csv(synthetic / "policies.v0.1.csv")
    aggregated, dpd = read_csv(synthetic / "aggregated.v0.1.csv"), read_csv(synthetic / "dpd_history.v0.1.csv")
    headers = {}
    for folder in (synthetic, PUBLIC / "templates"):
        for path in sorted(folder.glob("*.csv")):
            with path.open(encoding="utf-8", newline="") as f:
                headers[f"{folder.name}/{path.name}"] = next(csv.reader(f))
    config = synthetic_config()
    months = months_between(config["dpd"]["firstMonth"], config["dpd"]["lastMonth"])
    actual = {f"public/data/{p.relative_to(PUBLIC).as_posix()}": digest(p)
              for p in sorted(PUBLIC.rglob("*")) if p.is_file() and p.name not in {"manifest.json", ".gitkeep"}}
    lo, hi = score_bounds()

    checks = [
        qa.district_count(scores, master_count, outputs["public/data/hazard_scores.v0.1.json"].get("records"), COUNT_TOLERANCE),
        qa.district_codes(scores),
        qa.score_range(scores, lo, hi),
        qa.nulls_only_excluded(scores, excluded),
        *qa.heat_scenarios(raw),
        qa.cyclone_spot_check(scores, ib.SPOT_CHECK_COASTAL, ib.SPOT_CHECK_INLAND),
        qa.cyclone_index_agrees(scores, cyclone_index),
        qa.map_layer(topology, topo_path.stat().st_size, scores, MAP_MAX_BYTES),
        qa.raw_metrics(raw, scores, version),
        qa.sample_points(points, scores, MAX_INTERIOR_POINTS),
        qa.event_districts(events, scores, version),
        qa.privacy(headers, ts_object("FORBIDDEN_COLUMN_TERMS", TEMPLATES_TS)),
        qa.aggregation(loans, policies, aggregated),
        qa.same_seed(regenerate_synthetic()),
        qa.dpd_panel(dpd, months),
        qa.manifest_integrity(manifest, actual, version),
    ]
    data = {"scores": scores, "events": events, "aggregated": aggregated, "dpd": dpd, "config": config, "version": version}
    return checks, data


# ---------- plots ----------

def district_frame(scores: dict) -> gpd.GeoDataFrame:
    frame = gpd.read_file(PUBLIC / "districts.topo.json")
    frame = frame.set_crs(4326, allow_override=True)
    by_code = {r["district_code"]: r for r in scores["districts"]}
    frame["row"] = frame["district_code"].map(by_code)
    return frame


def style_map(ax, title: str) -> None:
    ax.set_title(title, fontsize=11)
    ax.set_aspect(1 / np.cos(np.radians(22)))
    ax.set_axis_off()


def rag_maps(frame: gpd.GeoDataFrame, horizon: str, scenario: str, title: str, path: Path) -> None:
    green, red = rag_bounds()
    cmap, norm = ListedColormap(RAG_COLOURS), BoundaryNorm([0, green, red, 100.0001], 3)
    fig, axes = plt.subplots(1, 3, figsize=(15, 6.2))
    for ax, peril in zip(axes, qa.PERILS):
        values = frame["row"].map(lambda r: None if not isinstance(r, dict) else r["scores"][horizon][scenario][peril])
        values = values.astype(float)
        frame.assign(v=values).plot(column="v", ax=ax, cmap=cmap, norm=norm, linewidth=0.1, edgecolor="white",
                                    missing_kwds={"color": NULL_COLOUR, "edgecolor": "white", "linewidth": 0.1})
        counts = [int(((values >= a) & (values < b)).sum()) for a, b in ((0, green), (green, red + 1e-9))] + [int((values > red).sum())]
        style_map(ax, f"{PERIL_LABEL[peril]}: Green {counts[0]} · Amber {counts[1]} · Red {counts[2]}")
    handles = [plt.Rectangle((0, 0), 1, 1, color=c) for c in RAG_COLOURS + [NULL_COLOUR]]
    fig.legend(handles, [f"Green < {green:g}", f"Amber {green:g}–{red:g}", f"Red > {red:g}", "No score / outline only"],
               loc="lower center", ncol=4, frameon=False)
    fig.suptitle(title, fontsize=13)
    fig.tight_layout(rect=(0, 0.05, 1, 0.95))
    fig.savefig(path, dpi=110, metadata={"Software": None})
    plt.close(fig)


def score_distributions(scores: dict, path: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(15, 4.2), sharey=True)
    bins = np.linspace(0, 100, 21)
    for ax, peril in zip(axes, qa.PERILS):
        for horizon, scenario, colour in (("baseline", "observed", "#455a64"), ("2050", "orderly", "#1e88e5"), ("2050", "hothouse", "#e53935")):
            values = [r["scores"][horizon][scenario][peril] for r in scores["districts"]
                      if r["scores"][horizon][scenario][peril] is not None]
            ax.hist(values, bins=bins, histtype="step", linewidth=1.6, color=colour, label=f"{horizon} {scenario}")
        ax.set_title(PERIL_LABEL[peril])
        ax.set_xlabel("Score (0–100)")
    axes[0].set_ylabel("Districts")
    axes[0].legend(frameon=False)
    fig.suptitle("Score distributions: baseline vs 2050 orderly and hothouse", fontsize=13)
    fig.tight_layout()
    fig.savefig(path, dpi=110, metadata={"Software": None})
    plt.close(fig)


def exposure_maps(frame: gpd.GeoDataFrame, aggregated: list[dict], scores: dict, label: str, path: Path) -> None:
    """Inherited districts have no polygon: their exposure is drawn on the parent (split equally between two)."""
    parents = {r["district_code"]: r["inherited_from"] for r in scores["districts"] if r.get("inherited_from")}
    lending, insured = defaultdict(float), defaultdict(float)
    for row in aggregated:
        totals = insured if row["entity"] == "GI" else lending
        targets = parents.get(row["district_code"], [row["district_code"]])
        for code in targets:
            totals[code] += int(row["exposure_inr"]) / len(targets)
    fig, axes = plt.subplots(1, 2, figsize=(13, 6.6))
    for ax, totals, title in ((axes[0], lending, "Lending exposure (NBFC + HFC), ₹ crore"),
                              (axes[1], insured, "Sum insured (GI), ₹ crore")):
        values = frame["district_code"].map(lambda c: totals.get(c, np.nan) / 1e7 if c else np.nan).astype(float)
        positive = values[values > 0]
        frame.assign(v=values.where(values > 0)).plot(
            column="v", ax=ax, cmap="viridis", norm=LogNorm(positive.min(), positive.max()), linewidth=0.1,
            edgecolor="white", legend=True, legend_kwds={"shrink": 0.6},
            missing_kwds={"color": NULL_COLOUR, "edgecolor": "white", "linewidth": 0.1})
        style_map(ax, f"{title}\n{int((values > 0).sum())} districts, total ₹{np.nansum(values):,.0f} cr")
    fig.suptitle(f"Synthetic portfolio by district (log scale). {label}", fontsize=11)
    fig.tight_layout(rect=(0, 0, 1, 0.93))
    fig.savefig(path, dpi=110, metadata={"Software": None})
    plt.close(fig)


def planted_effect(events: dict, dpd: list[dict], config: dict, path: Path) -> dict:
    """2024 year-on-year ΔDPD30, flagged vs unflagged districts (METHODOLOGY §12.3 stress rule for panel B)."""
    thresholds = event_thresholds()
    backtest = config["backtest"]
    window = next(w for w in events["windows"] if w["id"] == "heat_2024")
    flags = heat_flags(window, events["district_codes"], thresholds.heat_amber_c,
                       thresholds.acute_min_days["heat"], thresholds.acute_window_days)
    num, den = defaultdict(float), defaultdict(float)
    segment = {}
    for row in dpd:
        exposure, rate_ = int(row["exposure_inr"]), float(row["dpd30_rate"])
        num[(row["district_code"], row["month"])] += rate_ * exposure
        den[(row["district_code"], row["month"])] += exposure
        segment[(row["district_code"], row["segment"], row["month"])] = (rate_, exposure)
    rate = {k: num[k] / den[k] for k in num}
    districts = sorted({k[0] for k in rate}, key=int)
    segments_of = defaultdict(set)
    for code, seg, _ in segment:
        segments_of[code].add(seg)
    months = [m for m in months_between(config["dpd"]["firstMonth"], config["dpd"]["lastMonth"]) if m.startswith("2024")]
    tau, share_min = backtest["stressThresholdPp"], backtest["districtSegmentExposureShare"]

    def stressed(code: str, month: str) -> bool:
        prior = add_months(month, -12)
        for seg in segments_of[code]:
            now, before = segment[(code, seg, month)], segment[(code, seg, prior)]
            if now[1] >= share_min * den[(code, month)] and 100 * (now[0] - before[0]) >= tau:
                return True
        return False

    groups = {"Flagged (acute heat 2024)": [d for d in districts if d in flags],
              "Not flagged": [d for d in districts if d not in flags]}
    mean_delta, stressed_share = {}, {}
    for name, codes in groups.items():
        mean_delta[name] = [100 * np.mean([rate[(c, m)] - rate[(c, add_months(m, -12))] for c in codes]) for m in months]
        stressed_share[name] = [100 * np.mean([stressed(c, m) for c in codes]) for m in months]
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.2))
    for (name, codes), colour in zip(groups.items(), ("#c62828", "#455a64")):
        label = f"{name} ({len(codes)} districts)"
        axes[0].plot(range(len(months)), mean_delta[name], marker="o", color=colour, label=label)
        axes[1].plot(range(len(months)), stressed_share[name], marker="o", color=colour, label=label)
    axes[0].axhline(0, color="black", linewidth=0.6)
    axes[0].set_ylabel("Mean ΔDPD30 vs same month 2023 (pp, lending-weighted per district)")
    axes[0].set_title("A. Average change year on year")
    axes[1].set_ylabel("Districts stressed that month (%)")
    axes[1].set_title(f"B. Share stressed: a segment with ≥ {share_min:.0%} of lending has ΔDPD30 ≥ {tau:g} pp")
    for ax in axes:
        ax.set_xticks(range(len(months)), [m[5:] for m in months])
        ax.set_xlabel("Month of 2024")
    axes[0].legend(frameon=False, loc="lower left")
    axes[1].legend(frameon=False, loc="center right")
    fig.suptitle("Synthetic DPD in 2024: districts with and without an acute heat flag", fontsize=13)
    fig.text(0.5, 0.01, DEMO_BANNER, ha="center", fontsize=10, color="#b71c1c",
             bbox={"facecolor": "#ffebee", "edgecolor": "#b71c1c", "boxstyle": "round,pad=0.4"})
    fig.tight_layout(rect=(0, 0.06, 1, 0.95))
    fig.savefig(path, dpi=110, metadata={"Software": None})
    plt.close(fig)
    peak = {name: (months[int(np.argmax(v))], max(v)) for name, v in mean_delta.items()}
    peak_share = {name: (months[int(np.argmax(v))], max(v)) for name, v in stressed_share.items()}
    return {"flagged": len(groups["Flagged (acute heat 2024)"]), "unflagged": len(groups["Not flagged"]),
            "peak": peak, "peak_share": peak_share}


def rag_counts(scores: dict, path: Path) -> None:
    green, red = rag_bounds()
    columns = [(h, s) for h, ss in qa.HORIZONS.items() for s in ss]
    fig, axes = plt.subplots(1, 3, figsize=(15, 4.4), sharey=True)
    for ax, peril in zip(axes, qa.PERILS):
        bands = np.zeros((3, len(columns)))
        for j, (h, s) in enumerate(columns):
            for r in scores["districts"]:
                v = r["scores"][h][s][peril]
                if v is not None:
                    bands[0 if v < green else 2 if v > red else 1, j] += 1
        bottom = np.zeros(len(columns))
        for i, colour in enumerate(RAG_COLOURS):
            ax.bar(range(len(columns)), bands[i], bottom=bottom, color=colour)
            bottom += bands[i]
        ax.set_xticks(range(len(columns)), [f"{h}\n{s}" for h, s in columns], fontsize=8)
        ax.set_title(PERIL_LABEL[peril])
    axes[0].set_ylabel("District records (incl. 19 inherited)")
    fig.suptitle("Districts per RAG band by horizon and scenario", fontsize=13)
    fig.tight_layout()
    fig.savefig(path, dpi=110, metadata={"Software": None})
    plt.close(fig)


PLOTS = [
    ("01_baseline_scores_map.png", "Baseline score maps (heat, rain, cyclone) in RAG bands",
     "Heat Red across the north-west and central plains (Rajasthan, Punjab–Haryana, UP, MP, Vidarbha) and Green in "
     "the Himalaya, the north-east and the far south coast. Rain Red along the Western Ghats coast (Konkan, coastal "
     "Karnataka, Kerala), Meghalaya and the north-east, coastal Odisha and Gujarat. Cyclone > 0 only near the coast "
     "(east coast from Tamil Nadu to West Bengal, Gujarat, parts of the west coast) and Green inland. Grey only for the "
     "four island districts' rain (approved exclusion) and the two outline-only polygons."),
    ("02_2050_hothouse_scores_map.png", "2050 hothouse score maps",
     "Same broad pattern as the baseline, with more heat Amber/Red pushing east and south. Cyclone identical to the "
     "baseline (future multiplier 1, A-08)."),
    ("03_score_distributions.png", "Score distributions",
     "Baseline roughly flat (percentile scores) with a spike at 0 where the raw value is 0 (about 220 districts for "
     "heat, about 550 for cyclone). 2050 heat and rain move right, and heat piles up at 100: future values above the "
     "baseline maximum are capped at 100 and flagged `exceeds_baseline`. Cyclone 2050 equals baseline."),
    ("04_rag_band_counts.png", "Districts per RAG band",
     "Red and Amber counts for heat grow from baseline to 2030 to 2050; cyclone bars equal across horizons."),
    ("05_synthetic_exposure_map.png", "Synthetic portfolio exposure",
     "Exposure follows population (Indo-Gangetic plain, big metros) with visible concentrations on the Odisha and "
     "Tamil Nadu coasts and the UP–Rajasthan heat belt (the planted clusters, ADR-031). The 19 districts without their "
     "own polygon are drawn on their parent. No real institution's book."),
    ("06_dpd_planted_effect.png", "Synthetic DPD planted heat effect (method demo)",
     "Panels A and B: the flagged line is clearly above the unflagged line in May and June 2024 (DPD lags hot days by "
     "one month, so April–May heat shows in May–June). In July the flagged line can dip below 0: June 2023 was hotter "
     "than June 2024 in these districts (4.8 vs 4.0 excess hot days on average, real IMD data), and the comparison is "
     "year on year. Outside the season both lines sit near 0 (noise and non-climate shocks). The red method-demo "
     "banner must be visible: this is a planted effect, not evidence."),
]


def write_summary(checks: list[qa.Check], version: str, planted: dict) -> None:
    passed = sum(c.ok for c in checks)
    lines = [
        "# QA summary (ROADMAP 1.12)", "",
        f"Methodology {version}. Generated by `pipeline/30_qa.py` from committed files only (public/data, "
        "pipeline/reference, src/config). Data mode: synthetic portfolio and DPD; hazard from IMD, CCKP and IBTrACS.", "",
        f"**Blocking checks: {passed} of {len(checks)} pass.**", "",
        "| ID | Area | Check | Result | Detail |", "|---|---|---|---|---|",
    ]
    lines += [f"| {c.id} | {c.area} | {c.rule} | {'pass' if c.ok else '**FAIL**'} | {c.detail.replace('|', '/')} |" for c in checks]
    lines += [
        "", "Source rules: TESTING.md §6 (H-01–H-07, S-03), DATA.md §6, RULES §1 (S-01), ADR-030 (X-01). "
        "The TS data contract tests in `src/data/*.contract.test.ts` check the same files in CI.", "",
        "## Plots for product-owner review", "",
        "Plots are in `pipeline/qa/review/`. For each, tick the box if the plot shows what is described; otherwise note "
        "what looks wrong. ROADMAP 1.12 is ticked once all are accepted. Re-running this script resets the boxes: "
        "a regenerated plot needs a fresh review.", "",
    ]
    for name, title, expect in PLOTS:
        lines += [f"- [ ] **{title}** (`review/{name}`)  ", f"  Expect: {expect}"]
    flagged_peak = planted["peak"]["Flagged (acute heat 2024)"]
    other_peak = planted["peak"]["Not flagged"]
    lines += [
        "", f"Plot 6 numbers: {planted['flagged']} flagged and {planted['unflagged']} unflagged districts with lending; "
        f"flagged mean ΔDPD30 peaks at {flagged_peak[1]:.2f} pp in {flagged_peak[0]}, unflagged at {other_peak[1]:.2f} pp "
        f"in {other_peak[0]}. Share stressed peaks at {planted['peak_share']['Flagged (acute heat 2024)'][1]:.0f}% of flagged "
        f"and {planted['peak_share']['Not flagged'][1]:.0f}% of unflagged districts.", "",
        "Earlier detailed reports stay where they are: `report.md` (hazard build), `cyclone_report.md`, "
        "`events_report.md`, `synthetic_portfolio_report.md`, `synthetic_dpd_report.md`, `kappa_calibration.md`.", "",
    ]
    SUMMARY.write_text("\n".join(lines), encoding="utf-8")


def main(plots: bool = True) -> int:
    checks, data = run_checks()
    empty = {"Flagged (acute heat 2024)": ("", 0.0), "Not flagged": ("", 0.0)}
    planted = {"flagged": 0, "unflagged": 0, "peak": empty, "peak_share": empty}
    if plots:
        REVIEW.mkdir(parents=True, exist_ok=True)
        frame = district_frame(data["scores"])
        rag_maps(frame, "baseline", "observed", f"Baseline hazard scores (IMD 1991–2020, IBTrACS 1980–2024), {data['version']}",
                 REVIEW / PLOTS[0][0])
        rag_maps(frame, "2050", "hothouse", f"2050 hothouse (SSP3-7.0) hazard scores, {data['version']}", REVIEW / PLOTS[1][0])
        score_distributions(data["scores"], REVIEW / PLOTS[2][0])
        rag_counts(data["scores"], REVIEW / PLOTS[3][0])
        exposure_maps(frame, data["aggregated"], data["scores"], data["config"]["label"], REVIEW / PLOTS[4][0])
        planted = planted_effect(data["events"], data["dpd"], data["config"], REVIEW / PLOTS[5][0])
    write_summary(checks, data["version"], planted)
    for c in checks:
        print(f"{'PASS' if c.ok else 'FAIL'} {c.id} {c.rule}: {c.detail}")
    failed = [c.id for c in checks if not c.ok]
    print(f"{len(checks) - len(failed)} of {len(checks)} checks pass; summary in {SUMMARY}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(plots="--no-plots" not in sys.argv))
