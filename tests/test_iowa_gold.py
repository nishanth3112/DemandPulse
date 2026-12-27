from datetime import UTC, date, datetime
from decimal import Decimal

import polars as pl
import pytest

from demandpulse.config import Settings
from demandpulse.ingest.bronze import bronze_manifest_key, ingest_year, read_bronze_manifest
from demandpulse.ingest.registry import YearSource
from demandpulse.ingest.silver import build_silver_year
from demandpulse.ingest.synthetic import write_synthetic_census, write_synthetic_lake
from demandpulse.iowa_gold import build
from demandpulse.iowa_gold.build import (
    GOLD_MANIFEST_KEY,
    TABLES,
    build_iowa_gold,
    read_gold_manifest,
)
from demandpulse.quality import CheckResult
from demandpulse.storage import LocalStore
from iowa_factory import FakeHub, line

FAMILIES = {"whiskey", "tequila", "vodka", "gin", "brandy", "rum", "ready-to-drink", "liqueur",
            "other"}  # fmt: skip


def make_lake(root):
    store = LocalStore(root)
    assert write_synthetic_lake(store, stores=8).ok
    return Settings(local_data_root=root), store


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    root = tmp_path_factory.mktemp("gold") / "lake"
    settings, store = make_lake(root)
    report = build_iowa_gold(settings, store)
    return root, store, report


def gold(root, table):
    return pl.read_parquet(root / "gold" / "iowa" / f"{table}.parquet")


def test_every_table_is_built_checked_and_published(built):
    root, store, report = built
    assert report.built, report.to_markdown()
    assert report.ok, report.to_markdown()
    assert set(report.tables) == set(TABLES)
    assert all(rows > 0 for rows in report.tables.values()), report.tables
    assert read_gold_manifest(store).tables == report.tables
    assert "All Gold checks passed." in report.to_markdown()


def test_only_full_weeks_are_used(built):
    weeks = gold(built[0], "store_week")["week_start"]
    # The first synthetic order is Tuesday 2023-01-03, so the first full week starts 2023-01-09.
    assert weeks.min() == date(2023, 1, 9)
    assert weeks.max() == date(2026, 11, 23)  # coverage ends Monday 2026-11-30


def test_store_week_has_a_row_for_every_week_of_each_trading_life(built):
    root = built[0]
    stores = gold(root, "dim_store")
    counts = gold(root, "store_week").group_by("store_no").len()
    joined = stores.join(counts, on="store_no")
    expected = (joined["last_week"] - joined["first_week"]).dt.total_days() // 7 + 1
    assert (joined["len"] == expected).all()
    # Half the synthetic stores order every second week, so zero-sales weeks must appear.
    assert gold(root, "store_week").filter(pl.col("sales_usd") == 0).height > 0


def test_dimensions_carry_lifecycle_size_band_family_and_population(built):
    root = built[0]
    stores = gold(root, "dim_store")
    assert set(stores.filter(pl.col("store_no") == 3000)["lifecycle"]) == {"opened"}
    assert set(stores.filter(pl.col("store_no") == 3001)["lifecycle"]) == {"closed"}
    assert set(stores["size_band"]) <= {"small", "medium", "large", "extra-large", "inactive"}
    assert stores["county_fips"].null_count() == 0
    assert set(gold(root, "dim_category")["family"]) == FAMILIES
    assert gold(root, "dim_county")["population"].min() > 0
    # Every county with sales has a population, so no county-week lacks sales per person.
    assert gold(root, "county_week")["sales_per_person"].null_count() == 0


def test_price_tiers_and_store_weeks_hold_the_same_liters(built):
    root = built[0]
    tiers = gold(root, "price_tier_week")
    assert set(tiers["tier"]) == {"value", "standard", "premium", "super-premium"}
    assert tiers["liters"].sum() == pytest.approx(gold(root, "store_week")["liters"].sum())


def test_an_unchanged_lake_is_not_rebuilt_unless_forced(built):
    root, store, _ = built
    settings = Settings(local_data_root=root)
    again = build_iowa_gold(settings, store)
    assert not again.built
    assert again.unchanged_since is not None
    assert again.ok
    assert "Unchanged" in again.to_markdown()
    assert build_iowa_gold(settings, store, force=True).built


