"""Bronze zip -> Silver Parquet, one file per month of each year.

Layout:
    silver/iowa/year={year}/month={MM}/part-0.parquet
    silver/iowa/_manifests/{year}.json      (written last)

A year is rebuilt when its Bronze zip changed (by SHA-256). The old manifest is removed before the
old files, so an interrupted rebuild leaves no manifest and is simply redone next run.
"""

import io
import logging
import zipfile
from datetime import UTC, datetime
from decimal import Decimal

import polars as pl
from pydantic import BaseModel

from demandpulse.ingest.bronze import read_bronze_manifest
from demandpulse.ingest.schema import SchemaError, normalize
from demandpulse.storage import Store

logger = logging.getLogger(__name__)

PARQUET_COMPRESSION = "zstd"


def silver_prefix(year: int) -> str:
    return f"silver/iowa/year={year}/"


def silver_key(year: int, month: int) -> str:
    return f"{silver_prefix(year)}month={month:02d}/part-0.parquet"


def silver_manifest_key(year: int) -> str:
    return f"silver/iowa/_manifests/{year}.json"


class SilverManifest(BaseModel):
    year: int
    bronze_sha256: str
    bronze_zip_key: str
    members: list[str]
    rows: int
    bottles: int
    sales_usd: Decimal
    months: list[int]
    previous_rows: int | None
    previous_sales_usd: Decimal | None
    built_at: datetime


class SilverReport(BaseModel):
    built: list[int] = []
    unchanged: list[int] = []
    failed: dict[int, str] = {}

    @property
    def ok(self) -> bool:
        return not self.failed


def read_silver_manifest(store: Store, year: int) -> SilverManifest | None:
    key = silver_manifest_key(year)
    if not store.exists(key):
        return None
    return SilverManifest.model_validate_json(store.read_bytes(key))


def silver_files(store: Store, year: int) -> list[str]:
    manifest = read_silver_manifest(store, year)
    if manifest is None:
        raise FileNotFoundError(f"{year}: no Silver manifest; build Silver first")
    return [silver_key(year, month) for month in manifest.months]


def read_silver_year(store: Store, year: int) -> pl.DataFrame:
    # Only what the manifest lists: a rebuild deletes the manifest before it touches the files.
    keys = silver_files(store, year)
    return pl.concat([pl.read_parquet(io.BytesIO(store.read_bytes(k))) for k in keys])


def _read_parts(store: Store, zip_key: str) -> tuple[list[str], pl.DataFrame]:
    frames: list[pl.DataFrame] = []
    with store.open_binary(zip_key) as handle, zipfile.ZipFile(handle) as zf:
        members = sorted(name for name in zf.namelist() if name.endswith(".csv"))
        if not members:
            raise SchemaError(f"{zip_key}: no CSV parts")
        next_line = 1
        for name in members:
            with zf.open(name) as part:
                # Text first: a bad value then fails a strict cast instead of being guessed at.
                raw = pl.read_csv(part.read(), infer_schema_length=0)
            frames.append(normalize(raw, next_line))
            next_line += raw.height
    return members, pl.concat(frames)


def build_silver_year(year: int, store: Store, *, force: bool = False) -> SilverManifest | None:
    """Rebuild the year if its Bronze zip changed; return the manifest, or None if unchanged."""
    bronze = read_bronze_manifest(store, year)
    if bronze is None:
        raise FileNotFoundError(f"{year}: no Bronze manifest; ingest it first")
    previous = read_silver_manifest(store, year)
    if previous is not None and previous.bronze_sha256 == bronze.sha256 and not force:
        return None

    members, data = _read_parts(store, bronze.zip_key)
    store.delete_prefix(silver_manifest_key(year))
    store.delete_prefix(silver_prefix(year))
    months = sorted(data["ordered_on"].dt.month().unique().to_list())
    for month in months:
        part = data.filter(pl.col("ordered_on").dt.month() == month)
        buffer = io.BytesIO()
        part.write_parquet(buffer, compression=PARQUET_COMPRESSION)
        store.write_bytes(silver_key(year, month), buffer.getvalue())

    sales = data["sales_usd"].sum()
    manifest = SilverManifest(
        year=year,
        bronze_sha256=bronze.sha256,
        bronze_zip_key=bronze.zip_key,
        members=members,
        rows=data.height,
        bottles=int(data["bottles"].sum()),
        sales_usd=Decimal(str(sales)) if sales is not None else Decimal(0),
        months=months,
        previous_rows=previous.rows if previous else None,
        previous_sales_usd=previous.sales_usd if previous else None,
        built_at=datetime.now(UTC),
    )
    store.write_bytes(silver_manifest_key(year), manifest.model_dump_json(indent=2).encode())
    logger.info("silver %d: %s rows in %d months", year, f"{data.height:,}", len(months))
    return manifest


def build_silver_years(years: list[int], store: Store, *, force: bool = False) -> SilverReport:
    report = SilverReport()
    for year in years:
        try:
            manifest = build_silver_year(year, store, force=force)
        except (
            FileNotFoundError,
            SchemaError,
            zipfile.BadZipFile,
            pl.exceptions.PolarsError,
        ) as err:
            logger.error("silver %d failed: %s", year, err)
            report.failed[year] = f"{type(err).__name__}: {err}"
            continue
        (report.built if manifest else report.unchanged).append(year)
    return report
