"""Iowa Gold: dimensions and marts built by DuckDB from the Silver files each manifest lists.

Gold sits beside the dunnhumby warehouse, under gold/iowa/, until Phase 4 retires the old one.
A build reads only years whose Silver was built from the current Bronze. It runs its checks before
publishing; only when every check passes does it replace the tables under gold/iowa/ and write
gold/iowa/_manifest.json, last. A failed check never replaces good Gold; a publish interrupted
part-way leaves no manifest, so readers ignore the files and the next run rebuilds.
"""

import hashlib
import logging
import re
import tempfile
import time
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import duckdb
import polars as pl
from pydantic import BaseModel

from demandpulse.config import Settings
from demandpulse.ingest.bronze import read_bronze_manifest
from demandpulse.ingest.hub import Opener
from demandpulse.ingest.silver import read_silver_manifest, silver_key
from demandpulse.iowa_gold.calendar import (
    comparison_windows,
    first_full_monday,
    full_weeks,
    last_full_sunday,
)
from demandpulse.iowa_gold.checks import run_gold_checks
from demandpulse.iowa_gold.reference import county_population
from demandpulse.quality import CheckResult
from demandpulse.storage import Store

logger = logging.getLogger(__name__)

PACKAGE_DIR = Path(__file__).parent
SQL_DIR = PACKAGE_DIR / "sql"
SQL_FILES = ("10_dimensions.sql", "20_weekly_marts.sql", "30_comparisons.sql")
GOLD_PREFIX = "gold/iowa"
GOLD_MANIFEST_KEY = f"{GOLD_PREFIX}/_manifest.json"
BRONZE_MANIFESTS = "bronze/iowa/_manifests/"
TABLES = (
    "dim_week", "dim_window", "county_population", "dim_category", "dim_vendor", "dim_item",
    "dim_county", "dim_store", "store_week", "store_category_week", "county_week", "vendor_week",
    "item_month", "price_tier_week", "store_scorecard", "revenue_bridge",
)  # fmt: skip
# The 7 GB GitHub runner holds DuckDB and Python together; DuckDB spills to disk past this.
MEMORY_LIMIT = "4GB"
THREADS = 4


class SilverInputs(BaseModel):
    years: dict[int, str] = {}  # year -> Bronze SHA-256 and Silver build time
    files: list[str] = []
    sales: dict[int, Decimal] = {}
    coverage_end: date | None = None
    problems: list[str] = []


class GoldManifest(BaseModel):
    built_at: datetime
    years: dict[int, str]  # year -> Bronze SHA-256 and Silver build time
    code: str
    coverage_end: date
    first_week: date
    last_week: date
    tables: dict[str, int]
    checks: list[CheckResult]


def _money(value: float | Decimal) -> str:
    rounded = round(value)
    return f"-${-rounded:,}" if rounded < 0 else f"${rounded:,}"


class BridgeRow(BaseModel):
    comparison: str
    current_sales: Decimal
    previous_sales: Decimal
    total_change: float
    volume_effect: float
    price_effect: float
    mix_effect: float


class GoldReport(BaseModel):
    built: bool
    checks: list[CheckResult] = []
    tables: dict[str, int] = {}
    seconds: float = 0.0
    unchanged_since: datetime | None = None
    bridge: list[BridgeRow] = []

    @property
    def ok(self) -> bool:
        return all(c.status != "fail" for c in self.checks)

    def to_markdown(self) -> str:
        lines = ["# Iowa Gold", ""]
        if self.unchanged_since is not None:
            lines.append(
                f"Unchanged: Silver has not changed since the build at "
                f"{self.unchanged_since:%Y-%m-%d %H:%M} UTC."
            )
            return "\n".join(lines)
        if self.tables:
            lines += [f"Built {len(self.tables)} tables in {self.seconds:.0f} s.", ""]
        lines += ["| check | result | detail |", "|---|---|---|"]
        lines += [f"| {c.name} | {c.status.upper()} | {c.detail} |" for c in self.checks]
        if self.bridge:
            lines += ["", "Revenue bridge (sales to licensed stores):", "",
                      "| comparison | previous | current | change | volume | price | mix |",
                      "|---|---|---|---|---|---|---|"]  # fmt: skip
            lines += [
                f"| {b.comparison} | {_money(b.previous_sales)} | {_money(b.current_sales)} "
                f"| {_money(b.total_change)} | {_money(b.volume_effect)} "
                f"| {_money(b.price_effect)} | {_money(b.mix_effect)} |"
                for b in self.bridge
            ]
        lines.append("")
        lines.append(
            "All Gold checks passed."
            if self.ok
            else "Some Gold checks FAILED; Gold was not replaced."
        )
        return "\n".join(lines)


