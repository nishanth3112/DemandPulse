"""Checks on a fresh Iowa Gold build, run in DuckDB before anything is published."""

import duckdb

from demandpulse.quality import CheckResult

# A 750 ml equivalent above this state price is very unusual (2023 has one at $37,483);
# such lines are reported, not dropped.
EXTREME_PRICE_750 = 1000
# Float sums of liters over millions of lines differ in the last digits with summation order.
LITER_TOLERANCE = 1e-6


def _row(con: duckdb.DuckDBPyConnection, sql: str) -> tuple:
    row = con.execute(sql).fetchone()
    if row is None:
        raise RuntimeError(f"no result: {sql}")
    return row


def _same(a: float, b: float) -> bool:
    return abs(a - b) <= LITER_TOLERANCE * max(1.0, abs(b))


def _status(ok: bool) -> str:
    return "pass" if ok else "fail"


def run_gold_checks(con: duckdb.DuckDBPyConnection) -> list[CheckResult]:
    sales, silver_sales, liters, silver_liters = _row(
        con,
        "SELECT (SELECT sum(sales_usd) FROM store_week), (SELECT sum(sales_usd) FROM weekly_lines),"
        " (SELECT sum(liters) FROM store_week), (SELECT sum(liters) FROM weekly_lines)",
    )
    checks = [
        CheckResult(
            name="store_week_matches_silver",
            status=_status(sales == silver_sales and _same(liters, silver_liters)),
            detail=f"store_week ${sales:,.2f}, Silver full weeks ${silver_sales:,.2f}",
        )
    ]
    (gaps,) = _row(
        con,
        "SELECT count(*) FROM (SELECT store_no FROM store_week JOIN dim_store d USING (store_no)"
        " GROUP BY store_no, d.first_week, d.last_week"
        " HAVING count(*) <> date_diff('week', d.first_week, d.last_week) + 1)",
    )
    checks.append(
        CheckResult(
            name="store_week_has_every_trading_week",
            status=_status(gaps == 0),
            detail=f"{gaps} stores with missing or extra weeks",
        )
    )
    stores, without = _row(
        con, "SELECT count(*), count(*) FILTER (WHERE county_fips IS NULL) FROM dim_store"
    )
    checks.append(
        CheckResult(
            name="stores_have_a_county",
            status="warn" if without else "pass",
            detail=f"{without} of {stores} stores never listed with a county",
        )
    )
    tier_liters, all_liters, tier_sales, all_sales, untiered = _row(
        con,
        "SELECT (SELECT sum(liters) FROM price_tier_week), (SELECT sum(liters) FROM weekly_lines),"
        " (SELECT sum(sales_usd) FROM price_tier_week), (SELECT sum(sales_usd) FROM weekly_lines),"
        " (SELECT count(*) FROM price_tier_week WHERE tier IS NULL)",
    )
    checks.append(
        CheckResult(
            name="price_tiers_cover_every_line",
            status=_status(
                tier_sales == all_sales and _same(tier_liters, all_liters) and untiered == 0
            ),
            detail=f"tiers hold {tier_liters:,.0f} of {all_liters:,.0f} liters; "
            f"{untiered} rows without a tier",
        )
    )
    counties, unmatched = _row(
        con,
        "SELECT count(DISTINCT c.county_fips),"
        " count(DISTINCT c.county_fips) FILTER (WHERE p.county_fips IS NULL)"
        " FROM county_week c LEFT JOIN dim_county p USING (county_fips)",
    )
    checks.append(
        CheckResult(
            name="counties_have_population",
            status=_status(unmatched == 0),
            detail=f"{counties} counties with sales, {unmatched} without a Census population",
        )
    )
    extreme, highest = _row(
        con,
        "SELECT count(*), max(state_price * 750.0 / bottle_ml) FROM lines"
        f" WHERE state_price * 750.0 / bottle_ml > {EXTREME_PRICE_750}",
    )
    checks.append(
        CheckResult(
            name="extreme_prices",
            status="warn" if extreme else "pass",
            detail=f"{extreme:,} lines above ${EXTREME_PRICE_750:,} per 750 ml"
            + (f"; highest ${highest:,.2f}" if extreme else ""),
        )
    )
    return checks
