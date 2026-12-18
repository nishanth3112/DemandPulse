from datetime import UTC, datetime

from demandpulse.ingest.bronze import ingest_year
from demandpulse.ingest.registry import YearSource
from demandpulse.ingest.silver import build_silver_year
from demandpulse.quality import check_year, run_quality
from demandpulse.storage import LocalStore
from iowa_factory import FakeHub, line, standard_year

Y2026 = YearSource(year=2026, dataset_id=1263)
NOW = datetime(2026, 12, 10, 14, 0, tzinfo=UTC)


def build(tmp_path, parts, num_rows=None):
    store = LocalStore(tmp_path / "lake")
    fake = FakeHub()
    fake.publish(parts, num_rows=num_rows)
    ingest_year(Y2026, store, opener=fake, now=NOW)
    build_silver_year(2026, store)
    return store


def status(result, name):
    return next(c for c in result.checks if c.name == name).status


def detail(result, name):
    return next(c for c in result.checks if c.name == name).detail


def test_a_clean_year_passes_with_returns_noted(tmp_path):
    result = check_year(build(tmp_path, standard_year()), 2026)
    assert result.ok
    assert result.rows == 4
    assert status(result, "row_count_matches_iowa") == "pass"
    assert status(result, "prices_finite") == "pass"
    assert detail(result, "not_shrunk").startswith("first build; now 4 rows")
    returns = next(c for c in result.checks if c.name == "returns")
    assert returns.status == "pass"
    assert "1 return line" in returns.detail


def test_rows_differing_from_iowa_fail(tmp_path):
    result = check_year(build(tmp_path, standard_year(), num_rows=5), 2026)
    assert status(result, "row_count_matches_iowa") == "fail"
    assert "demandpulse ingest --full-refresh --years 2026" in detail(
        result, "row_count_matches_iowa"
    )
    assert not result.ok


def test_rows_dated_outside_the_year_fail(tmp_path):
    parts = [[line(day="2026-01-05"), line(invoice="INV-8", day="2025-12-31")]]
    assert status(check_year(build(tmp_path, parts), 2026), "dates_inside_year") == "fail"


def test_missing_county_above_one_percent_fails(tmp_path):
    parts = [[line(), line(invoice="INV-2", county_fips="", county="")]]
    result = check_year(build(tmp_path, parts), 2026)
    assert status(result, "county_present") == "fail"


def test_multi_county_stores_and_identical_rows_only_warn(tmp_path):
    parts = [[line(), line(), line(invoice="INV-2", county_fips="19061", county="DUBUQUE")]]
    result = check_year(build(tmp_path, parts), 2026)
    assert status(result, "store_single_county") == "warn"
    assert status(result, "identical_rows") == "warn"
    assert result.ok


def test_a_smaller_rebuild_than_last_time_fails(tmp_path):
    store = build(tmp_path, standard_year())
    fake = FakeHub()
    fake.publish(standard_year()[:1])
    ingest_year(Y2026, store, opener=fake, full_refresh=True, now=NOW.replace(day=11))
    build_silver_year(2026, store)
    result = check_year(store, 2026)
    assert status(result, "not_shrunk") == "fail"
    assert "demandpulse silver --force --years 2026" in detail(result, "not_shrunk")


def test_a_line_without_a_finite_price_fails(tmp_path):
    # no retail price and zero bottles: the sales / bottles fallback is 0 / 0 = NaN
    parts = [[line(), line(invoice="INV-2", bottles=0, dollars="0", price="")]]
    result = check_year(build(tmp_path, parts), 2026)
    assert status(result, "prices_finite") == "fail"
    assert detail(result, "prices_finite").startswith("1 rows with a missing or non-finite price")


def test_an_unbuilt_year_fails_instead_of_passing_vacuously(tmp_path):
    report = run_quality([2026], LocalStore(tmp_path / "empty"))
    assert not report.ok
    assert "## 2026" in report.to_markdown()
    assert "FAIL" in report.to_markdown()


def test_report_lists_every_check(tmp_path):
    text = run_quality([2026], build(tmp_path, standard_year())).to_markdown()
    for name in (
        "row_count_matches_iowa",
        "silver_matches_bronze",
        "required_fields",
        "not_shrunk",
    ):
        assert f"| {name} |" in text
    assert text.endswith("All checks passed.")