def test_silver_older_than_bronze_stops_the_build(tmp_path):
    settings, store = make_lake(tmp_path / "lake")
    manifest = read_bronze_manifest(store, 2025).model_copy(update={"sha256": "0" * 64})
    store.write_bytes(bronze_manifest_key(2025), manifest.model_dump_json().encode())

    report = build_iowa_gold(settings, store)
    assert not report.ok
    assert not report.built
    assert "2025: Silver is older than Bronze" in report.to_markdown()
    assert not store.exists(GOLD_MANIFEST_KEY)


def test_a_failed_check_keeps_the_previous_gold(tmp_path, monkeypatch):
    settings, store = make_lake(tmp_path / "lake")
    first = build_iowa_gold(settings, store)
    assert first.ok
    before = read_gold_manifest(store).built_at
    monkeypatch.setattr(
        build,
        "run_gold_checks",
        lambda con, silver_sales: [CheckResult(name="x", status="fail", detail="y")],
    )

    report = build_iowa_gold(settings, store, force=True)
    assert not report.ok
    assert read_gold_manifest(store).built_at == before
    assert "Gold was not replaced" in report.to_markdown()


def test_every_size_band_holds_a_quarter_of_the_active_stores(built):
    bands = gold(built[0], "dim_store").group_by("size_band").len()
    assert dict(bands.iter_rows()) == {"small": 2, "medium": 2, "large": 2, "extra-large": 2}


def test_sales_per_person_uses_the_matching_or_newest_population(built):
    root = built[0]
    population = gold(root, "county_population")
    weeks = gold(root, "county_week")
    for year, pop_year in ((2023, 2023), (2026, 2025)):
        row = weeks.filter(pl.col("week_start").dt.year() == year).row(0, named=True)
        pop = population.filter(
            (pl.col("county_fips") == row["county_fips"]) & (pl.col("year") == pop_year)
        )["population"][0]
        assert row["sales_per_person"] == pytest.approx(float(row["sales_usd"]) / pop)


def tiny_lake(tmp_path):
    store = LocalStore(tmp_path / "lake")
    hub = FakeHub()
    # (price, ml, category): one line per invoice, all on Monday 2026-01-05
    specs = [
        ("14.99", 750, "1011200"), ("15", 750, "1031100"), ("40", 1750, "1091100"),
        ("20", 375, ""), ("50", 750, "1011200"), ("30", 750, "1031100"),
    ]  # fmt: skip
    lines = [
        line(
            invoice=f"INV-{i}", price=price, ml=ml, category=cat, bottles=i + 1,
            dollars=f"{float(price) * (i + 1):g}", item=str(100 + i),
        )
        for i, (price, ml, cat) in enumerate(specs)
    ]  # fmt: skip
    hub.publish([lines])
    now = datetime(2026, 12, 10, 14, 0, tzinfo=UTC)
    ingest_year(YearSource(year=2026, dataset_id=1263), store, opener=hub, now=now)
    build_silver_year(2026, store)
    write_synthetic_census(store)
    return Settings(local_data_root=tmp_path / "lake"), store


def test_tiers_and_families_follow_the_spec_definitions(tmp_path):
    settings, store = tiny_lake(tmp_path)
    assert build_iowa_gold(settings, store).ok
    root = settings.local_data_root
    tiers = gold(root, "price_tier_week").select("family", "tier", "bottles")
    # Distinct bottle counts tie each line to its tier, so swapped tiers cannot match by family.
    got = {(r["family"], r["tier"], r["bottles"]) for r in tiers.iter_rows(named=True)}
    assert got == {
        ("whiskey", "value", 1),  # 14.99 per 750 ml
        ("vodka", "standard", 2),  # 15
        ("other", "standard", 3),  # 40 per 1750 ml = 17.14 per 750 ml
        ("other", "premium", 4),  # 20 per 375 ml = 40 per 750 ml, empty category
        ("whiskey", "super-premium", 5),  # 50
        ("vodka", "premium", 6),  # exactly 30 is premium
    }
    categories = dict(gold(root, "dim_category").select("category_code", "family").iter_rows())
    assert categories == {"1011200": "whiskey", "1031100": "vodka", "1091100": "other"}


