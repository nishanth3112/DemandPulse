from datetime import UTC, datetime

import polars as pl
import pytest

from demandpulse.config import Settings
from demandpulse.ingest.bronze import ingest_year
from demandpulse.ingest.registry import YearSource
from demandpulse.ingest.silver import build_silver_year, read_silver_manifest
from demandpulse.ingest.synthetic import write_synthetic_census, write_synthetic_lake
from demandpulse.iowa_gold.build import build_iowa_gold
from demandpulse.storage import LocalStore
from iowa_factory import FakeHub, line

NOW = datetime(2026, 1, 10, 14, 0, tzinfo=UTC)


def whiskey(day, bottles, dollars):
    return line(invoice=f"W{day}", day=day, bottles=bottles, dollars=dollars, ml=1000, price="20")


def vodka(day, bottles, dollars):
    return line(invoice=f"V{day}", day=day, category="1031100", category_name="AMERICAN VODKAS",
                item="100", bottles=bottles, dollars=dollars, ml=1000, price="10")  # fmt: skip


def two_year_lake(root, extra_2024=()):
    store = LocalStore(root)
    fake = FakeHub()
    years = {
        2024: (
            1261,
            [whiskey("2024-03-05", 10, "200"), vodka("2024-03-05", 10, "100"), *extra_2024],
        ),
        2025: (1262, [whiskey("2025-03-04", 15, "330"), vodka("2025-03-04", 5, "50")]),
    }
    for year, (dataset_id, rows) in years.items():
        fake.publish([rows], year=year, dataset_id=dataset_id, coverage_end=f"{year}-12-31")
        ingest_year(YearSource(year=year, dataset_id=dataset_id), store, opener=fake, now=NOW)
        build_silver_year(year, store)
    write_synthetic_census(store)
    return Settings(local_data_root=root), store


def bridge(root):
    return pl.read_parquet(root / "gold" / "iowa" / "revenue_bridge.parquet")


def test_the_bridge_splits_the_change_into_volume_mix_and_price(tmp_path):
    settings, store = two_year_lake(tmp_path / "lake")
    report = build_iowa_gold(settings, store)
    assert report.ok, report.to_markdown()

    row = bridge(tmp_path / "lake").filter(pl.col("comparison") == "year_2025").row(0, named=True)
    assert float(row["current_sales"]) == 380
    assert float(row["previous_sales"]) == 300
    assert row["total_change"] == pytest.approx(80)
    assert row["volume_effect"] == pytest.approx(0)
    assert row["mix_effect"] == pytest.approx(50)
    assert row["price_effect"] == pytest.approx(30)
    assert "year_2025" in report.to_markdown()


@pytest.fixture(scope="module")
def synthetic(tmp_path_factory):
    root = tmp_path_factory.mktemp("bridge") / "lake"
    store = LocalStore(root)
    assert write_synthetic_lake(store, stores=8).ok
    report = build_iowa_gold(Settings(local_data_root=root), store)
    assert report.ok, report.to_markdown()
    return root, store


def test_calendar_years_equal_silver_yearly_sales(synthetic):
    root, store = synthetic
    frame = bridge(root)
    assert set(frame["comparison"]) == {"last_13w", "last_52w", "year_2024", "year_2025"}
    for year in (2024, 2025):
        row = frame.filter(pl.col("comparison") == f"year_{year}").row(0, named=True)
        assert row["current_sales"] == read_silver_manifest(store, year).sales_usd
        assert row["previous_sales"] == read_silver_manifest(store, year - 1).sales_usd
    parts = frame["volume_effect"] + frame["price_effect"] + frame["mix_effect"]
    assert ((parts - frame["total_change"]).abs() < 0.01).all()


def test_the_scorecard_marks_like_for_like_stores(synthetic):
    card = pl.read_parquet(synthetic[0] / "gold" / "iowa" / "store_scorecard.parquet")
    year = card.filter(pl.col("comparison") == "year_2024")
    flags = dict(zip(year["store_no"], year["like_for_like"], strict=True))
    assert flags[3000] is False  # opened during 2024
    assert flags[3002] is True
    assert year.filter(pl.col("store_no") == 3002)["current_sales"][0] > 0


def test_a_store_with_sales_only_in_a_partial_week_stays_in_the_scorecard(tmp_path):
    # Store 9999 sells only on 2024-03-05, in Silver's partial first week, so dim_store lacks it.
    partial = line(invoice="P1", day="2024-03-05", store="9999", bottles=1, dollars="20", ml=1000)
    settings, store = two_year_lake(tmp_path / "lake", extra_2024=[partial])
    report = build_iowa_gold(settings, store)
    assert report.ok, report.to_markdown()
    card = pl.read_parquet(tmp_path / "lake" / "gold" / "iowa" / "store_scorecard.parquet")
    year = card.filter(pl.col("comparison") == "year_2025")
    assert year["previous_sales"].sum() == 320
    lone = year.filter(pl.col("store_no") == 9999).row(0, named=True)
    assert lone["like_for_like"] is False
    assert lone["county_fips"] is None
    assert "scorecard_matches_bridge" in {c.name for c in report.checks}


def test_the_scorecard_equals_the_bridge_on_the_synthetic_lake(synthetic):
    root, _ = synthetic
    card = pl.read_parquet(root / "gold" / "iowa" / "store_scorecard.parquet")
    sums = card.group_by("comparison").agg(
        pl.col("current_sales").sum().alias("c"), pl.col("previous_sales").sum().alias("p")
    )
    joined = sums.join(bridge(root), on="comparison")
    assert (joined["c"] == joined["current_sales"]).all()
    assert (joined["p"] == joined["previous_sales"]).all()


def test_a_second_bridge_example_with_new_volume_and_a_new_family(tmp_path):
    store = LocalStore(tmp_path / "lake")
    fake = FakeHub()
    years = {
        2024: (1261, [whiskey("2024-03-05", 10, "200")]),
        2025: (1262, [whiskey("2025-03-04", 20, "400"), vodka("2025-03-04", 10, "100")]),
    }
    for year, (dataset_id, rows) in years.items():
        fake.publish([rows], year=year, dataset_id=dataset_id, coverage_end=f"{year}-12-31")
        ingest_year(YearSource(year=year, dataset_id=dataset_id), store, opener=fake, now=NOW)
        build_silver_year(year, store)
    write_synthetic_census(store)
    report = build_iowa_gold(Settings(local_data_root=tmp_path / "lake"), store)
    assert report.ok, report.to_markdown()
    row = bridge(tmp_path / "lake").filter(pl.col("comparison") == "year_2025").row(0, named=True)
    assert float(row["previous_sales"]) == 200
    assert float(row["current_sales"]) == 500
    assert row["total_change"] == pytest.approx(300)
    assert row["volume_effect"] == pytest.approx(400)
    assert row["mix_effect"] == pytest.approx(-100)
    assert row["price_effect"] == pytest.approx(0)
