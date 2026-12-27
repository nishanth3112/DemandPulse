"""Copy each year's Iowa Liquor Sales zip into Bronze unchanged, streamed straight to storage.

Layout (under the storage root):
    bronze/iowa/{year}/fetched={YYYYMMDDTHHMMSSZ}.zip
    bronze/iowa/_manifests/{year}.json     (switched last; points at the current zip)

A year is downloaded when it has no manifest, when Iowa's row count or coverage end date differs
from the manifest, or on a full refresh. Iowa rebuilds every year's table monthly, so its
`lastUpdated` moves even when nothing changed and is not used. Each download lands under a new
key and is checked before the manifest moves to it, so a bad download never replaces a good one.
"""

import hashlib
import io
import logging
import time
import zipfile
from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Any, BinaryIO

from pydantic import BaseModel

from demandpulse.ingest import hub
from demandpulse.ingest.registry import YearSource
from demandpulse.storage import Store

logger = logging.getLogger(__name__)


def bronze_zip_key(year: int, fetched_at: datetime) -> str:
    return f"bronze/iowa/{year}/fetched={fetched_at:%Y%m%dT%H%M%SZ}.zip"


def bronze_manifest_key(year: int) -> str:
    return f"bronze/iowa/_manifests/{year}.json"


class BronzeManifest(BaseModel):
    year: int
    dataset_id: int
    source_url: str
    zip_key: str
    zip_bytes: int
    sha256: str
    num_rows: int
    coverage_end: date
    hub_last_updated: datetime
    license: str
    fetched_at: datetime


class IngestReport(BaseModel):
    downloaded: list[int] = []
    unchanged: list[int] = []
    failed: dict[int, str] = {}

    @property
    def ok(self) -> bool:
        return not self.failed


class YearShrankError(RuntimeError):
    pass


class _HashingReader(io.RawIOBase):
    """Pass a stream through while counting its bytes and hashing them."""

    def __init__(self, raw: BinaryIO) -> None:
        self.raw = raw
        self.digest = hashlib.sha256()
        self.bytes = 0

    def readable(self) -> bool:
        return True

    def readinto(self, buffer: Any) -> int:
        data = self.raw.read(len(buffer))
        buffer[: len(data)] = data
        self.digest.update(data)
        self.bytes += len(data)
        return len(data)


def read_bronze_manifest(store: Store, year: int) -> BronzeManifest | None:
    key = bronze_manifest_key(year)
    if not store.exists(key):
        return None
    return BronzeManifest.model_validate_json(store.read_bytes(key))


def _needs_download(
    store: Store, source: YearSource, info: hub.DatasetInfo, full_refresh: bool
) -> bool:
    manifest = read_bronze_manifest(store, source.year)
    if manifest is None or not store.exists(manifest.zip_key):
        return True
    if info.num_rows < manifest.num_rows and not full_refresh:
        raise YearShrankError(
            f"{source.year}: Iowa now reports {info.num_rows:,} rows, fewer than the "
            f"{manifest.num_rows:,} already in Bronze; keeping Bronze. Re-run with --full-refresh "
            "only after checking the Hub."
        )
    changed = (info.num_rows, info.coverage_end) != (manifest.num_rows, manifest.coverage_end)
    return full_refresh or changed


def _check_zip(store: Store, key: str) -> None:
    try:
        with store.open_binary(key) as handle, zipfile.ZipFile(handle) as zf:
            names = zf.namelist()
    except zipfile.BadZipFile as err:
        raise ValueError(f"{key}: not a zip of CSV parts ({err})") from err
    if not names or not all(name.endswith(".csv") for name in names):
        raise ValueError(f"{key}: not a zip of CSV parts ({names[:3]})")


def ingest_year(
    source: YearSource,
    store: Store,
    *,
    full_refresh: bool = False,
    opener: hub.Opener | None = None,
    sleep: Callable[[float], None] = time.sleep,
    now: datetime | None = None,
) -> BronzeManifest | None:
    """Download the year if Iowa changed it; return the new manifest, or None if unchanged."""
    opener = opener or hub.http_open
    info = hub.with_retries(
        lambda: hub.fetch_info(source.dataset_id, opener), f"{source.year} metadata", sleep
    )
    if not _needs_download(store, source, info, full_refresh):
        return None

    fetched_at = now or datetime.now(UTC)
    url = hub.rows_url(source.dataset_id)
    key = bronze_zip_key(source.year, fetched_at)

    def download() -> _HashingReader:
        with opener(url) as response:
            reader = _HashingReader(response)
            store.write_fileobj(key, reader)
            return reader

    started = time.monotonic()
    reader = hub.with_retries(download, f"{source.year} download", sleep)
    try:
        _check_zip(store, key)
    except ValueError:
        store.delete_prefix(key)
        raise

    previous = read_bronze_manifest(store, source.year)
    manifest = BronzeManifest(
        year=source.year,
        dataset_id=source.dataset_id,
        source_url=url,
        zip_key=key,
        zip_bytes=reader.bytes,
        sha256=reader.digest.hexdigest(),
        num_rows=info.num_rows,
        coverage_end=info.coverage_end,
        hub_last_updated=info.last_updated,
        license=info.license,
        fetched_at=fetched_at,
    )
    store.write_bytes(bronze_manifest_key(source.year), manifest.model_dump_json(indent=2).encode())
    if previous is not None and previous.zip_key != key:
        store.delete_prefix(previous.zip_key)
    logger.info(
        "bronze %d: %s rows, %.0f MB in %.0fs",
        source.year,
        f"{info.num_rows:,}",
        reader.bytes / 1e6,
        time.monotonic() - started,
    )
    return manifest


def ingest_years(
    sources: list[YearSource],
    store: Store,
    *,
    full_refresh: bool = False,
    opener: hub.Opener | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> IngestReport:
    report = IngestReport()
    for source in sources:
        try:
            manifest = ingest_year(
                source, store, full_refresh=full_refresh, opener=opener, sleep=sleep
            )
        except (YearShrankError, ValueError, *hub.RETRYABLE) as err:
            # Record and continue: one bad year must not stop the others; the run still fails.
            logger.error("bronze %d failed: %s", source.year, err)
            report.failed[source.year] = f"{type(err).__name__}: {err}"
            continue
        (report.downloaded if manifest else report.unchanged).append(source.year)
    return report
