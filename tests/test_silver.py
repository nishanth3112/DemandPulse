import io
from datetime import UTC, datetime

import polars as pl
import pytest

from demandpulse.ingest.bronze import ingest_year
from demandpulse.ingest.registry import YearSource
from demandpulse.ingest.silver import (
    build_silver_year,
    build_silver_years,
    read_silver_manifest,
    read_silver_year,
    silver_files,
    silver_key,
    silver_prefix,
)
from demandpulse.storage import LocalStore
from iowa_factory import FakeHub, line, standard_year

Y2026 = YearSource(year=2026, dataset_id=1263)
NOW = datetime(2026, 12, 10, 14, 0, tzinfo=UTC)


@pytest.fixture
def lake(tmp_path):
    store = LocalStore(tmp_path / "lake")
    fake = FakeHub()
    fake.publish(standard_year(), coverage_end="2026-10-31")
    ingest_year(Y2026, store, opener=fake, now=NOW)
    return store, fake


def test_builds_one_parquet_per_month_and_a_manifest(lake):
    store, _ = lake
    manifest = build_silver_year(2026, store)

    assert manifest.rows == 4
    assert manifest.months == [1, 2]
    assert manifest.bottles == 19
    assert str(manifest.sales_usd) == "413.25"
    assert pl.read_parquet(store.root / silver_key(2026, 2)).height == 3
    frame = read_silver_year(store, 2026)
    assert frame["line_no"].sort().to_list() == [1, 2, 3, 4]  # continues across CSV parts
    assert manifest.previous_rows is None


def test_unchanged_bronze_is_skipped_and_force_rebuilds(lake):
    store, _ = lake
    build_silver_year(2026, store)
    assert build_silver_year(2026, store) is None
    assert build_silver_year(2026, store, force=True).rows == 4


def test_new_bronze_rebuilds_and_remembers_the_previous_totals(lake):
    store, fake = lake
    build_silver_year(2026, store)
    fake.publish([*standard_year(), [line(invoice="INV-9", day="2026-03-02")]])
    ingest_year(Y2026, store, opener=fake, now=NOW.replace(day=11))

    manifest = build_silver_year(2026, store)

    assert manifest.rows == 5
    assert manifest.months == [1, 2, 3]
    assert manifest.previous_rows == 4
    assert str(manifest.previous_sales_usd) == "413.25"
    assert read_silver_manifest(store, 2026) == manifest


def test_a_year_without_bronze_is_reported_not_raised(lake):
    store, _ = lake
    report = build_silver_years([2025, 2026], store)
    assert report.built == [2026]
    assert "ingest it first" in report.failed[2025]
    assert not report.ok


def _year_2026(tmp_path, parts, now=datetime(2026, 12, 10, 14, 0, tzinfo=UTC), store=None):
    store = store or LocalStore(tmp_path / "lake")
    fake = FakeHub()
    fake.publish(parts)
    ingest_year(YearSource(year=2026, dataset_id=1263), store, opener=fake, now=now,
                full_refresh=True)  # fmt: skip
    build_silver_year(2026, store)
    return store


def test_read_silver_year_reads_only_the_files_the_manifest_lists(tmp_path):
    store = _year_2026(tmp_path, standard_year())
    stray = io.BytesIO()
    read_silver_year(store, 2026).head(1).write_parquet(stray)
    store.write_bytes(silver_key(2026, 7), stray.getvalue())

    assert silver_files(store, 2026) == [silver_key(2026, 1), silver_key(2026, 2)]
    assert read_silver_year(store, 2026).height == 4


def test_read_silver_year_without_a_manifest_raises(tmp_path):
    with pytest.raises(FileNotFoundError, match="no Silver manifest"):
        read_silver_year(LocalStore(tmp_path / "lake"), 2026)


def test_a_rebuild_with_fewer_months_drops_the_old_month_files(tmp_path):
    store = _year_2026(tmp_path, standard_year())
    later = datetime(2026, 12, 11, 14, 0, tzinfo=UTC)
    _year_2026(tmp_path, [[line(day="2026-01-05")]], now=later, store=store)

    keys = [k for k in store.list_keys(silver_prefix(2026)) if k.endswith(".parquet")]
    assert keys == [silver_key(2026, 1)]
    assert silver_files(store, 2026) == [silver_key(2026, 1)]
