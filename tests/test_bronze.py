import http.client
import io
import json
import zipfile
from datetime import UTC, datetime

import pytest

from demandpulse.ingest import hub
from demandpulse.ingest.bronze import (
    YearShrankError,
    bronze_manifest_key,
    ingest_year,
    ingest_years,
    read_bronze_manifest,
)
from demandpulse.ingest.registry import YearSource
from demandpulse.storage import LocalStore
from iowa_factory import FakeHub, line, standard_year

Y2026 = YearSource(year=2026, dataset_id=1263)
NOW = datetime(2026, 12, 10, 14, 0, tzinfo=UTC)


@pytest.fixture
def store(tmp_path):
    return LocalStore(tmp_path / "lake")


def test_first_run_copies_the_zip_and_records_a_manifest(store):
    fake = FakeHub()
    fake.publish(standard_year())

    manifest = ingest_year(Y2026, store, opener=fake, now=NOW)

    assert manifest.zip_key == "bronze/iowa/2026/fetched=20261210T140000Z.zip"
    assert manifest.num_rows == 4
    assert manifest.zip_bytes == len(fake.responses[hub.rows_url(1263)])
    assert len(manifest.sha256) == 64
    assert manifest.coverage_end.isoformat() == "2026-11-30"
    assert "CC BY" in manifest.license
    with store.open_binary(manifest.zip_key) as handle, zipfile.ZipFile(handle) as zf:
        assert len(zf.namelist()) == 2
    assert read_bronze_manifest(store, 2026) == manifest


def test_unchanged_metadata_skips_the_download(store):
    fake = FakeHub()
    fake.publish(standard_year())
    ingest_year(Y2026, store, opener=fake, now=NOW)

    assert ingest_year(Y2026, store, opener=fake, now=NOW) is None
    assert len(fake.downloads()) == 1


def test_new_rows_replace_the_zip_and_remove_the_old_one(store):
    fake = FakeHub()
    fake.publish(standard_year(), coverage_end="2026-10-31")
    first = ingest_year(Y2026, store, opener=fake, now=NOW)
    fake.publish([*standard_year(), [line(invoice="INV-9", day="2026-11-03")]])

    second = ingest_year(Y2026, store, opener=fake, now=NOW.replace(day=11))

    assert second.num_rows == 5
    assert store.list_keys("bronze/iowa/2026/") == [second.zip_key]
    assert first.zip_key != second.zip_key


def test_full_refresh_downloads_even_when_nothing_changed(store):
    fake = FakeHub()
    fake.publish(standard_year())
    ingest_year(Y2026, store, opener=fake, now=NOW)

    assert ingest_year(Y2026, store, opener=fake, full_refresh=True, now=NOW.replace(day=11))
    assert len(fake.downloads()) == 2


def test_fewer_rows_than_bronze_is_refused_and_bronze_is_kept(store):
    fake = FakeHub()
    fake.publish(standard_year())
    first = ingest_year(Y2026, store, opener=fake, now=NOW)
    fake.publish(standard_year()[:1])

    with pytest.raises(YearShrankError, match="2026: Iowa now reports 2 rows, fewer than the 4"):
        ingest_year(Y2026, store, opener=fake, now=NOW.replace(day=11))
    assert read_bronze_manifest(store, 2026) == first


def test_a_download_that_is_not_a_zip_never_replaces_bronze(store):
    fake = FakeHub()
    fake.publish(standard_year(), coverage_end="2026-10-31")
    first = ingest_year(Y2026, store, opener=fake, now=NOW)
    fake.publish(standard_year())
    fake.responses[hub.rows_url(1263)] = b"<html>busy</html>"

    with pytest.raises(ValueError, match="not a zip of CSV parts"):
        ingest_year(Y2026, store, opener=fake, now=NOW.replace(day=11))
    assert read_bronze_manifest(store, 2026) == first
    assert store.list_keys("bronze/iowa/2026/") == [first.zip_key]


def test_ingest_years_reports_each_year_and_keeps_going(store):
    fake = FakeHub()
    fake.publish(standard_year())
    y2025 = YearSource(
        year=2025, dataset_id=1262
    )  # not published: the fake answers 404 like the Hub

    report = ingest_years([y2025, Y2026], store, opener=fake, sleep=lambda s: None)

    assert report.downloaded == [2026]
    assert list(report.failed) == [2025]
    assert "404" in report.failed[2025]
    assert not report.ok
    assert store.exists(bronze_manifest_key(2026))


def test_a_key_error_is_a_bug_and_stops_the_run(store):
    def opener(url):  # Hub JSON that lost numRows
        return io.BytesIO(json.dumps({"data": {"id": 1263}}).encode())

    with pytest.raises(KeyError):
        ingest_years([Y2026], store, opener=opener, sleep=lambda s: None)


class _TruncatedOnce:
    """Opener whose first download dies mid-stream, as a chunked body cut off by the server."""

    def __init__(self, fake):
        self.fake, self.failures = fake, 0

    def __call__(self, url):
        response = self.fake(url)
        if not url.endswith("rows.csv") or self.failures >= self.limit:
            return response
        self.failures += 1

        def cut(size=-1):
            raise http.client.IncompleteRead(b"")

        response.read = cut
        return response


def test_a_truncated_download_is_retried_into_a_valid_bronze_zip(store):
    fake = FakeHub()
    fake.publish(standard_year())
    opener = _TruncatedOnce(fake)
    opener.limit = 1

    manifest = ingest_year(Y2026, store, opener=opener, now=NOW, sleep=lambda s: None)

    assert opener.failures == 1
    assert len(fake.downloads()) == 2
    assert manifest == read_bronze_manifest(store, 2026)


def test_a_year_that_keeps_truncating_is_reported_and_the_next_year_still_runs(store):
    fake = FakeHub()
    fake.publish(standard_year())
    y2025 = YearSource(year=2025, dataset_id=1262)
    fake.publish(standard_year(), year=2025, dataset_id=1262)
    opener = _TruncatedOnce(fake)
    opener.limit = hub.MAX_ATTEMPTS

    report = ingest_years([y2025, Y2026], store, opener=opener, sleep=lambda s: None)

    assert "IncompleteRead" in report.failed[2025]
    assert report.downloaded == [2026]
