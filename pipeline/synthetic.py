"""Synthetic demo portfolio and DPD history (ROADMAP 1.10, DATA.md §4, METHODOLOGY §12.5).

Pure functions: inputs in, rows out, with an explicit numpy Generator so the
same seed always gives the same files. Settings come from `src/config/synthetic.ts`
and `BACKTEST` in `src/config/thresholds.ts` (via `ts_config.synthetic_config`).
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass

import numpy as np

LENDING = ("NBFC_MSME", "NBFC_2W", "NBFC_CONSUMER", "HFC_HOME")
ENTITY = {"NBFC_MSME": "NBFC", "NBFC_2W": "NBFC", "NBFC_CONSUMER": "NBFC", "HFC_HOME": "HFC", "GI_MOTOR": "GI", "GI_PROPERTY": "GI"}
Z95 = 1.6448536269514722  # standard normal 95th percentile


@dataclass(frozen=True)
class District:
    code: str
    name: str
    state: str
    population: float
    density: float
    heat_score: float
    cyclone_score: float
    cyclone_index: float


def cluster_members(districts: list[District], clusters: list[dict]) -> dict[str, list[str]]:
    """Cluster id -> district codes (states and baseline score rule from config)."""
    out = {}
    known = {d.code for d in districts}
    for cluster in clusters:
        if "districtCodes" in cluster:
            missing = [code for code in cluster["districtCodes"] if code not in known]
            if missing:
                raise ValueError(f"cluster {cluster['id']}: unknown district codes {missing}")
            out[cluster["id"]] = list(cluster["districtCodes"])
            continue
        score = "heat_score" if cluster["peril"] == "heat" else "cyclone_score"
        out[cluster["id"]] = [
            d.code for d in districts if d.state in cluster["states"] and getattr(d, score) > cluster["minScore"]
        ]
    return out


def district_weights(districts: list[District], weighting: dict, clusters: list[dict]) -> dict[str, np.ndarray]:
    """Sampling probabilities per weighting kind, in `districts` order."""
    density = np.array([d.density for d in districts], dtype=float)
    median = float(np.median(density[density > 0]))
    relative = np.where(density > 0, density / median, 1.0)
    population = np.array([d.population for d in districts], dtype=float)
    coastal = np.array([d.cyclone_index > 0 for d in districts])
    multiplier = np.ones(len(districts))
    members = cluster_members(districts, clusters)
    index = {d.code: i for i, d in enumerate(districts)}
    for cluster in clusters:
        for code in members[cluster["id"]]:
            multiplier[index[code]] *= cluster["multiplier"]
    out = {}
    for kind, spec in weighting.items():
        weight = population * relative ** spec["densityExponent"] * multiplier
        weight = np.where(coastal, weight * spec["coastalMultiplier"], weight)
        out[kind] = weight / weight.sum()
    return out


def tickets(rng: np.random.Generator, n: int, low: float, high: float) -> np.ndarray:
    """Log-normal with 5th/95th percentiles at low/high, clipped to [low, high], whole rupees."""
    mu = (math.log(low) + math.log(high)) / 2
    sigma = (math.log(high) - math.log(low)) / (2 * Z95)
    return np.clip(np.rint(rng.lognormal(mu, sigma, n)), low, high).astype(np.int64)


def generate_portfolio(config: dict, districts: list[District]) -> tuple[list[dict], list[dict]]:
    portfolio = config["portfolio"]
    rng = np.random.default_rng(portfolio["seed"])
    weights = district_weights(districts, portfolio["weighting"], portfolio["clusters"])
    codes = np.array([d.code for d in districts])
    loans: list[dict] = []
    policies: list[dict] = []
    for segment, spec in portfolio["segments"].items():
        n = spec["rows"]
        where = rng.choice(codes, size=n, p=weights[spec["weighting"]])
        amount = tickets(rng, n, spec["ticketMinInr"], spec["ticketMaxInr"])
        if segment in LENDING:
            pd = np.round(rng.uniform(spec["pdMin"], spec["pdMax"], n), 4)
            lgd = np.round(rng.uniform(spec["lgdMin"], spec["lgdMax"], n), 3)
            secured = rng.random(n) < spec["securedShare"]
            insured = secured & (rng.random(n) < spec["collateralInsuredShare"])
            for i in range(n):
                loans.append(
                    {
                        "loan_id": f"SYN-L-{len(loans) + 1:06d}",
                        "entity": ENTITY[segment],
                        "segment": segment,
                        "district_code": str(where[i]),
                        "ead_inr": int(amount[i]),
                        "pd_base": float(pd[i]),
                        "lgd_base": float(lgd[i]),
                        "secured": bool(secured[i]),
                        "collateral_insured": bool(insured[i]),
                    }
                )
        else:
            for i in range(n):
                policies.append(
                    {
                        "policy_id": f"SYN-P-{len(policies) + 1:06d}",
                        "entity": ENTITY[segment],
                        "segment": segment,
                        "district_code": str(where[i]),
                        "sum_insured_inr": int(amount[i]),
                    }
                )
    return loans, policies


def aggregate(loans: list[dict], policies: list[dict]) -> list[dict]:
    """DATA.md §3.4: district × segment totals; PD and LGD exposure-weighted (lending only)."""
    groups: dict[tuple, dict] = defaultdict(lambda: {"exposure": 0, "count": 0, "pd": 0.0, "lgd": 0.0})
    for loan in loans:
        g = groups[(loan["entity"], loan["segment"], loan["district_code"])]
        g["exposure"] += loan["ead_inr"]
        g["count"] += 1
        g["pd"] += loan["pd_base"] * loan["ead_inr"]
        g["lgd"] += loan["lgd_base"] * loan["ead_inr"]
    for policy in policies:
        g = groups[(policy["entity"], policy["segment"], policy["district_code"])]
        g["exposure"] += policy["sum_insured_inr"]
        g["count"] += 1
    rows = []
    for (entity, segment, code), g in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1], int(kv[0][2]))):
        lending = segment in LENDING
        rows.append(
            {
                "entity": entity,
                "segment": segment,
                "district_code": code,
                "exposure_inr": g["exposure"],
                "count": g["count"],
                "pd_base": round(g["pd"] / g["exposure"], 6) if lending else None,
                "lgd_base": round(g["lgd"] / g["exposure"], 6) if lending else None,
            }
        )
    return rows


def months_between(first: str, last: str) -> list[str]:
    y, m = map(int, first.split("-"))
    ly, lm = map(int, last.split("-"))
    out = []
    while (y, m) <= (ly, lm):
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def previous_month(month: str, lag: int) -> str:
    y, m = map(int, month.split("-"))
    index = y * 12 + (m - 1) - lag
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def excess_hot_days(monthly: dict, codes: list[str]) -> dict[tuple[str, str], float]:
    """{(district, YYYY-MM): max(0, hot days − 1991–2020 mean for that calendar month)} (§12.5).

    Null (islands with no IMD Tmax cell) counts as 0 excess.
    """
    position = {code: i for i, code in enumerate(codes)}
    climatology = {row["month"]: row["values"] for row in monthly["climatology_1991_2020"]}
    out = {}
    for row in monthly["months"]:
        normal = climatology[row["month"][5:]]
        for code, i in position.items():
            value, mean = row["values"][i], normal[i]
            out[(code, row["month"])] = 0.0 if value is None or mean is None else max(0.0, value - mean)
    return out


def generate_dpd(config: dict, aggregated: list[dict], excess: dict[tuple[str, str], float]) -> list[dict]:
    """METHODOLOGY §12.5 panel: district × lending segment × month, dpd30_rate as a decimal."""
    dpd, backtest = config["dpd"], config["backtest"]
    rng = np.random.default_rng(dpd["seed"])
    months = months_between(dpd["firstMonth"], dpd["lastMonth"])
    cells = [row for row in aggregated if row["segment"] in LENDING]
    districts = sorted({row["district_code"] for row in cells}, key=int)
    hit = rng.random((len(districts), len(months))) < backtest["nonClimateShockShare"]
    size = rng.uniform(dpd["shockMinPp"], dpd["shockMaxPp"], (len(districts), len(months)))
    shock = {(code, month): float(size[i, j]) if hit[i, j] else 0.0
             for i, code in enumerate(districts) for j, month in enumerate(months)}
    noise = rng.normal(0.0, backtest["epsilonSdPp"], (len(cells), len(months)))
    growth, last = dpd["monthlyExposureGrowth"], len(months) - 1
    rows = []
    for c, cell in enumerate(cells):
        segment, code = cell["segment"], cell["district_code"]
        kappa = backtest["kappaPpPerExcessHotDay"][segment]
        for j, month in enumerate(months):
            lagged = excess.get((code, previous_month(month, backtest["dpdLagMonths"])), 0.0)
            pp = (dpd["basePp"][segment] + dpd["seasonPp"][int(month[5:]) - 1] + kappa * lagged
                  + shock[(code, month)] + noise[c, j])
            rows.append(
                {
                    "entity": cell["entity"],
                    "segment": segment,
                    "district_code": code,
                    "month": month,
                    "exposure_inr": int(round(cell["exposure_inr"] * (1 + growth) ** (j - last))),
                    "dpd30_rate": round(min(100.0, max(0.0, pp)) / 100, 5),
                }
            )
    return rows
