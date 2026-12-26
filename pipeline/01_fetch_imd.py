"""Download IMD daily rainfall and maximum temperature into pipeline/cache.

Uses imdlib. A year already in the cache at the size imdlib expects is skipped.
The run stops after repeated failures so a later year is not requested.

One year:

    pipeline/.venv/Scripts/python.exe pipeline/01_fetch_imd.py --year 2020 --plot

Full window (1991–2020 baseline, later years for events and the backtest):

    pipeline/.venv/Scripts/python.exe pipeline/01_fetch_imd.py --start 1991 --end 2025

IMD publishes a year's gridded files only once the year is complete. A year it has not
published comes back empty and nothing is saved, so the cache never holds a partial year;
months after the last published year come from ERA5 reanalysis (provisional, DATA.md §2.1).
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

import imdlib
from imdlib.util import DataNotAvailableError, DownloadError

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CACHE = REPO_ROOT / "pipeline" / "cache"
DEFAULT_QA = REPO_ROOT / "pipeline" / "qa"
FIRST_YEAR = 1991
# Latest year to try. 2025 published (checked 2026-12-26); 2026 not yet.
LAST_YEAR = 2026
VARIABLES = ("rain", "tmax")
MAX_CONSECUTIVE_FAILURES = 3
SAMPLE_DAY = "-06-15"

log = logging.getLogger("fetch_imd")


class FetchStopped(RuntimeError):
    """Raised when consecutive download failures reach the limit."""


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--year", type=int, help="Download one year only")
    parser.add_argument("--start", type=int, help=f"First year (window is {FIRST_YEAR}–{LAST_YEAR})")
    parser.add_argument("--end", type=int, help=f"Last year, inclusive")
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--plot", action="store_true", help="Save a map of 15 June for each variable")
    parser.add_argument("--qa", type=Path, default=DEFAULT_QA)
    parser.add_argument("--max-failures", type=int, default=MAX_CONSECUTIVE_FAILURES)
    args = parser.parse_args(argv)
    if args.year is not None and (args.start is not None or args.end is not None):
        parser.error("Use either --year or --start/--end")
    if args.year is None and (args.start is None or args.end is None):
        parser.error("Pass --year, or both --start and --end. The full window is not the default.")
    if args.max_failures < 1:
        parser.error("--max-failures must be at least 1")
    return args


def years_from_args(args: argparse.Namespace) -> list[int]:
    if args.year is not None:
        start = end = args.year
    else:
        start, end = args.start, args.end
    if start < FIRST_YEAR or end > LAST_YEAR or start > end:
        raise ValueError(f"Years must fall inside {FIRST_YEAR}–{LAST_YEAR}, got {start}–{end}")
    return list(range(start, end + 1))


def year_is_cached(cache_dir: Path, variable: str, year: int) -> bool:
    """True when imdlib will not download this year again."""
    try:
        imdlib.load(variable, year, year, cache_dir=cache_dir, offline=True, progress=False)
    except (FileNotFoundError, DataNotAvailableError):
        return False
    return True


def fetch_years(
    years: list[int],
    cache_dir: Path,
    *,
    variables: tuple[str, ...] = VARIABLES,
    max_failures: int = MAX_CONSECUTIVE_FAILURES,
    cached=year_is_cached,
    download=None,
) -> list[tuple[str, int, str]]:
    """Download missing years. Returns (variable, year, status): cached, downloaded or not published.

    A year IMD has not published is skipped and logged, not counted as a failure: it is the
    expected answer for the current year, and nothing is saved for it.
    """
    if download is None:
        download = _download_one
    cache_dir.mkdir(parents=True, exist_ok=True)
    failures = 0
    done: list[tuple[str, int, str]] = []
    for year in years:
        for variable in variables:
            if cached(cache_dir, variable, year):
                log.info("skip %s %s (already cached)", variable, year)
                done.append((variable, year, "cached"))
                failures = 0
                continue
            try:
                log.info("download %s %s", variable, year)
                download(cache_dir, variable, year)
            except DataNotAvailableError as exc:
                log.warning("not published %s %s: %s", variable, year, str(exc).split(":")[0])
                done.append((variable, year, "not published"))
                continue
            except (DownloadError, OSError) as exc:
                failures += 1
                log.error("failed %s %s (%s/%s): %s", variable, year, failures, max_failures, exc)
                if failures >= max_failures:
                    raise FetchStopped(
                        f"Stopped after {failures} consecutive failures. Last error: {exc}"
                    ) from exc
                continue
            failures = 0
            done.append((variable, year, "downloaded"))
            log.info("saved %s %s", variable, year)
    return done


def _download_one(cache_dir: Path, variable: str, year: int) -> None:
    imdlib.load(
        variable,
        year,
        year,
        cache_dir=cache_dir,
        offline=False,
        progress=True,
        parallel=1,
    )


def file_size(cache_dir: Path, variable: str, year: int) -> int:
    path = cache_dir / "archive" / variable / f"{year}.grd"
    return path.stat().st_size


def save_day_plot(cache_dir: Path, variable: str, year: int, qa_dir: Path) -> Path:
    """Write a map of 15 June (or the nearest day in the file)."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    data = imdlib.load(variable, year, year, cache_dir=cache_dir, offline=True, progress=False)
    dataset = data.get_xarray()
    name = dataset.var_name if hasattr(dataset, "var_name") else variable
    # get_xarray returns a Dataset keyed by the IMD variable name
    field_name = variable if variable in dataset else next(iter(dataset.data_vars))
    day = dataset[field_name].sel(time=f"{year}{SAMPLE_DAY}", method="nearest")
    qa_dir.mkdir(parents=True, exist_ok=True)
    out = qa_dir / f"imd_{variable}_{year}{SAMPLE_DAY.replace('-', '')}.png"
    figure, axis = plt.subplots(figsize=(7.5, 8))
    mesh = axis.pcolormesh(day.lon, day.lat, day.values, shading="auto")
    figure.colorbar(mesh, ax=axis, label=str(day.attrs.get("units", "")))
    stamp = str(day.time.values)[:10]
    axis.set_title(f"IMD {name} {stamp}")
    axis.set_xlabel("Longitude")
    axis.set_ylabel("Latitude")
    axis.set_aspect("equal", adjustable="box")
    figure.tight_layout()
    figure.savefig(out, dpi=120)
    plt.close(figure)
    log.info("plot %s", out)
    return out


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)
    try:
        years = years_from_args(args)
        done = fetch_years(years, args.cache, max_failures=args.max_failures)
    except (ValueError, FetchStopped) as exc:
        log.error("%s", exc)
        return 1
    for variable, year, status in done:
        if status == "cached" or status == "downloaded":
            try:
                size = file_size(args.cache, variable, year)
            except OSError:
                size = -1
            log.info("%s %s %s bytes=%s", status, variable, year, size)
    if args.plot:
        for variable in VARIABLES:
            year = years[-1]
            if (variable, year, "cached") in done or (variable, year, "downloaded") in done:
                save_day_plot(args.cache, variable, year, args.qa)
    return 0


if __name__ == "__main__":
    sys.exit(main())
