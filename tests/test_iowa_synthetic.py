import polars as pl

from demandpulse.ingest.bronze import read_bronze_manifest
from demandpulse.ingest.silver import read_silver_year
from demandpulse.ingest.synthetic import (
    CATEGORIES,
    PRICES_PUBLISHED_FROM,
    write_synthetic_lake,
)
from demandpulse.iowa_gold.reference import CENSUS_KEY, county_population
from demandpulse.quality import run_quality
from demandpulse.storage import LocalStore

YEARS = [2023, 2024, 2025, 2026]


def lake(tmp_path, name="lake"):
    store = LocalStore(tmp_path / name)
    assert write_synthetic_lake(store, stores=8).ok
    return store


def test_the_synthetic_lake_passes_every_quality_check(tmp_path):
    report = run_quality(YEARS, lake(tmp_path))
    assert report.ok, report.to_markdown()


def test_it_is_the_same_every_time(tmp_path):
    first, second = lake(tmp_path, "a"), lake(tmp_path, "b")
    for year in YEARS:
        assert read_bronze_manifest(first, year).sha256 == read_bronze_manifest(second, year).sha256


def test_it_looks_like_iowa_data(tmp_path):
    store = lake(tmp_path)
    frame = pl.concat([read_silver_year(store, y) for y in YEARS])

    assert set(frame["category_code"]) == {code for code, _ in CATEGORIES}
    assert frame.filter(pl.col("bottles") < 0).height > 0  # returns exist
    # Like the real data: no state prices before mid-2025, prices derived from sales instead.
    early = frame.filter(pl.col("ordered_on") < PRICES_PUBLISHED_FROM)
    late = frame.filter(pl.col("ordered_on") >= PRICES_PUBLISHED_FROM)
    assert early["state_cost"].null_count() == early.height
    assert late["state_cost"].null_count() == 0
    assert frame["ordered_on"].max().isoformat() <= "2026-11-30"
    first_orders = frame.group_by("store_no").agg(pl.col("ordered_on").min())
    opened = first_orders.filter(pl.col("store_no") == 3000)["ordered_on"][0]
    assert opened > frame["ordered_on"].min()


def test_the_synthetic_census_covers_the_synthetic_counties(tmp_path):
    store = lake(tmp_path)
    assert store.exists(CENSUS_KEY)
    counties = set(county_population(store)["county_fips"])
    assert set(read_silver_year(store, 2026)["county_fips"].drop_nulls()) <= counties
