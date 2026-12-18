"""Quality checks on each Silver year, against Iowa's own row count. Any failure stops the run.

Warnings (a store listed under two counties, fully identical lines) are real in Iowa's data and
are reported, not fixed: Phase 2 dimensions keep a store's latest county, and identical lines
cannot be told apart from a genuine repeated order line.
"""

from typing import Literal

import polars as pl
from pydantic import BaseModel

from demandpulse.ingest.bronze import read_bronze_manifest
from demandpulse.ingest.silver import read_silver_manifest, read_silver_year
from demandpulse.storage import Store

# Observed: 0.12% of 2026 rows lack a county, 0.03% of 2020 rows lack a category.
MAX_MISSING_SHARE = 0.01
REQUIRED = ("ordered_on", "invoice_id", "item_no", "store_no", "bottles", "sales_usd", "liters",
            "bottle_ml")  # fmt: skip
REFRESH_HINT = (
    "; if Iowa changed the file, re-run: demandpulse ingest --full-refresh --years {year}"
)
SHRUNK_HINT = (
    "; if Iowa corrected the year downwards, rebuild with: demandpulse silver --force "
    "--years {year}"
)


class CheckResult(BaseModel):
    name: str
    status: Literal["pass", "warn", "fail"]
    detail: str = ""


class YearQuality(BaseModel):
    year: int
    rows: int = 0
    checks: list[CheckResult]

    @property
    def ok(self) -> bool:
        return all(c.status != "fail" for c in self.checks)


class QualityReport(BaseModel):
    years: list[YearQuality]

    @property
    def ok(self) -> bool:
        return all(y.ok for y in self.years)

    def to_markdown(self) -> str:
        lines = ["# Iowa Liquor Sales data quality", ""]
        for year in self.years:
            lines += [f"## {year.year} ({year.rows:,} rows)", "", "| check | result | detail |"]
            lines.append("|---|---|---|")
            lines += [f"| {c.name} | {c.status.upper()} | {c.detail} |" for c in year.checks]
            lines.append("")
        lines.append("All checks passed." if self.ok else "Some checks FAILED.")
        return "\n".join(lines)


def _share_check(name: str, missing: int, rows: int) -> CheckResult:
    share = missing / rows if rows else 0.0
    status = "fail" if share > MAX_MISSING_SHARE else "pass"
    return CheckResult(name=name, status=status, detail=f"{missing:,} rows missing ({share:.2%})")


def check_year(store: Store, year: int) -> YearQuality:
    bronze = read_bronze_manifest(store, year)
    silver = read_silver_manifest(store, year)
    if bronze is None or silver is None:
        missing = "Bronze" if bronze is None else "Silver"
        return YearQuality(
            year=year, checks=[CheckResult(name="built", status="fail", detail=f"no {missing}")]
        )

    frame = read_silver_year(store, year)
    rows = frame.height
    count_ok = rows == silver.rows == bronze.num_rows
    checks = [
        CheckResult(
            name="row_count_matches_iowa",
            status="pass" if count_ok else "fail",
            detail=f"Silver {rows:,}, manifest {silver.rows:,}, Iowa {bronze.num_rows:,}"
            + ("" if count_ok else REFRESH_HINT.format(year=year)),
        ),
        CheckResult(
            name="silver_matches_bronze",
            status="pass" if silver.bronze_sha256 == bronze.sha256 else "fail",
            detail="Silver was built from the current Bronze zip"
            if silver.bronze_sha256 == bronze.sha256
            else "Bronze changed since Silver was built; run silver",
        ),
    ]
    outside = frame.filter(pl.col("ordered_on").dt.year() != year).height
    checks.append(
        CheckResult(
            name="dates_inside_year",
            status="fail" if outside else "pass",
            detail=f"{outside:,} rows dated outside {year}; last date {frame['ordered_on'].max()}",
        )
    )
    nulls = {c: frame[c].null_count() for c in REQUIRED if frame[c].null_count()}
    checks.append(
        CheckResult(
            name="required_fields",
            status="fail" if nulls else "pass",
            detail=", ".join(f"{c}: {n:,}" for c, n in nulls.items()) or "none missing",
        )
    )
    # NaN is not null, so count it explicitly (0 bottles makes sales / bottles NaN or inf).
    bad_prices = frame.filter(
        ~(pl.col("state_price").is_finite() & pl.col("price_per_liter").is_finite())
        | pl.col("state_price").is_null()
        | pl.col("price_per_liter").is_null()
    ).height
    checks.append(
        CheckResult(
            name="prices_finite",
            status="fail" if bad_prices else "pass",
            detail=f"{bad_prices:,} rows with a missing or non-finite price",
        )
    )
    checks.append(_share_check("county_present", frame["county_fips"].null_count(), rows))
    checks.append(_share_check("category_present", frame["category_code"].null_count(), rows))

    multi = (
        frame.drop_nulls("county_fips")
        .group_by("store_no")
        .agg(pl.col("county_fips").n_unique().alias("n"))
        .filter(pl.col("n") > 1)
        .height
    )
    checks.append(
        CheckResult(
            name="store_single_county",
            status="warn" if multi else "pass",
            detail=f"{multi} stores listed under more than one county",
        )
    )
    identical = rows - frame.drop("line_no").n_unique()
    checks.append(
        CheckResult(
            name="identical_rows",
            status="warn" if identical else "pass",
            detail=f"{identical:,} lines repeat another line exactly (kept)",
        )
    )
    returns = frame.filter(pl.col("bottles") < 0).height
    checks.append(
        CheckResult(name="returns", status="pass", detail=f"{returns:,} return lines (kept)")
    )
    shrunk = silver.previous_rows is not None and (
        silver.rows < silver.previous_rows
        or (silver.previous_sales_usd is not None and silver.sales_usd < silver.previous_sales_usd)
    )
    checks.append(
        CheckResult(
            name="not_shrunk",
            status="fail" if shrunk else "pass",
            detail=(
                "first build; "
                if silver.previous_rows is None
                else f"previous build {silver.previous_rows:,} rows, "
                f"${silver.previous_sales_usd or 0:,}; "
            )
            + f"now {silver.rows:,} rows, ${silver.sales_usd:,}"
            + (SHRUNK_HINT.format(year=year) if shrunk else ""),
        )
    )
    return YearQuality(year=year, rows=rows, checks=checks)


def run_quality(years: list[int], store: Store) -> QualityReport:
    return QualityReport(years=[check_year(store, year) for year in years])