def test_a_changed_code_fingerprint_triggers_a_rebuild(tmp_path, monkeypatch):
    settings, store = make_lake(tmp_path / "lake")
    assert build_iowa_gold(settings, store).built
    assert not build_iowa_gold(settings, store).built
    monkeypatch.setattr(build, "code_fingerprint", lambda: "changed")
    assert build_iowa_gold(settings, store).built
    assert not build_iowa_gold(settings, store).built


def test_non_year_files_among_the_bronze_manifests_are_ignored(tmp_path):
    settings, store = make_lake(tmp_path / "lake")
    store.write_bytes("bronze/iowa/_manifests/notes.json", b"{}")
    assert build_iowa_gold(settings, store).ok


def test_checks_warn_on_stores_without_a_county_and_fail_on_untiered_rows():
    import duckdb

    from demandpulse.iowa_gold.checks import run_gold_checks

    con = duckdb.connect()
    con.execute("CREATE TABLE dim_store AS SELECT 1 AS store_no, NULL::VARCHAR AS county_fips,"
                " DATE '2026-01-05' AS first_week, DATE '2026-01-05' AS last_week")  # fmt: skip
    con.execute("CREATE TABLE store_week AS SELECT 1 AS store_no, 1.0 AS sales_usd, 1.0 AS liters")
    con.execute("CREATE TABLE weekly_lines AS SELECT 1.0 AS sales_usd, 1.0 AS liters")
    con.execute("CREATE TABLE lines AS SELECT 1.0 AS state_price, 750 AS bottle_ml")
    con.execute("CREATE TABLE price_tier_week AS SELECT NULL::VARCHAR AS tier, 1.0 AS sales_usd,"
                " 1.0 AS liters")  # fmt: skip
    con.execute("CREATE TABLE county_week AS SELECT 'x' AS county_fips")
    con.execute("CREATE TABLE dim_county AS SELECT 'x' AS county_fips")
    con.execute(
        "CREATE TABLE revenue_bridge AS SELECT 'x' AS comparison, 'calendar' AS kind,"
        " DATE '2025-12-31' AS current_end, 0::DECIMAL(18,2) AS current_sales,"
        " 0::DECIMAL(18,2) AS previous_sales,"
        " 0.0 AS volume_effect, 0.0 AS price_effect, 0.0 AS mix_effect, 0.0 AS total_change"
        " WHERE false"
    )
    con.execute(
        "CREATE TABLE store_scorecard AS SELECT 'x' AS comparison,"
        " 0::DECIMAL(18,2) AS current_sales, 0::DECIMAL(18,2) AS previous_sales WHERE false"
    )
    status = {c.name: c.status for c in run_gold_checks(con, {})}
    assert status["stores_have_a_county"] == "warn"
    assert status["price_tiers_cover_every_line"] == "fail"


def test_the_code_fingerprint_covers_every_file_of_the_package(monkeypatch, tmp_path):
    (tmp_path / "sql").mkdir()
    (tmp_path / "a.py").write_text("x = 1")
    monkeypatch.setattr(build, "PACKAGE_DIR", tmp_path)
    before = build.code_fingerprint()
    (tmp_path / "sql" / "q.sql").write_text("SELECT 1")
    with_sql = build.code_fingerprint()
    (tmp_path / "a.py").write_text("x = 2")
    assert len({before, with_sql, build.code_fingerprint()}) == 3


def test_a_silver_only_rebuild_rebuilds_gold(tmp_path):
    settings, store = make_lake(tmp_path / "lake")
    assert build_iowa_gold(settings, store).built
    assert build_silver_year(2026, store, force=True) is not None
    assert build_iowa_gold(settings, store).built


def test_report_money_puts_the_sign_before_the_dollar_sign():
    row = build.BridgeRow(
        comparison="year_2025", current_sales=Decimal("100"), previous_sales=Decimal("22401230"),
        total_change=-22401130.4, volume_effect=-0.3, price_effect=-5.0, mix_effect=0.2,
    )  # fmt: skip
    text = build.GoldReport(built=True, bridge=[row]).to_markdown()
    assert "-$22,401,130" in text
    assert "$-" not in text
    assert "-$0" not in text