def code_fingerprint() -> str:
    """Hash of every code and SQL file in this package, so any change to Gold's code rebuilds it."""
    digest = hashlib.sha256()
    files = [*PACKAGE_DIR.rglob("*.py"), *PACKAGE_DIR.glob("sql/*.sql")]
    for path in sorted(files, key=lambda p: p.relative_to(PACKAGE_DIR).as_posix()):
        digest.update(path.relative_to(PACKAGE_DIR).as_posix().encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


def read_gold_manifest(store: Store) -> GoldManifest | None:
    if not store.exists(GOLD_MANIFEST_KEY):
        return None
    return GoldManifest.model_validate_json(store.read_bytes(GOLD_MANIFEST_KEY))


def silver_inputs(store: Store) -> SilverInputs:
    inputs = SilverInputs()
    keys = [k for k in store.list_keys(BRONZE_MANIFESTS) if k.endswith(".json")]
    for year in sorted(int(Path(k).stem) for k in keys if Path(k).stem.isdigit()):
        bronze = read_bronze_manifest(store, year)
        silver = read_silver_manifest(store, year)
        if bronze is None or silver is None:
            inputs.problems.append(f"{year}: no Silver; run silver")
        elif silver.bronze_sha256 != bronze.sha256:
            inputs.problems.append(f"{year}: Silver is older than Bronze; run silver")
        else:
            # built_at changes on `silver --force`, which keeps the same Bronze.
            inputs.years[year] = f"{bronze.sha256}:{silver.built_at.isoformat()}"
            inputs.files += [silver_key(year, month) for month in silver.months]
            inputs.sales[year] = silver.sales_usd
            end = bronze.coverage_end
            inputs.coverage_end = max(inputs.coverage_end or end, end)
    return inputs


def _connect(settings: Settings, work: Path) -> duckdb.DuckDBPyConnection:
    con = duckdb.connect(str(work / "gold.duckdb"))
    con.execute(f"SET threads={THREADS}")
    con.execute(f"SET memory_limit='{MEMORY_LIMIT}'")
    con.execute(f"SET temp_directory='{(work / 'spill').as_posix()}'")
    # Row order does not matter for aggregates, and unordered scans use less memory.
    con.execute("SET preserve_insertion_order=false")
    if settings.storage_root.startswith("s3://"):
        # INSTALL is a no-op when the workflow has already fetched the extensions.
        con.execute("INSTALL httpfs; LOAD httpfs; INSTALL aws; LOAD aws")
        profile = f", PROFILE '{settings.aws_profile}'" if settings.aws_profile else ""
        con.execute(
            "CREATE OR REPLACE SECRET lake (TYPE s3, PROVIDER credential_chain, "
            f"CHAIN 'config;env', REGION '{settings.aws_region}'{profile})"
        )
    return con


def _statements(sql: str) -> list[str]:
    without_comments = re.sub(r"--[^\n]*", "", sql)
    return [s.strip() for s in without_comments.split(";") if s.strip()]


def _create_inputs(
    con: duckdb.DuckDBPyConnection, lake_root: str, inputs: SilverInputs, population: pl.DataFrame
) -> None:
    paths = [f"{lake_root}/{key}" for key in inputs.files]
    if any("'" in path for path in paths):
        raise ValueError("Lake paths must not contain quotes")
    listed = ", ".join(f"'{path}'" for path in paths)
    con.execute(f"CREATE VIEW silver AS SELECT * FROM read_parquet([{listed}])")
    (first_day,) = con.execute("SELECT min(ordered_on) FROM silver").fetchone() or (None,)
    end = inputs.coverage_end
    if first_day is None or end is None:
        raise ValueError("Silver is empty")
    frames = {
        "params": pl.DataFrame(
            {
                "first_week": [first_full_monday(first_day)],
                "last_week": [last_full_sunday(end) - timedelta(days=6)],
                "coverage_end": [end],
            }
        ),
        "dim_week": full_weeks(first_day, end),
        "dim_window": comparison_windows(sorted(inputs.years), first_day, end),
        "county_population": population,
    }
    for name, frame in frames.items():
        con.register(f"{name}_input", frame.to_arrow())
        con.execute(f"CREATE TABLE {name} AS SELECT * FROM {name}_input")
        con.unregister(f"{name}_input")


def _publish(
    con: duckdb.DuckDBPyConnection,
    lake_root: str,
    store: Store,
    code: str,
    inputs: SilverInputs,
    checks: list[CheckResult],
) -> dict[str, int]:
    store.delete_prefix(GOLD_MANIFEST_KEY)
    if not lake_root.startswith("s3://"):
        Path(lake_root, GOLD_PREFIX).mkdir(parents=True, exist_ok=True)
    tables: dict[str, int] = {}
    for table in TABLES:
        (rows,) = con.execute(f"SELECT count(*) FROM {table}").fetchone() or (0,)
        tables[table] = int(rows)
        target = f"{lake_root}/{GOLD_PREFIX}/{table}.parquet"
        con.execute(f"COPY {table} TO '{target}' (FORMAT parquet, COMPRESSION zstd)")
    first_week, last_week = con.execute("SELECT first_week, last_week FROM params").fetchone()
    manifest = GoldManifest(
        built_at=datetime.now(UTC),
        years=inputs.years,
        code=code,
        coverage_end=inputs.coverage_end,
        first_week=first_week,
        last_week=last_week,
        tables=tables,
        checks=checks,
    )
    store.write_bytes(GOLD_MANIFEST_KEY, manifest.model_dump_json(indent=2).encode())
    return tables


def build_iowa_gold(
    settings: Settings, store: Store, *, force: bool = False, opener: Opener | None = None
) -> GoldReport:
    started = time.monotonic()
    inputs = silver_inputs(store)
    if inputs.problems or not inputs.files:
        detail = "; ".join(inputs.problems) or "no Silver years found"
        failed = CheckResult(name="inputs_current", status="fail", detail=detail)
        return GoldReport(built=False, checks=[failed])
    previous = read_gold_manifest(store)
    code = code_fingerprint()
    if (
        previous is not None
        and previous.years == inputs.years
        and previous.code == code
        and not force
    ):
        return GoldReport(built=False, unchanged_since=previous.built_at)

    population = county_population(store, opener)
    with tempfile.TemporaryDirectory(prefix="iowa-gold-") as work:
        con = _connect(settings, Path(work))
        try:
            _create_inputs(con, settings.storage_root, inputs, population)
            for name in SQL_FILES:
                for statement in _statements((SQL_DIR / name).read_text()):
                    con.execute(statement)
            report = GoldReport(built=True, checks=run_gold_checks(con, inputs.sales))
            columns = ", ".join(BridgeRow.model_fields)
            report.bridge = [
                BridgeRow(**dict(zip(BridgeRow.model_fields, row, strict=True)))
                for row in con.execute(
                    f"SELECT {columns} FROM revenue_bridge ORDER BY current_end, comparison"
                ).fetchall()
            ]
            if report.ok:
                report.tables = _publish(
                    con, settings.storage_root, store, code, inputs, report.checks
                )
            else:
                report.built = False
        finally:
            con.close()
    report.seconds = round(time.monotonic() - started, 1)
    logger.info("iowa gold: %s in %.1f s", "built" if report.built else "not built", report.seconds)
    return report
