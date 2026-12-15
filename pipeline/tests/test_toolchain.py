"""Local checks for the pipeline toolchain. No network and no climate files."""

import sys
from pathlib import Path

import geopandas
import imdlib
import matplotlib
import numpy
import pandas
import pytest
import requests
import requests_cache
import rioxarray
import shapely
import xarray

ROOT = Path(__file__).resolve().parents[1]
REQUIREMENTS = (ROOT / "requirements.txt").read_text(encoding="utf-8")

REQUIRED_PACKAGES = (
    "pandas",
    "numpy",
    "xarray",
    "geopandas",
    "shapely",
    "rioxarray",
    "requests",
    "requests-cache",
    "imdlib",
    "matplotlib",
    "pytest",
    "openpyxl",
    "pyarrow",
    "h5py",
    "h5netcdf",
)


def test_python_311() -> None:
    assert sys.version_info[:2] == (3, 11)


def test_requirements_list_the_named_packages() -> None:
    names = []
    for line in REQUIREMENTS.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        names.append(stripped.split("==")[0])
    assert "imddata" not in names
    assert names == list(REQUIRED_PACKAGES)


def test_named_packages_import() -> None:
    modules = (
        pandas,
        numpy,
        xarray,
        geopandas,
        shapely,
        rioxarray,
        requests,
        requests_cache,
        imdlib,
        matplotlib,
        pytest,
    )
    assert all(module.__name__ for module in modules)
