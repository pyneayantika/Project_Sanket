"""Read pipeline values from `src/config/thresholds.ts`.

The TypeScript config is the single home for coefficients and thresholds
(RULES.md §2.2). The pipeline reads the literals from that file instead of
copying them. The parser is strict: a missing key or an unparsable entry raises,
so a change in the config file cannot be silently ignored.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

THRESHOLDS_TS = Path(__file__).resolve().parents[1] / "src" / "config" / "thresholds.ts"
VERSION_TS = THRESHOLDS_TS.with_name("version.ts")

_NUMBER = r"-?\d+(?:\.\d+)?"


@dataclass(frozen=True)
class IntensityBand:
    category: str
    min_wind_kmh: float | None
    weight: float


@dataclass(frozen=True)
class CycloneConfig:
    radius_km: float
    year_start: int
    year_end: int
    bands: tuple[IntensityBand, ...]
    future_multiplier: float = 1.0  # A-08; METHODOLOGY §3.3

    @property
    def years(self) -> int:
        return self.year_end - self.year_start + 1


def _block(text: str, name: str, opener: str, closer: str) -> str:
    match = re.search(rf"export const {name}\s*=\s*\{opener}", text)
    if match is None:
        raise ValueError(f"{name} not found in {THRESHOLDS_TS.name}")
    depth = 0
    for index in range(match.end() - 1, len(text)):
        if text[index] == opener:
            depth += 1
        elif text[index] == closer:
            depth -= 1
            if depth == 0:
                return text[match.end() : index]
    raise ValueError(f"{name} is not closed in {THRESHOLDS_TS.name}")


def _number(block: str, key: str) -> float:
    match = re.search(rf"\b{key}\s*:\s*({_NUMBER})", block)
    if match is None:
        raise ValueError(f"{key} not found in {THRESHOLDS_TS.name}")
    return float(match.group(1))


def cyclone_config(path: Path = THRESHOLDS_TS) -> CycloneConfig:
    text = path.read_text(encoding="utf-8")
    hazard = _block(text, "HAZARD", "{", "}")
    weights = _block(text, "CYCLONE_INTENSITY_WEIGHTS", "[", "]")
    bands = []
    for entry in re.findall(r"\{([^{}]*)\}", weights):
        category = re.search(r'category\s*:\s*"([^"]+)"', entry)
        weight = re.search(rf"\bweight\s*:\s*({_NUMBER})", entry)
        if category is None or weight is None:
            raise ValueError(f"Unparsable cyclone band: {entry.strip()}")
        low = re.search(rf"\bminWindKmh\s*:\s*({_NUMBER})", entry)
        bands.append(
            IntensityBand(
                category=category.group(1),
                min_wind_kmh=float(low.group(1)) if low else None,
                weight=float(weight.group(1)),
            )
        )
    if not bands or bands[0].min_wind_kmh is not None:
        raise ValueError("The first cyclone band must be the open lower band (no minWindKmh).")
    lows = [band.min_wind_kmh for band in bands[1:]]
    if any(low is None for low in lows) or lows != sorted(lows):
        raise ValueError("Cyclone bands after the first need ascending minWindKmh.")
    return CycloneConfig(
        radius_km=_number(hazard, "cycloneRadiusKm"),
        year_start=int(_number(hazard, "cycloneYearStart")),
        year_end=int(_number(hazard, "cycloneYearEnd")),
        bands=tuple(bands),
        future_multiplier=_number(hazard, "cycloneFutureMultiplier"),
    )


def methodology_version(path: Path = VERSION_TS) -> str:
    """`METHODOLOGY_VERSION` from `src/config/version.ts`, stamped on every data file (RULES §1.7)."""
    match = re.search(r'export const METHODOLOGY_VERSION\s*=\s*"(v\d+\.\d+)"', path.read_text(encoding="utf-8"))
    if match is None:
        raise ValueError(f"METHODOLOGY_VERSION not found in {path.name}")
    return match.group(1)


DATA_FILES_TS = Path(__file__).resolve().parents[1] / "src" / "config" / "data-files.ts"


def data_version(path: Path = DATA_FILES_TS) -> str:
    """`DATA_FILES.version` in src/config/data-files.ts: the data release stamped on engine output."""
    match = re.search(r'version:\s*"(v\d+\.\d+(?:\.\d+)?)"', path.read_text(encoding="utf-8"))
    if not match:
        raise ValueError(f"No DATA_FILES.version in {path}")
    return match.group(1)


def rag_bounds(path: Path = THRESHOLDS_TS) -> tuple[float, float]:
    """(amberMin, redAbove) from `RAG` in `src/config/thresholds.ts`. METHODOLOGY §3.4."""
    block = _block(path.read_text(encoding="utf-8"), "RAG", "{", "}")
    return _number(block, "amberMin"), _number(block, "redAbove")


def score_bounds(path: Path = THRESHOLDS_TS) -> tuple[float, float]:
    """(scoreMin, scoreMax) from `HAZARD` in `src/config/thresholds.ts`. METHODOLOGY §3.4."""
    block = _block(path.read_text(encoding="utf-8"), "HAZARD", "{", "}")
    return _number(block, "scoreMin"), _number(block, "scoreMax")


@dataclass(frozen=True)
class EventThresholds:
    hot_day_c: float  # HAZARD.hotDayTmaxC, METHODOLOGY §3.1
    heat_amber_c: float  # FORECAST_THRESHOLDS.heat, METHODOLOGY §7
    heat_red_c: float
    rain_amber_mm: float  # FORECAST_THRESHOLDS.rain
    rain_red_mm: float
    acute_min_days: dict[str, int]  # BACKTEST.acuteMinDays per peril, METHODOLOGY §12.2 (v0.3)
    acute_window_days: int  # BACKTEST.acuteRollingWindowDays


def event_thresholds(path: Path = THRESHOLDS_TS) -> EventThresholds:
    """Daily thresholds for the event windows, read from `src/config/thresholds.ts`."""
    text = path.read_text(encoding="utf-8")
    hazard = _block(text, "HAZARD", "{", "}")
    forecast = _block(text, "FORECAST_THRESHOLDS", "{", "}")
    backtest = _block(text, "BACKTEST", "{", "}")
    heat = re.search(r"heat\s*:\s*\{([^{}]*)\}", forecast)
    rain = re.search(r"rain\s*:\s*\{([^{}]*)\}", forecast)
    if heat is None or rain is None:
        raise ValueError("FORECAST_THRESHOLDS needs heat and rain blocks")
    return EventThresholds(
        hot_day_c=_number(hazard, "hotDayTmaxC"),
        heat_amber_c=_number(heat.group(1), "amberTmaxC"),
        heat_red_c=_number(heat.group(1), "redTmaxC"),
        rain_amber_mm=_number(rain.group(1), "amberMm"),
        rain_red_mm=_number(rain.group(1), "redMm"),
        acute_min_days=_acute_min_days(backtest),
        acute_window_days=int(_number(backtest, "acuteRollingWindowDays")),
    )


def _acute_min_days(backtest: str) -> dict[str, int]:
    match = re.search(r"acuteMinDays\s*:\s*\{([^{}]*)\}", backtest)
    if match is None:
        raise ValueError(f"acuteMinDays per peril not found in {THRESHOLDS_TS.name}")
    return {peril: int(_number(match.group(1), peril)) for peril in ("heat", "rain")}


SYNTHETIC_TS = THRESHOLDS_TS.with_name("synthetic.ts")


def ts_object(name: str, path: Path) -> object:
    """A plain `export const NAME = { ... } as const` literal (or array) as Python data.

    Handles what Prettier writes for data-only literals: comments, bare or quoted keys,
    double-quoted strings, numbers and trailing commas. Anything else fails to parse.
    """
    text = path.read_text(encoding="utf-8")
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"^\s*//.*$", "", text, flags=re.M)
    match = re.search(rf"export const {name}\s*=\s*([\[{{])", text)
    if match is None:
        raise ValueError(f"{name} not found in {path.name}")
    opener = match.group(1)
    closer = "]" if opener == "[" else "}"
    body = _block(text, name, opener, closer)
    literal = opener + body + closer
    strings: list[str] = []

    def keep(match: re.Match) -> str:
        strings.append(match.group(0))
        return f"\x00{len(strings) - 1}\x00"

    literal = re.sub(r'"(?:[^"\\]|\\.)*"', keep, literal)  # protect string contents (colons, commas)
    literal = re.sub(r"(?<=[{,\s])([A-Za-z_][A-Za-z0-9_]*)\s*:", r'"\1":', literal)
    literal = re.sub(r",(\s*[}\]])", r"\1", literal)
    literal = re.sub("\x00(\\d+)\x00", lambda m: strings[int(m.group(1))], literal)

    return json.loads(literal)


def ts_string(name: str, path: Path) -> str:
    match = re.search(rf'export const {name}\s*=\s*"([^"]*)"', path.read_text(encoding="utf-8"))
    if match is None:
        raise ValueError(f"{name} not found in {path.name}")
    return match.group(1)


def synthetic_config() -> dict:
    """SYNTHETIC_PORTFOLIO, SYNTHETIC_DPD, SYNTHETIC_LABEL and the BACKTEST values §12.5 uses."""
    backtest = ts_object("BACKTEST", THRESHOLDS_TS)
    return {
        "label": ts_string("SYNTHETIC_LABEL", SYNTHETIC_TS),
        "portfolio": ts_object("SYNTHETIC_PORTFOLIO", SYNTHETIC_TS),
        "dpd": ts_object("SYNTHETIC_DPD", SYNTHETIC_TS),
        "backtest": backtest,
    }
